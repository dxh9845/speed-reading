package com.speedreading.briefing.ui

import android.Manifest
import android.app.NotificationManager
import android.app.TimePickerDialog
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings as SystemSettings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.speedreading.briefing.Alarms
import com.speedreading.briefing.BriefingApp
import com.speedreading.briefing.ai.ModelState
import com.speedreading.briefing.capture.NotificationListener
import com.speedreading.briefing.capture.ScreenReaderService
import com.speedreading.briefing.core.AppConfig
import com.speedreading.briefing.core.Prompt
import com.speedreading.briefing.core.Settings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.DayOfWeek
import java.time.format.TextStyle
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(app: BriefingApp, padding: PaddingValues) {
    val context = LocalContext.current
    val settings by app.vault.settings.collectAsStateWithLifecycle()
    val model by app.ai.status.collectAsStateWithLifecycle()
    val reader by ScreenReaderService.instance.collectAsStateWithLifecycle()
    var listenerAllowed by remember { mutableStateOf(false) }
    var picking by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }

    // App scope, so a change is still saved if the user leaves straight away.
    fun save(change: (Settings) -> Settings) {
        app.scope.launch {
            app.vault.updateSettings(change)
            Alarms.schedule(app)
        }
    }

    fun saveApp(config: AppConfig) = save { s -> s.copy(apps = s.apps.map { if (it.pkg == config.pkg) config else it }) }

    LifecycleResumeEffect(Unit) {
        listenerAllowed = context.getSystemService(NotificationManager::class.java)
            .isNotificationListenerAccessGranted(ComponentName(context, NotificationListener::class.java))
        onPauseOrDispose { }
    }
    LaunchedEffect(Unit) {
        // Also notices a download that AICore started, or carried on with, by itself.
        do {
            val state = app.ai.refresh().state
            delay(3_000)
        } while (state != ModelState.READY)
    }

    val askToNotify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) save { it.copy(reminder = true) }
    }

    LazyColumn(
        contentPadding = PaddingValues(16.dp, padding.calculateTopPadding(), 16.dp, padding.calculateBottomPadding() + 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item { Heading("Setup") }
        item {
            Setup("Notification access", if (listenerAllowed) "On" else "Off. Collects messages as they arrive.", "Open") {
                context.open(SystemSettings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            }
        }
        item {
            Setup("Screen reading", if (reader != null) "On" else "Off. Lets Briefing open your chosen apps and read them.", "Open") {
                context.open(SystemSettings.ACTION_ACCESSIBILITY_SETTINGS)
            }
        }
        if (!listenerAllowed || reader == null) item {
            Setup("Switch greyed out?", "In App info, open the ⋮ menu and choose \"Allow restricted settings\".", "App info") {
                context.startActivity(Intent(SystemSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
            }
        }
        item {
            val (text, button) = when (model.state) {
                ModelState.READY -> "Ready. ${model.detail}" to null
                ModelState.DOWNLOADABLE -> "Not downloaded. ${model.detail}".trim() to "Download"
                ModelState.DOWNLOADING -> "Downloading. ${model.detail}" to null
                ModelState.UNAVAILABLE -> model.detail to "Try again"
                ModelState.UNKNOWN -> "Checking" to null
            }
            Setup("On-device AI", text, button) {
                app.scope.launch { if (model.state == ModelState.DOWNLOADABLE) app.ai.download() else app.ai.refresh() }
            }
            if (model.state == ModelState.DOWNLOADING) {
                val part = model.progress
                val bar = Modifier.fillMaxWidth().padding(top = 8.dp)
                if (part != null) LinearProgressIndicator({ part }, bar) else LinearProgressIndicator(bar)
            }
        }

        item { Heading("Apps") }
        items(settings.apps, key = { it.pkg }) { config ->
            AppCard(config, ::saveApp) { save { s -> s.copy(apps = s.apps.filterNot { it.pkg == config.pkg }) } }
        }
        item { OutlinedButton({ picking = true }) { Text("Add an app") } }

        item {
            Heading("Priority people")
            // Local text while typing; saving on each key press would move the cursor.
            var text by remember { mutableStateOf(settings.priority.joinToString("\n")) }
            OutlinedTextField(
                text,
                {
                    text = it
                    save { s -> s.copy(priority = it.lines().map(String::trim).filter(String::isNotEmpty)) }
                },
                Modifier.fillMaxWidth(),
                label = { Text("One name per line, as shown in the app") },
                minLines = 2,
            )
        }

        item {
            Heading("Reminder")
            SwitchRow("Remind me to run a briefing", settings.reminder) { on ->
                if (on && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    askToNotify.launch(Manifest.permission.POST_NOTIFICATIONS)
                else save { it.copy(reminder = on) }
            }
            if (settings.reminder) {
                OutlinedButton({
                    TimePickerDialog(context, { _, h, m -> save { it.copy(hour = h, minute = m) } }, settings.hour, settings.minute, true).show()
                }) { Text("%02d:%02d".format(settings.hour, settings.minute)) }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DayOfWeek.entries.forEach { day ->
                        val on = day.value in settings.days
                        FilterChip(on, { save { it.copy(days = if (on) it.days - day.value else it.days + day.value) } }, {
                            Text(day.getDisplayName(TextStyle.SHORT, Locale.getDefault()))
                        })
                    }
                }
            }
        }

        item {
            Heading("Storage")
            Text("Delete collected messages after")
            Choices(listOf(12, 24, 48, 168), settings.retentionHours, ::hours) { h -> save { it.copy(retentionHours = h) } }
            OutlinedButton({ deleting = true }) { Text("Delete everything now") }
        }
    }

    if (picking) AppPicker(settings.apps.map { it.pkg }.toSet(), { picking = false }) { added ->
        picking = false
        save { it.copy(apps = it.apps + added) }
    }
    if (deleting) AlertDialog(
        onDismissRequest = { deleting = false },
        title = { Text("Delete all collected messages?") },
        text = { Text("This removes Briefing's copies and summaries. Your apps keep their messages.") },
        confirmButton = {
            TextButton({
                deleting = false
                app.runner.stop()
                app.scope.launch { app.vault.deleteEverything() }
            }) { Text("Delete") }
        },
        dismissButton = { TextButton({ deleting = false }) { Text("Cancel") } },
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AppCard(config: AppConfig, onChange: (AppConfig) -> Unit, onRemove: () -> Unit) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Text(config.label, style = MaterialTheme.typography.titleMedium)
                TextButton(onRemove) { Text("Remove") }
            }
            SwitchRow("Collect notifications", config.notifications) { onChange(config.copy(notifications = it)) }
            SwitchRow("Open and read the screen", config.screen) { onChange(config.copy(screen = it)) }
            if (!config.screen) Text("Briefing won't open this app.", style = MaterialTheme.typography.bodySmall)
            if (config.screen) {
                Text("Screens of the inbox to read")
                Choices(listOf(1, 2, 3), config.pages, { "$it" }) { onChange(config.copy(pages = it)) }
                Text("Conversations to open")
                Choices(listOf(0, 3, 5, 10), config.open, { if (it == 0) "None" else "$it" }) { onChange(config.copy(open = it)) }
                Text(
                    if (config.open == 0) "Reads the inbox previews only. Nothing gets marked as read."
                    else "Opens unread conversations first, scrolling down to find them. Gets full messages, but marks them as read, and senders may see a read receipt.",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            Guidance(config, onChange)
            Text("Delete after")
            Choices(listOf(null, 1, 8, 24), config.retentionHours, { it?.let(::hours) ?: "Default" }) { onChange(config.copy(retentionHours = it)) }
            if (config.pkg == BriefingApp.SIGNAL) Text(
                "Disappearing messages stay in Briefing until this time is up, even after Signal deletes them.",
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** Saved with a button, because a half-typed phrase could hide a lot. */
@Composable
private fun Guidance(config: AppConfig, onChange: (AppConfig) -> Unit) {
    var notes by rememberSaveable(config.pkg) { mutableStateOf(config.notes) }
    var skip by rememberSaveable(config.pkg) { mutableStateOf(config.skip.joinToString("\n")) }
    val phrases = skip.lines().map(String::trim).filter(String::isNotEmpty)
    OutlinedTextField(
        notes, { notes = it.take(Prompt.MAX_NOTES) }, Modifier.fillMaxWidth(),
        label = { Text("Notes for the AI") },
        supportingText = { Text("For example: Messages in the Work group are only FYI unless they name me.") },
        minLines = 2,
    )
    OutlinedTextField(
        skip, { skip = it }, Modifier.fillMaxWidth(),
        label = { Text("Never show text containing") },
        supportingText = { Text("One phrase per line, for example: enter pin. Hides anything that contains it, real messages too.") },
    )
    if (notes.trim() != config.notes || phrases != config.skip) {
        Button({ onChange(config.copy(notes = notes.trim(), skip = phrases)) }) { Text("Save") }
    }
}

@Composable
private fun AppPicker(taken: Set<String>, onDismiss: () -> Unit, onPick: (AppConfig) -> Unit) {
    val context = LocalContext.current
    val apps by produceState<List<AppConfig>?>(null) {
        value = withContext(Dispatchers.IO) {
            val pm = context.packageManager
            pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), PackageManager.ResolveInfoFlags.of(0))
                .map { AppConfig(it.activityInfo.packageName, it.loadLabel(pm).toString(), screen = true) }
                .distinctBy { it.pkg }
                .filter { it.pkg !in taken && it.pkg != context.packageName }
                .sortedBy { it.label.lowercase() }
        }
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add an app") },
        text = {
            LazyColumn(Modifier.heightIn(max = 400.dp)) {
                items(apps.orEmpty(), key = { it.pkg }) { Text(it.label, Modifier.fillMaxWidth().clickable { onPick(it) }.padding(vertical = 12.dp)) }
            }
        },
        confirmButton = { TextButton(onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun Heading(text: String) = Text(text, Modifier.padding(top = 12.dp, bottom = 4.dp), style = MaterialTheme.typography.titleLarge)

@Composable
private fun Setup(title: String, detail: String, button: String?, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title)
            Text(detail, style = MaterialTheme.typography.bodySmall)
        }
        if (button != null) Button(onClick) { Text(button) }
    }
}

@Composable
private fun SwitchRow(text: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Text(text, Modifier.weight(1f))
        Switch(on, onChange)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun <T> Choices(options: List<T>, selected: T, label: (T) -> String, onPick: (T) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { FilterChip(it == selected, { onPick(it) }, { Text(label(it)) }) }
    }
}

private fun hours(h: Int) = when {
    h == 1 -> "1 hour"
    h < 48 -> "$h hours"
    else -> "${h / 24} days"
}

private fun Context.open(action: String) = startActivity(Intent(action))
