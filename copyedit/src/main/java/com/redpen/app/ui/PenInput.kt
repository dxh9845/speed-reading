package com.redpen.app.ui

import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.changedToDownIgnoreConsumed
import androidx.compose.ui.input.pointer.isPrimaryPressed
import androidx.compose.ui.input.pointer.isSecondaryPressed
import androidx.compose.ui.input.pointer.pointerInput
import com.redpen.app.data.InkPoint

interface PenListener {
    fun onPoint(point: InkPoint, first: Boolean, erasing: Boolean)
    fun onEnd(erasing: Boolean)
    fun onCancel()
}

/**
 * Takes pen strokes before anything underneath sees them, and leaves fingers alone so they still
 * scroll. While the pen is down every other touch is swallowed, so a resting palm does nothing.
 */
@OptIn(ExperimentalComposeUiApi::class) // Historical points, for smooth ink
fun Modifier.penInput(fingerDraws: Boolean, listener: PenListener): Modifier =
    pointerInput(fingerDraws, listener) {
        awaitPointerEventScope {
            var pen: PointerId? = null
            var erasing = false
            fun point(at: Offset, time: Long) = InkPoint(at.x, at.y, time)
            while (true) {
                val event = awaitPointerEvent(PointerEventPass.Initial)
                if (pen == null) {
                    val down = event.changes.firstOrNull {
                        it.changedToDownIgnoreConsumed() && (it.type != PointerType.Touch || fingerDraws)
                    } ?: continue
                    pen = down.id
                    erasing = down.type == PointerType.Eraser ||
                        // The tip alone reports no button, so for a pen "primary" is the side button.
                        (down.type == PointerType.Stylus &&
                            (event.buttons.isPrimaryPressed || event.buttons.isSecondaryPressed))
                    listener.onPoint(point(down.position, down.uptimeMillis), true, erasing)
                } else {
                    val change = event.changes.firstOrNull { it.id == pen }
                    when {
                        // The system took the gesture away, for example for a navigation swipe.
                        change == null || (!change.pressed && change.isConsumed) -> {
                            pen = null
                            listener.onCancel()
                        }
                        !change.pressed -> {
                            pen = null
                            listener.onEnd(erasing)
                        }
                        else -> {
                            change.historical.forEach {
                                listener.onPoint(point(it.position, it.uptimeMillis), false, erasing)
                            }
                            listener.onPoint(point(change.position, change.uptimeMillis), false, erasing)
                        }
                    }
                }
                event.changes.forEach { it.consume() }
            }
        }
    }
