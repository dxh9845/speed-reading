package com.speedreading.briefing.capture

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.Rect
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import com.speedreading.briefing.core.AppConfig
import com.speedreading.briefing.core.Box
import com.speedreading.briefing.core.CapturedItem
import com.speedreading.briefing.core.Row
import com.speedreading.briefing.core.ScreenParser
import com.speedreading.briefing.core.Source
import com.speedreading.briefing.core.UiNode
import com.speedreading.briefing.core.sha
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Opens a chosen app and reads the text on screen.
 *
 * It can do four things to another app: launch it, scroll it, tap an inbox row (only when the user
 * turned that on) and press Back. It has no code to type, and it never taps a button. Before each of
 * those it checks that the chosen app is still the one in front.
 */
class ScreenReaderService : AccessibilityService() {

    override fun onServiceConnected() {
        instance.value = this
    }

    override fun onUnbind(intent: Intent?): Boolean {
        instance.value = null
        return super.onUnbind(intent)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit
    override fun onInterrupt() = Unit

    /** Shows a Stop button over the other app for as long as [block] runs. */
    suspend fun <T> withStopButton(onStop: () -> Unit, block: suspend (label: suspend (String) -> Unit) -> T): T {
        val windows = getSystemService(WindowManager::class.java)
        val button = withContext(Dispatchers.Main) {
            Button(this@ScreenReaderService).apply {
                isAllCaps = false
                text = "Stop"
                setOnClickListener { onStop() }
                windows.addView(
                    this,
                    WindowManager.LayoutParams(
                        WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                        PixelFormat.TRANSLUCENT,
                    ).apply {
                        gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                        y = (96 * resources.displayMetrics.density).toInt()
                    },
                )
            }
        }
        try {
            return block { label -> withContext(Dispatchers.Main) { button.text = "Reading $label. Tap to stop" } }
        } finally {
            withContext(NonCancellable + Dispatchers.Main) { runCatching { windows.removeView(button) } }
        }
    }

    /**
     * Hands text to [emit] as it is found, and says what it did through [report]. The last report
     * stands. Returns a problem to show the user, or null.
     */
    suspend fun readApp(config: AppConfig, report: (String) -> Unit = {}, emit: suspend (List<CapturedItem>) -> Unit): String? = withContext(Dispatchers.Default) {
        val budget = patience * (25_000L + config.pages * 5_000L + (if (config.open > 0) 30_000L else 0) + config.open * 20_000L)
        var problem: String? = null
        val finished = withTimeoutOrNull(budget) { problem = drive(config, report, emit); true }
        if (finished == null) "${config.label} took too long, so it may be incomplete." else problem
    }

    private suspend fun drive(config: AppConfig, report: (String) -> Unit, emit: suspend (List<CapturedItem>) -> Unit): String? {
        val label = config.label
        if (getSystemService(KeyguardManager::class.java).isKeyguardLocked) return "The phone was locked."
        val launch = packageManager.getLaunchIntentForPackage(config.pkg) ?: return "$label isn't installed."
        startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))

        var screen = settle(config.pkg, 10_000) ?: return "Couldn't read $label."
        if (ScreenParser.hasPassword(screen)) return "$label is asking for a password."

        val rows = LinkedHashMap<String, Row>()
        val chosen = mutableSetOf<String>()
        var page = 0
        var hasList = false
        while (true) {
            page++
            for (row in ScreenParser.rows(screen)) {
                hasList = true
                if (config.skips("${row.title}\n${row.body}")) continue
                rows.putIfAbsent(row.identity, row)
                if (page <= config.pages || row.unread) chosen += row.identity
            }
            // Pinned chats can push the unread ones off the first screen, so look further for those.
            val more = page < config.pages || (page < MAX_SCREENS && rows.values.count { it.unread } < config.open)
            if (!more || !scroll(screen, config.pkg, forward = true)) break
            screen = settle(config.pkg) ?: break
        }

        if (!hasList) {
            // No inbox here, for example because the app reopened on a conversation. Take it as it is.
            val lines = ScreenParser.transcript(screen)
            if (lines.isEmpty()) return "Found no text in $label."
            if (lines.any(config::skips)) return "$label opened on a screen you've set to skip, so its messages weren't read. Open $label, clear that screen, and try again."
            emit(listOf(item(config, label, lines.joinToString("\n"), Source.OPENED)))
            return null
        }
        val now = System.currentTimeMillis()
        emit(rows.values.filter { it.identity in chosen }.mapIndexed { i, r ->
            // Inboxes list the newest first. Stagger the times so that order survives sorting.
            item(config, r.title, r.body, Source.ROW, r.identity, now - i)
        })

        val previews = "$label: read ${chosen.size} previews"
        if (config.open == 0) {
            report("$previews. Opening conversations is off for this app.")
            return null
        }
        var missed = 0
        var opened = 0
        val targets = ScreenParser.pickToOpen(rows.values.toList(), config.open)
        report("$previews, opened 0 of ${targets.size} conversations.")
        for (target in targets) {
            val row = locate(target, rows.values, config.pkg)
            if (row == null || !act(row.node, config.pkg, AccessibilityNodeInfo.ACTION_CLICK)) {
                if (rootInActiveWindow?.packageName != config.pkg) return "Stopped reading $label because something else came up in front."
                missed++
                continue
            }
            var open = awaitOpened(config.pkg, rows.keys) ?: run { missed++; null } ?: continue
            opened++
            report("$previews, opened $opened of ${targets.size} conversations.")
            if (!ScreenParser.hasPassword(open)) {
                var lines = ScreenParser.transcript(open)
                for (i in 0 until 2) {
                    if (!scroll(ScreenParser.mainArea(open) ?: break, config.pkg, forward = true, self = true)) break
                    open = settle(config.pkg) ?: break
                    lines = ScreenParser.merge(lines, ScreenParser.transcript(open))
                }
                if (lines.isNotEmpty()) emit(listOf(item(config, target.title, lines.joinToString("\n").takeLast(12_000), Source.OPENED)))
            }
            if (!backToList(config.pkg, rows.keys)) return "Lost the way back to the list in $label, so it may be incomplete."
        }
        return if (missed > 0) "Couldn't open $missed of the conversations in $label." else null
    }

    private fun item(c: AppConfig, title: String, text: String, source: Source, identity: String = text, time: Long = System.currentTimeMillis()) =
        CapturedItem(sha(c.pkg, title, source.name, identity), c.pkg, c.label, title, null, text, time, source)

    private fun isList(screen: UiNode, known: Set<String>) = ScreenParser.rows(screen).any { it.identity in known }

    /**
     * Finds [target] in the list as it is now: on this screen, then upwards, then downwards. Nodes seen
     * earlier can't be reused, and an app may lose its place in the list after a conversation closes.
     */
    private suspend fun locate(target: Row, all: Collection<Row>, pkg: String): Row? {
        var screen = settle(pkg) ?: return null
        ScreenParser.find(screen, target, all)?.let { return it }
        for (forward in listOf(false, true)) {
            for (i in 0 until MAX_SCREENS * 2) {
                if (!scroll(screen, pkg, forward)) break
                screen = settle(pkg) ?: return null
                ScreenParser.find(screen, target, all)?.let { return it }
            }
        }
        return null
    }

    private suspend fun awaitOpened(pkg: String, known: Set<String>): UiNode? {
        repeat(6) {
            delay(400)
            val s = settle(pkg, 3_000) ?: return null
            if (!isList(s, known)) return s
        }
        return null
    }

    private suspend fun backToList(pkg: String, known: Set<String>): Boolean {
        repeat(3) {
            // Never press Back in an app we weren't asked to read.
            if (rootInActiveWindow?.packageName != pkg) return false
            performGlobalAction(GLOBAL_ACTION_BACK)
            delay(500)
            val s = settle(pkg) ?: return false
            if (isList(s, known)) return true
        }
        return false
    }

    /** Waits until two looks in a row show the same text, so half-loaded screens aren't read. */
    private suspend fun settle(pkg: String, timeout: Long = 5_000): UiNode? {
        var last: UiNode? = null
        var lastText: List<String?>? = null
        val end = System.currentTimeMillis() + timeout * patience
        while (System.currentTimeMillis() < end) {
            delay(350)
            val root = rootInActiveWindow?.takeIf { it.packageName == pkg } ?: continue
            val screen = copy(root)
            val text = screen.walk().mapNotNull { it.text ?: it.desc }.toList()
            if (text.isNotEmpty() && text == lastText) return screen
            last = screen.takeIf { text.isNotEmpty() }
            lastText = text
        }
        return last?.takeIf { rootInActiveWindow?.packageName == pkg }
    }

    private suspend fun scroll(target: UiNode, pkg: String, forward: Boolean, self: Boolean = false): Boolean {
        val area = (if (self) target else ScreenParser.findList(target)) ?: return false
        val action = if (forward) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        return act(area, pkg, action).also { if (it) delay(400) }
    }

    private fun act(node: UiNode, pkg: String, action: Int): Boolean {
        if (rootInActiveWindow?.packageName != pkg) return false
        val info = node.ref as? AccessibilityNodeInfo ?: return false
        return info.refresh() && info.packageName == pkg && info.performAction(action)
    }

    private fun copy(root: AccessibilityNodeInfo): UiNode {
        var left = 3_000
        fun visit(n: AccessibilityNodeInfo, depth: Int): UiNode {
            left--
            val r = Rect().also(n::getBoundsInScreen)
            val children = if (depth >= 60) emptyList() else (0 until n.childCount).mapNotNull { i ->
                if (left <= 0) null else n.getChild(i)?.takeIf { it.isVisibleToUser }?.let { visit(it, depth + 1) }
            }
            return UiNode(
                text = n.text?.toString().takeUnless { n.isPassword || n.isShowingHintText },
                desc = n.contentDescription?.toString(),
                cls = n.className?.toString().orEmpty(),
                box = Box(r.left, r.top, r.right, r.bottom),
                clickable = n.isClickable,
                scrollable = n.isScrollable,
                editable = n.isEditable,
                password = n.isPassword,
                checkable = n.isCheckable,
                children = children,
                ref = n,
            )
        }
        return visit(root, 0)
    }

    companion object {
        /** How far down a list to look for unread conversations. */
        private const val MAX_SCREENS = 6

        val instance = MutableStateFlow<ScreenReaderService?>(null)

        /** Multiplies every time limit. Tests raise it, because emulators can be very slow. */
        var patience = 1L
    }
}
