package com.speedreading.briefing.ai

import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.GenAiException
import com.google.mlkit.genai.common.GenAiException.ErrorCode
import com.google.mlkit.genai.prompt.Feature
import com.google.mlkit.genai.prompt.GenerateContentRequest
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.SystemInstruction
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import com.speedreading.briefing.core.AiFailure
import com.speedreading.briefing.core.Conversation
import com.speedreading.briefing.core.Prompt
import com.speedreading.briefing.core.Triage
import com.speedreading.briefing.core.Triager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

enum class ModelState { UNKNOWN, READY, DOWNLOADABLE, DOWNLOADING, UNAVAILABLE }

/** [progress] runs from 0 to 1, or is null when the size isn't known. */
data class ModelInfo(val state: ModelState = ModelState.UNKNOWN, val detail: String = "", val progress: Float? = null)

class GeminiNano : Triager {
    private val model by lazy { Generation.getClient() }
    private val info = MutableStateFlow(ModelInfo())
    val status: StateFlow<ModelInfo> = info

    private var tokenLimit = 0
    private var systemPrompt = false

    private var downloading = false

    suspend fun refresh(): ModelInfo {
        if (downloading) return info.value
        info.value = try {
            when (model.checkStatus()) {
                FeatureStatus.AVAILABLE -> ModelInfo(ModelState.READY, runCatching { model.getBaseModelName() }.getOrDefault(""))
                // Keeps the reason the last download failed on screen.
                FeatureStatus.DOWNLOADABLE -> info.value.takeIf { it.state == ModelState.DOWNLOADABLE } ?: ModelInfo(ModelState.DOWNLOADABLE)
                FeatureStatus.DOWNLOADING -> ModelInfo(ModelState.DOWNLOADING)
                else -> ModelInfo(ModelState.UNAVAILABLE, "Gemini Nano isn't available on this phone right now.")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            ModelInfo(ModelState.UNAVAILABLE, describe(e))
        }
        return info.value
    }

    /**
     * The model belongs to Android's AICore, not to this app, so check first: after a reinstall it is
     * usually still on the phone.
     */
    suspend fun download() {
        if (downloading || refresh().state == ModelState.READY) return
        downloading = true
        info.value = ModelInfo(ModelState.DOWNLOADING)
        try {
            var failure: String? = null
            var total = 0L
            model.download().collect {
                when (it) {
                    is DownloadStatus.DownloadStarted -> total = it.bytesToDownload
                    is DownloadStatus.DownloadProgress -> {
                        val done = it.totalBytesDownloaded
                        info.value = if (total > 0) {
                            val part = (done.toFloat() / total).coerceIn(0f, 1f)
                            ModelInfo(ModelState.DOWNLOADING, "${(part * 100).toInt()}% (${done / 1_000_000} of ${total / 1_000_000} MB)", part)
                        } else ModelInfo(ModelState.DOWNLOADING, "${done / 1_000_000} MB so far")
                    }
                    is DownloadStatus.DownloadFailed -> failure = describe(it.e)
                    else -> Unit
                }
            }
            downloading = false
            if (failure != null) info.value = ModelInfo(ModelState.DOWNLOADABLE, failure!!) else refresh()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            info.value = ModelInfo(ModelState.DOWNLOADABLE, describe(e))
        } finally {
            downloading = false
        }
    }

    override suspend fun triage(c: Conversation): Triage? {
        val t = ask(c) ?: return null
        if (c.notes.isBlank()) return t
        // A summary of the notes is useless, so ask again without them.
        if (Prompt.repeatsNotes(t.summary, c.notes, c)) return ask(c.copy(notes = ""))
        return t.copy(actions = t.actions.filterNot { Prompt.repeatsNotes(it, c.notes, c) })
    }

    private suspend fun ask(c: Conversation): Triage? = try {
        if (tokenLimit == 0) {
            systemPrompt = Feature.SYSTEM_PROMPT in model.getAvailableFeatures()
            tokenLimit = model.getTokenLimit()
        }
        val budget = tokenLimit - OUTPUT_TOKENS
        var text = Prompt.newest(c.transcript, budget * 4)
        var request = request(c, text)
        // The limit covers the prompt and the answer, so shrink until there is room for both.
        var tokens = model.countTokens(request).totalTokens
        while (tokens > budget && text.length > 200) {
            text = Prompt.newest(text, (text.length * 0.9 * budget / tokens).toInt())
            request = request(c, text)
            tokens = model.countTokens(request).totalTokens
        }
        model.generateContent(request).candidates.firstOrNull()?.text?.let { Prompt.parse(it, text, c.notes.isNotBlank()) }
        ?.let { it.copy(summary = Prompt.nameSender(it.summary, c)) }
    } catch (e: GenAiException) {
        throw classify(e)
    }

    private fun request(c: Conversation, text: String): GenerateContentRequest {
        val user = Prompt.user(c, text)
        val system = Prompt.system(c.app, c.notes)
        val settings: GenerateContentRequest.Builder.() -> Unit = {
            temperature = 0f
            candidateCount = 1
            maxOutputTokens = OUTPUT_TOKENS
        }
        return if (systemPrompt) generateContentRequest(SystemInstruction(system), TextPart(user), settings)
        else generateContentRequest(TextPart(system + "\n\n" + user), settings)
    }

    private fun classify(e: GenAiException): AiFailure {
        @Suppress("USELESS_ELVIS")
        val retry = (e.retryDelay ?: java.time.Duration.ZERO).toMillis()
        return when (e.errorCode) {
            ErrorCode.BUSY -> AiFailure.Busy(retry)
            ErrorCode.PER_APP_BATTERY_USE_QUOTA_EXCEEDED -> AiFailure.Quota(retry)
            ErrorCode.BACKGROUND_USE_BLOCKED -> AiFailure.Background()
            ErrorCode.NOT_AVAILABLE, ErrorCode.NOT_SUPPORTED, ErrorCode.NOT_ENOUGH_DISK_SPACE,
            ErrorCode.NEEDS_SYSTEM_UPDATE, ErrorCode.FEATURE_NOT_FOUND, ErrorCode.AICORE_INCOMPATIBLE,
            -> AiFailure.Unavailable(describe(e))
            else -> AiFailure.BadItem()
        }
    }

    /** Fixed text and codes only. Library messages are not shown or logged. */
    private fun describe(e: Exception): String = when ((e as? GenAiException)?.errorCode) {
        ErrorCode.NOT_ENOUGH_DISK_SPACE -> "Not enough free storage for the AI model."
        ErrorCode.NEEDS_SYSTEM_UPDATE -> "The AI model needs a system update."
        ErrorCode.FEATURE_NOT_FOUND -> "The AI model isn't offered to this phone (error 606). This happens with an unlocked bootloader, or before AICore has finished updating."
        ErrorCode.AICORE_INCOMPATIBLE -> "Update \"Android AICore\" in the Play Store."
        null -> "The AI model failed (${e.javaClass.simpleName})."
        else -> "The AI model failed (error ${e.errorCode})."
    }

    private companion object {
        const val OUTPUT_TOKENS = 256
    }
}
