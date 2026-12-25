package com.speedreading.briefing.ui

import android.app.ActivityOptions
import android.content.Context
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.speedreading.briefing.BriefingApp
import com.speedreading.briefing.RunState
import com.speedreading.briefing.capture.NotificationListener
import com.speedreading.briefing.core.Briefing
import com.speedreading.briefing.core.Briefings
import com.speedreading.briefing.core.Card as BriefingCard
import com.speedreading.briefing.core.Conversation
import com.speedreading.briefing.core.Urgency
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppUi(app: BriefingApp) {
    val context = LocalContext.current
    val colors = if (isSystemInDarkTheme()) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
    MaterialTheme(colorScheme = colors) {
        var inSettings by rememberSaveable { mutableStateOf(false) }
        val snackbar = remember { SnackbarHostState() }
        BackHandler(inSettings) { inSettings = false }
        Scaffold(
            snackbarHost = { SnackbarHost(snackbar) },
            topBar = {
                TopAppBar(
                    title = { Text(if (inSettings) "Settings" else "Briefing") },
                    actions = { TextButton({ inSettings = !inSettings }) { Text(if (inSettings) "Done" else "Settings") } },
                )
            },
        ) { padding ->
            if (inSettings) SettingsScreen(app, padding) else BriefingHost(app, padding, snackbar) { inSettings = true }
        }
    }
}

@Composable
private fun BriefingHost(app: BriefingApp, padding: PaddingValues, snackbar: SnackbarHostState, openSettings: () -> Unit) {
    val messages by app.vault.messages.collectAsStateWithLifecycle()
    val settings by app.vault.settings.collectAsStateWithLifecycle()
    val run by app.runner.state.collectAsStateWithLifecycle()
    val listening by NotificationListener.connected.collectAsStateWithLifecycle()
    val briefing = remember(messages, settings) { Briefings.build(messages, settings) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var undo by remember { mutableStateOf<Job?>(null) }
    BriefingScreen(
        briefing = briefing,
        run = run,
        lastRun = messages.lastRun,
        needsSetup = !listening && settings.apps.none { it.screen },
        padding = padding,
        onRun = { app.runner.start() },
        onStop = { app.runner.stop() },
        onSettings = openSettings,
        onOpen = { openSource(context, it) },
        onDone = { c, done ->
            // App scope, so that leaving the screen doesn't lose it.
            fun mark(done: Boolean) = app.scope.launch {
                app.vault.updateMessages { it.copy(done = if (done) it.done + c.hash else it.done - c.hash) }
            }
            mark(done)
            if (done) {
                undo?.cancel()
                undo = scope.launch {
                    val result = snackbar.showSnackbar("${c.title} dismissed", "Undo", duration = SnackbarDuration.Short)
                    if (result == SnackbarResult.ActionPerformed) mark(false)
                }
            }
        },
    )
}

@Composable
fun BriefingScreen(
    briefing: Briefing,
    run: RunState,
    lastRun: Long,
    needsSetup: Boolean,
    padding: PaddingValues,
    onRun: () -> Unit,
    onStop: () -> Unit,
    onSettings: () -> Unit,
    onOpen: (Conversation) -> Unit,
    onDone: (Conversation, Boolean) -> Unit,
) {
    // The AI stops when the screen goes off.
    val view = LocalView.current
    DisposableEffect(run.running) {
        view.keepScreenOn = run.running
        onDispose { view.keepScreenOn = false }
    }
    var showIgnored by rememberSaveable { mutableStateOf(false) }
    var showDone by rememberSaveable { mutableStateOf(false) }

    LazyColumn(
        contentPadding = PaddingValues(16.dp, padding.calculateTopPadding(), 16.dp, padding.calculateBottomPadding() + 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            // With an app missing, an unqualified all clear would be misleading.
            val partial = briefing.headline == Briefing.ALL_CLEAR && run.notices.isNotEmpty()
            Text(if (partial) "Nothing needs you in what was read" else briefing.headline, style = MaterialTheme.typography.headlineMedium)
            if (lastRun > 0) Text(
                "Last run " + DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(lastRun)),
                style = MaterialTheme.typography.bodySmall,
            )
        }
        item {
            if (run.running) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(run.step)
                LinearProgressIndicator(Modifier.fillMaxWidth())
                OutlinedButton(onStop) { Text("Stop") }
            } else Button(onRun, Modifier.fillMaxWidth()) { Text("Brief me") }
        }
        if (needsSetup) item {
            Notice("Briefing can't see any messages yet. Allow notification access, or choose apps to read.")
            TextButton(onSettings) { Text("Open settings") }
        }
        items(run.notices) { Notice(it) }
        items(run.report) { Text(it, style = MaterialTheme.typography.bodySmall) }

        section("Priority people", briefing.priority, onOpen, onDone)
        section("Needs a reply", briefing.reply, onOpen, onDone)
        section("To do", briefing.todo, onOpen, onDone)
        section("Not summarised", briefing.raw, onOpen, onDone)
        section("FYI", briefing.fyi, onOpen, onDone)
        folded("Ignored", briefing.ignored, showIgnored, { showIgnored = !showIgnored }, onOpen, onDone)
        folded("Done", briefing.done, showDone, { showDone = !showDone }, onOpen, onDone)
    }
}

private fun LazyListScope.section(
    title: String, cards: List<BriefingCard>, onOpen: (Conversation) -> Unit, onDone: (Conversation, Boolean) -> Unit,
) {
    if (cards.isEmpty()) return
    item(key = title) { Text(title, Modifier.padding(top = 16.dp), style = MaterialTheme.typography.titleMedium) }
    items(cards, key = { it.conversation.key }) { Dismissible(it, onDone) { ConversationCard(it, onOpen, onDone) } }
}

private fun LazyListScope.folded(
    title: String, cards: List<BriefingCard>, open: Boolean, toggle: () -> Unit,
    onOpen: (Conversation) -> Unit, onDone: (Conversation, Boolean) -> Unit,
) {
    if (cards.isEmpty()) return
    item(key = title) { TextButton(toggle) { Text("${if (open) "Hide" else "Show"} ${title.lowercase()} (${cards.size})") } }
    if (open) items(cards, key = { it.conversation.key }) { ConversationCard(it, onOpen, onDone) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Dismissible(card: BriefingCard, onDone: (Conversation, Boolean) -> Unit, content: @Composable () -> Unit) {
    val dismiss by rememberUpdatedState { onDone(card.conversation, true) }
    val state = rememberSwipeToDismissBoxState(
        // Always settles back. The card leaves because it moves to Done, so Undo finds it in place.
        confirmValueChange = {
            if (it != SwipeToDismissBoxValue.Settled) dismiss()
            false
        },
    )
    SwipeToDismissBox(
        state,
        backgroundContent = {
            Row(Modifier.fillMaxSize().padding(horizontal = 16.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Text("Dismiss")
                Text("Dismiss")
            }
        },
    ) { content() }
}

@Composable
private fun Notice(text: String) {
    Card(colors = CardDefaults.cardColors(MaterialTheme.colorScheme.tertiaryContainer), modifier = Modifier.fillMaxWidth()) {
        Text(text, Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun ConversationCard(card: BriefingCard, onOpen: (Conversation) -> Unit, onDone: (Conversation, Boolean) -> Unit) {
    val c = card.conversation
    val t = card.triage
    var original by rememberSaveable(c.hash) { mutableStateOf(false) }
    Card(Modifier.fillMaxWidth().clickable(onClickLabel = "Open ${c.app}") { onOpen(c) }) {
        Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(c.title, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val due = t?.deadline ?: when (t?.urgency) {
                Urgency.TODAY -> "Today"
                Urgency.THIS_WEEK -> "This week"
                else -> null
            }
            Text(listOfNotNull(c.app, due).joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            if (t != null) {
                Text(t.summary)
                t.actions.forEach { Text("→ $it", fontWeight = FontWeight.Medium) }
            }
            if (t == null || original) Text(
                c.transcript,
                style = MaterialTheme.typography.bodySmall,
                maxLines = if (original) Int.MAX_VALUE else 6,
                overflow = TextOverflow.Ellipsis,
            )
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                TextButton({ original = !original }, contentPadding = PaddingValues(0.dp)) {
                    Text(if (original) "Show less" else "Original")
                }
                TextButton({ onDone(c, !card.done) }) { Text(if (card.done) "Not done" else "Done") }
            }
        }
    }
}

private fun openSource(context: Context, c: Conversation) {
    val opened = NotificationListener.intentFor(c.key)?.let { intent ->
        runCatching {
            val options = ActivityOptions.makeBasic()
            if (Build.VERSION.SDK_INT >= 34) {
                @Suppress("DEPRECATION")
                options.setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
            }
            intent.send(context, 0, null, null, null, null, options.toBundle())
        }.isSuccess
    } ?: false
    if (!opened) context.packageManager.getLaunchIntentForPackage(c.pkg)?.let(context::startActivity)
}
