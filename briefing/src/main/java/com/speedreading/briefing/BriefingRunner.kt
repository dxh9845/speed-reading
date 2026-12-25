package com.speedreading.briefing

import android.content.Intent
import com.speedreading.briefing.ai.ModelState
import com.speedreading.briefing.capture.ScreenReaderService
import com.speedreading.briefing.core.Briefings
import com.speedreading.briefing.core.Outcome
import com.speedreading.briefing.core.TriageRecord
import com.speedreading.briefing.core.triageAll
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

data class RunState(
    val running: Boolean = false,
    val step: String = "",
    val notices: List<String> = emptyList(),
    /** What was read in each app, so it is clear when something wasn't opened. */
    val report: List<String> = emptyList(),
)

/** One briefing: read the chosen apps, come back, then summarise with this app in front. */
class BriefingRunner(private val app: BriefingApp) {
    private val mutable = MutableStateFlow(RunState())
    val state: StateFlow<RunState> = mutable

    /** Gemini Nano only answers the app in front. Set by the activity. */
    val foreground = MutableStateFlow(false)

    private var job: Job? = null

    @Synchronized
    fun start(readScreens: Boolean = true) {
        if (job?.isActive == true) return
        mutable.value = RunState(running = true, step = "Starting")
        job = app.scope.launch {
            val notices = mutableListOf<String>()
            val report = linkedMapOf<String, String>()
            try {
                app.vault.purge()
                if (readScreens) readApps(notices, report)
                summarise(notices)
                app.vault.updateMessages { it.copy(lastRun = System.currentTimeMillis()) }
            } catch (e: CancellationException) {
                notices += "Stopped."
                throw e
            } catch (e: Exception) {
                notices += "Something went wrong (${e.javaClass.simpleName}). Your messages are still shown below."
            } finally {
                mutable.value = RunState(notices = notices, report = report.values.toList())
            }
        }
    }

    fun stop() {
        job?.cancel()
    }

    private suspend fun readApps(notices: MutableList<String>, report: MutableMap<String, String>) {
        val (apps, off) = app.vault.settings.value.apps.partition { it.screen }
        off.forEach { report[it.pkg] = "${it.label}: not opened, because \"Open and read the screen\" is off for it in Settings." }
        if (apps.isEmpty()) return
        val reader = ScreenReaderService.instance.value
        if (reader == null) {
            notices += "Didn't open your apps, because screen reading is off. Turn it on in Settings."
            return
        }
        // Stop on the overlay means "stop opening apps". What was read so far still gets summarised.
        var stopped = false
        val reading = app.scope.launch {
            reader.withStopButton(onStop = { stopped = true; stopReading?.cancel() }) { label ->
                for (config in apps) {
                    mutable.value = RunState(running = true, step = "Reading ${config.label}")
                    label(config.label)
                    // A failure in one app shouldn't cost the others.
                    val problem = try {
                        reader.readApp(config, { report[config.pkg] = it }) { app.vault.add(it) }
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        "Couldn't read ${config.label} (${e.javaClass.simpleName})."
                    }
                    if (problem != null) notices += problem
                }
            }
        }
        stopReading = reading
        try {
            reading.join()
        } finally {
            reading.cancel()
            stopReading = null
            app.startActivityFrom(reader)
        }
        if (stopped) notices += "You stopped the reading, so some apps may be missing."
        else if (reading.isCancelled) notices += "Reading your apps failed partway, so some may be missing."
    }

    @Volatile
    private var stopReading: Job? = null

    private fun BriefingApp.startActivityFrom(reader: ScreenReaderService) {
        // The service may open activities from the background; the app itself may not.
        runCatching { reader.startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    private suspend fun summarise(notices: MutableList<String>) {
        val messages = app.vault.messages.value
        val todo = Briefings.pending(messages, app.vault.settings.value)
        if (todo.isEmpty()) return

        val paused = messages.aiPausedUntil
        if (paused > System.currentTimeMillis()) {
            notices += quotaNotice(paused)
            return
        }
        mutable.value = RunState(running = true, step = "Summarising")
        foreground.first { it }
        val model = app.ai.refresh()
        if (model.state != ModelState.READY) {
            notices += when (model.state) {
                ModelState.DOWNLOADABLE -> "The AI model isn't downloaded yet. Get it in Settings. Here are the original messages."
                ModelState.DOWNLOADING -> "The AI model is still downloading. Here are the original messages."
                else -> model.detail + " Here are the original messages."
            }
            return
        }
        val outcome = triageAll(
            todo = todo,
            ai = app.ai,
            awaitForeground = { foreground.first { it } },
            now = System::currentTimeMillis,
            onResult = { c, t -> app.vault.updateMessages { it.copy(results = it.results + (c.key to TriageRecord(c.hash, t, c.promptKey))) } },
            onProgress = { mutable.value = RunState(running = true, step = "Summarising ${it + 1} of ${todo.size}") },
        )
        when (outcome) {
            is Outcome.Finished -> if (outcome.failed > 0) notices += "${outcome.failed} couldn't be summarised, so you'll see the original messages."
            is Outcome.Stopped -> notices += outcome.reason
            is Outcome.Paused -> {
                app.vault.updateMessages { it.copy(aiPausedUntil = outcome.untilMs) }
                notices += quotaNotice(outcome.untilMs)
            }
        }
    }

    private fun quotaNotice(until: Long) =
        "Android has paused on-device AI to save battery until about ${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(until))}. " +
            "Here are the original messages."
}
