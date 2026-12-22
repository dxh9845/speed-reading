package com.redpen.app

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import androidx.activity.viewModels
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.text.TextLayoutResult
import com.redpen.app.core.Edit
import com.redpen.app.core.EditKind
import com.redpen.app.data.HandwritingReader
import java.io.File
import kotlin.math.cos
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowDialog

/** Drives the real screen with stylus events, from pen stroke to pending edit. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w800dp-h1100dp-xhdpi")
class PenFlowTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    private val vm by lazy { rule.activity.viewModels<AppViewModel>().value }
    private val edits: List<Edit> get() = vm.state.value.open!!.edits

    @Before fun openPractice() {
        rule.onNodeWithText("Try the practice page").performClick()
        rule.waitForIdle()
    }

    private inner class Words(val para: Int, words: String) {
        private val text = Practice.doc.tabs[0].paras[para].text
        val start = text.indexOf(words)
        val end = start + words.length
        private val node = rule.onNodeWithText(text).fetchSemanticsNode()
        private val layout = mutableListOf<TextLayoutResult>().also {
            node.config[SemanticsActions.GetTextLayoutResult].action!!(it)
        }.first()
        private val origin = node.positionInRoot
        private val line = layout.getLineForOffset(start)
        val left = origin.x + layout.getHorizontalPosition(start, true)
        val right = origin.x + layout.getHorizontalPosition(end, true)
        val baseline = origin.y + layout.getLineBaseline(line)
        val middle = baseline - 10f
    }

    private fun pen(
        points: List<Offset>,
        tool: Int = MotionEvent.TOOL_TYPE_STYLUS,
        buttons: Int = 0,
        samsung: Boolean = false,
    ) {
        val dense = points.zipWithNext().flatMap { (a, b) -> (0..7).map { a + (b - a) * (it / 8f) } } + points.last()
        val down = SystemClock.uptimeMillis()
        rule.runOnUiThread {
            dense.forEachIndexed { i, p ->
                val action = when (i) {
                    0 -> MotionEvent.ACTION_DOWN
                    dense.lastIndex -> MotionEvent.ACTION_UP
                    else -> MotionEvent.ACTION_MOVE
                }
                val properties = MotionEvent.PointerProperties().apply { id = 0; toolType = tool }
                val coords = MotionEvent.PointerCoords().apply { x = p.x; y = p.y; pressure = 1f }
                val event = MotionEvent.obtain(
                    down, down + i * 8L, if (samsung) action + 211 else action, 1, arrayOf(properties), arrayOf(coords),
                    0, buttons, 1f, 1f, 0, 0, InputDevice.SOURCE_STYLUS, 0,
                )
                rule.activity.window.decorView.dispatchTouchEvent(event)
                event.recycle()
            }
        }
        rule.waitForIdle()
    }

    private fun strike(w: Words, tool: Int = MotionEvent.TOOL_TYPE_STYLUS, buttons: Int = 0, samsung: Boolean = false) =
        pen(listOf(Offset(w.left + 4, w.middle + 3), Offset(w.right - 4, w.middle - 3)), tool, buttons, samsung)

    private fun circle(w: Words) {
        val cx = (w.left + w.right) / 2
        val rx = (w.right - w.left) / 2 + 8
        pen((0..24).map { val a = it * 2 * Math.PI / 24 + 1; Offset(cx + rx * cos(a).toFloat(), w.middle + 28 * sin(a).toFloat()) })
    }

    private fun caretAfter(w: Words) =
        pen(listOf(Offset(w.right - 14, w.baseline + 34), Offset(w.right, w.baseline + 6), Offset(w.right + 14, w.baseline + 34)))

    private fun press(label: String) {
        rule.onAllNodes(hasText(label) and hasClickAction() and hasSetTextAction().not()).onLast().performClick()
        rule.waitForIdle()
    }

    private fun shot(name: String, dialog: Boolean = false) {
        val dir = System.getenv("SCREENSHOT_DIR") ?: return
        val view = (if (dialog) ShadowDialog.getLatestDialog().window!! else rule.activity.window).decorView
        rule.runOnUiThread {
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            File(dir, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }

    @Test fun `marks become edits`() {
        strike(Words(2, "very slowly"))
        val w = Words(2, "very slowly")
        assertEquals(listOf(EditKind.DELETE to (w.start to w.end + 1)), edits.map { it.kind to (it.start to it.end) })

        caretAfter(Words(2, "twelve,"))
        rule.onNodeWithTag("entry").performTextInput("and")
        shot("dialog", dialog = true)
        press("Insert")
        assertEquals(" and", edits.last().text)
        assertEquals(Words(2, "twelve,").end, edits.last().start)

        circle(Words(3, "definately"))
        rule.onNodeWithTag("entry").performTextInput("definitely")
        // The mode switch is also labelled Replace; the last one is the confirm button.
        press("Replace")
        assertEquals("definately", edits.last().quoted)

        circle(Words(1, "a hundred years"))
        press("Comment")
        rule.onNodeWithTag("entry").performTextInput("Check the date")
        press("Add comment")
        assertEquals("a hundred years", edits.last().quoted)
        shot("editor")

        rule.onNodeWithText("Review 4").performClick()
        rule.waitForIdle()
        rule.onNodeWithText("Check the date").assertExists()
        shot("review", dialog = true)
    }

    @Test fun `eraser and side button remove marks and undo restores them`() {
        val w = Words(1, "lighthouse")
        strike(w)
        strike(w, MotionEvent.TOOL_TYPE_ERASER)
        assertTrue(edits.isEmpty())
        rule.runOnUiThread { vm.undo() }
        rule.waitForIdle()
        assertEquals(1, edits.size)
        strike(w, buttons = MotionEvent.BUTTON_STYLUS_PRIMARY)
        assertTrue(edits.isEmpty())
        strike(w)
        strike(w, buttons = MotionEvent.BUTTON_STYLUS_PRIMARY, samsung = true)
        assertTrue(edits.isEmpty())
    }

    @Test fun `a finger does not mark the page`() {
        strike(Words(1, "lighthouse"), MotionEvent.TOOL_TYPE_FINGER)
        assertTrue(edits.isEmpty())
    }

    @Test fun `tapping a mark opens it`() {
        val w = Words(1, "lighthouse")
        strike(w)
        pen(listOf(Offset(w.left + 20, w.middle), Offset(w.left + 21, w.middle)))
        assertTrue(vm.state.value.entry is Entry.Existing)
    }

    @Test fun `writing on the page adds words and paragraphs`() {
        vm.handwriting = HandwritingReader { _, _, _, _ -> listOf("gently") }
        rule.runOnUiThread { vm.close() }
        openPractice()
        rule.onNodeWithContentDescription("Write on the page").performClick()
        rule.waitForIdle()

        val gap = Words(2, "Marta")
        val below = Words(2, "count.").baseline + 90
        pen(listOf(Offset(gap.left, below), Offset(gap.left + 60, below + 24)))
        pen(listOf(Offset(gap.left + 70, below), Offset(gap.left + 120, below + 24)))
        shot("writing")
        rule.waitUntil(5000) { rule.mainClock.advanceTimeBy(500); vm.state.value.entry != null }
        rule.waitForIdle()
        press("Insert")
        assertEquals("\ngently", edits.single().text)
        assertEquals(2, edits.single().para)

        val w = Words(3, "reached")
        pen(listOf(Offset(w.right + 2, w.middle - 30), Offset(w.right + 60, w.middle - 20)))
        rule.waitUntil(5000) { rule.mainClock.advanceTimeBy(500); vm.state.value.entry != null }
        rule.waitForIdle()
        press("Insert")
        assertEquals(" gently" to w.end, edits.last().let { it.text to it.start })
        shot("written")

        rule.onNodeWithContentDescription("Back to marking").performClick()
        rule.waitForIdle()
        rule.onNodeWithText("gently").performClick()
        rule.waitForIdle()
        assertTrue((vm.state.value.entry as Entry.Existing).edit.addsBelow)
    }
}
