package com.jambreaker.game.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.jambreaker.game.GameState
import com.jambreaker.game.model.EXIT_ROW
import com.jambreaker.game.model.GRID
import com.jambreaker.game.model.Vehicle
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private val Asphalt = Color(0xFF2A2E36)
private val Slot = Color(0xFF323741)
private val Frame = Color(0xFF4A505C)
private val TargetRed = Color(0xFFE8433A)

private val Palette = listOf(
    Color(0xFF3D8BF2), Color(0xFFF2B33D), Color(0xFF3DBF7A), Color(0xFF9A5CF0),
    Color(0xFF2EC4C4), Color(0xFFF27A3D), Color(0xFFE85FA8), Color(0xFF8FBF3D),
    Color(0xFF5C6BF0), Color(0xFFC9A27A), Color(0xFF7AA6C9), Color(0xFFD9D24A),
)

fun vehicleColor(index: Int): Color =
    if (index == 0) TargetRed else Palette[(index - 1) % Palette.size]

@Composable
fun Board(game: GameState, onExited: () -> Unit, modifier: Modifier = Modifier) {
    BoxWithConstraints(modifier.aspectRatio(1f)) {
        val density = LocalDensity.current
        val sizePx = constraints.maxWidth.toFloat()
        val frame = with(density) { 12.dp.toPx() }
        val cell = (sizePx - 2 * frame) / GRID

        Canvas(Modifier.fillMaxSize()) { drawBoard(frame, cell) }

        // Hint ghost: dashed outline where the suggested vehicle should go.
        game.hint?.let { h ->
            val v = game.puzzle.vehicles[h.index]
            val pulse by rememberInfiniteTransition(label = "hint").animateFloat(
                initialValue = 0.35f, targetValue = 1f,
                animationSpec = infiniteRepeatable(tween(650), RepeatMode.Reverse), label = "pulse",
            )
            val x = frame + (if (v.horizontal) h.to else v.fixed) * cell
            val y = frame + (if (v.horizontal) v.fixed else h.to) * cell
            Canvas(
                Modifier
                    .offset { IntOffset(x.roundToInt(), y.roundToInt()) }
                    .size(with(density) { vehicleWidth(v, cell).toDp() }, with(density) { vehicleHeight(v, cell).toDp() })
                    .alpha(pulse)
            ) {
                val p = size.minDimension * 0.08f
                drawRoundRect(
                    color = Color.White,
                    topLeft = Offset(p, p),
                    size = Size(size.width - 2 * p, size.height - 2 * p),
                    cornerRadius = CornerRadius(size.minDimension * 0.22f),
                    style = Stroke(width = 3.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 10f))),
                )
            }
        }

        game.puzzle.vehicles.forEachIndexed { i, v ->
            key(i) {
                VehicleView(
                    game = game,
                    index = i,
                    vehicle = v,
                    frame = frame,
                    cell = cell,
                    hinted = game.hint?.index == i,
                    onExited = onExited,
                )
            }
        }
    }
}

private fun vehicleWidth(v: Vehicle, cell: Float) = if (v.horizontal) cell * v.length else cell
private fun vehicleHeight(v: Vehicle, cell: Float) = if (v.horizontal) cell else cell * v.length

private fun DrawScope.drawBoard(frame: Float, cell: Float) {
    val r = CornerRadius(frame * 1.6f)
    drawRoundRect(Frame, cornerRadius = r)
    drawRoundRect(
        Asphalt,
        topLeft = Offset(frame * 0.5f, frame * 0.5f),
        size = Size(size.width - frame, size.height - frame),
        cornerRadius = r,
    )
    // Parking slots.
    val inset = cell * 0.06f
    for (row in 0 until GRID) for (col in 0 until GRID) {
        drawRoundRect(
            Slot,
            topLeft = Offset(frame + col * cell + inset, frame + row * cell + inset),
            size = Size(cell - 2 * inset, cell - 2 * inset),
            cornerRadius = CornerRadius(cell * 0.14f),
        )
    }
    // Exit: a gap in the right-hand frame, marked with chevrons.
    val top = frame + EXIT_ROW * cell
    drawRect(Asphalt, topLeft = Offset(size.width - frame, top), size = Size(frame, cell))
    val chevron = Color(0xFFE8433A).copy(alpha = 0.55f)
    for (k in 0..1) {
        val cx = frame + (GRID - 1) * cell + cell * (0.38f + k * 0.24f)
        val cy = top + cell / 2
        val s = cell * 0.13f
        val path = Path().apply {
            moveTo(cx - s, cy - s * 1.4f)
            lineTo(cx + s, cy)
            lineTo(cx - s, cy + s * 1.4f)
        }
        drawPath(path, chevron, style = Stroke(width = cell * 0.07f))
    }
}

@Composable
private fun VehicleView(
    game: GameState,
    index: Int,
    vehicle: Vehicle,
    frame: Float,
    cell: Float,
    hinted: Boolean,
    onExited: () -> Unit,
) {
    val density = LocalDensity.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val pos = game.positions[index]
    val solved = game.solved
    val anim = remember { Animatable(pos.toFloat()) }
    var dragging by remember { mutableStateOf(false) }
    val currentCell by rememberUpdatedState(cell)
    val currentOnExited by rememberUpdatedState(onExited)

    LaunchedEffect(pos, solved) {
        if (!dragging) anim.animateTo(pos.toFloat(), spring(stiffness = Spring.StiffnessMediumLow))
        if (solved && index == 0) {
            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
            anim.animateTo(GRID + 1.5f, tween(550, easing = FastOutLinearInEasing))
            currentOnExited()
        }
    }

    val p = anim.value
    val x = frame + (if (vehicle.horizontal) p else vehicle.fixed.toFloat()) * cell
    val y = frame + (if (vehicle.horizontal) vehicle.fixed.toFloat() else p) * cell
    val exitFade = if (index == 0) (1f - (p - (GRID - vehicle.length)) / 2.5f).coerceIn(0f, 1f) else 1f

    Box(
        Modifier
            .offset { IntOffset(x.roundToInt(), y.roundToInt()) }
            .size(
                with(density) { vehicleWidth(vehicle, cell).toDp() },
                with(density) { vehicleHeight(vehicle, cell).toDp() },
            )
            .alpha(exitFade)
            .pointerInput(game, index) {
                var range = 0..0
                var value = 0f
                var active = false
                fun finish() {
                    if (!active) return
                    active = false
                    dragging = false
                    val target = value.roundToInt().coerceIn(range)
                    if (game.move(index, target)) {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    } else {
                        scope.launch { anim.animateTo(target.toFloat(), spring(stiffness = Spring.StiffnessMedium)) }
                    }
                }
                detectDragGestures(
                    onDragStart = {
                        if (game.solved) return@detectDragGestures
                        active = true
                        dragging = true
                        range = game.range(index)
                        value = game.positions[index].toFloat()
                    },
                    onDrag = { change, amount ->
                        if (!active) return@detectDragGestures
                        change.consume()
                        val d = if (vehicle.horizontal) amount.x else amount.y
                        value = (value + d / currentCell).coerceIn(range.first.toFloat(), range.last.toFloat())
                        val snapTo = value
                        scope.launch { anim.snapTo(snapTo) }
                    },
                    onDragEnd = { finish() },
                    onDragCancel = { finish() },
                )
            }
    ) {
        Canvas(Modifier.fillMaxSize()) {
            drawVehicle(vehicle, vehicleColor(index), target = index == 0, glow = hinted)
        }
    }
}

/** Draws a top-down car (length 2) or truck (length 3); the front is the far end. */
private fun DrawScope.drawVehicle(v: Vehicle, color: Color, target: Boolean, glow: Boolean) {
    val h = v.horizontal
    val long = if (h) size.width else size.height
    val short = if (h) size.height else size.width
    val pad = short * 0.08f

    // Rect in (along, across) coordinates mapped to the vehicle's orientation.
    fun rect(a0: Float, a1: Float, c0: Float, c1: Float, col: Color, radius: Float = 0f) {
        val (o, s) = if (h) Offset(a0, c0) to Size(a1 - a0, c1 - c0)
        else Offset(c0, a0) to Size(c1 - c0, a1 - a0)
        drawRoundRect(col, topLeft = o, size = s, cornerRadius = CornerRadius(radius))
    }
    fun dot(a: Float, c: Float, r: Float, col: Color) =
        drawCircle(col, r, if (h) Offset(a, c) else Offset(c, a))

    val dark = lerp(color, Color.Black, 0.35f)
    val light = lerp(color, Color.White, 0.25f)
    val glass = Color(0xFF1B2330)
    val bodyR = short * 0.24f

    if (glow) rect(0f, long, 0f, short, Color.White.copy(alpha = 0.55f), bodyR * 1.2f)
    // Shadow + body.
    rect(pad + short * 0.04f, long - pad + short * 0.04f, pad + short * 0.06f, short - pad + short * 0.06f,
        Color.Black.copy(alpha = 0.35f), bodyR)
    rect(pad, long - pad, pad, short - pad, color, bodyR)
    rect(pad, long - pad, pad, pad + short * 0.12f, light.copy(alpha = 0.6f), bodyR)

    if (v.length >= 3) {
        // Truck: cargo box with ribs, cab at the front.
        val cabStart = long * 0.70f
        rect(pad + short * 0.06f, cabStart - short * 0.06f, short * 0.18f, short * 0.82f, dark, short * 0.1f)
        val ribs = 4
        for (k in 1..ribs) {
            val a = pad + short * 0.06f + (cabStart - short * 0.12f - pad) * k / (ribs + 1)
            rect(a - short * 0.025f, a + short * 0.025f, short * 0.2f, short * 0.8f, color.copy(alpha = 0.55f))
        }
        rect(cabStart + short * 0.05f, long - pad - short * 0.06f, short * 0.18f, short * 0.82f, light, short * 0.1f)
        rect(long - pad - short * 0.30f, long - pad - short * 0.14f, short * 0.2f, short * 0.8f, glass, short * 0.06f)
    } else {
        // Car: windshield, roof, rear window.
        rect(long * 0.56f, long * 0.72f, short * 0.2f, short * 0.8f, glass, short * 0.08f)
        rect(long * 0.34f, long * 0.56f, short * 0.22f, short * 0.78f, light, short * 0.06f)
        rect(long * 0.20f, long * 0.32f, short * 0.22f, short * 0.78f, glass, short * 0.06f)
        if (target) {
            // Racing stripe for the hero car.
            rect(pad + short * 0.05f, long * 0.20f, short * 0.44f, short * 0.56f, Color.White.copy(alpha = 0.8f))
            rect(long * 0.72f, long - pad - short * 0.05f, short * 0.44f, short * 0.56f, Color.White.copy(alpha = 0.8f))
        }
    }
    // Headlights (front) and tail lights (rear).
    val lr = short * 0.07f
    dot(long - pad - lr * 1.2f, short * 0.24f, lr, Color(0xFFFFF4C2))
    dot(long - pad - lr * 1.2f, short * 0.76f, lr, Color(0xFFFFF4C2))
    dot(pad + lr * 1.2f, short * 0.24f, lr * 0.85f, Color(0xFFB3261E))
    dot(pad + lr * 1.2f, short * 0.76f, lr * 0.85f, Color(0xFFB3261E))
}
