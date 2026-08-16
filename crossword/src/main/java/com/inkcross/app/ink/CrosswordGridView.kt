package com.inkcross.app.ink

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.AttributeSet
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.ViewConfiguration
import com.inkcross.app.model.Cursor
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.SolveState
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** What a pen stroke does when it lands on the grid. */
enum class PenMode { WRITE, ERASE, SELECT }

/** Colours handed down from the Compose theme so the grid matches the rest of the app. */
data class GridColors(
    val background: Int,
    val square: Int,
    val block: Int,
    val gridLine: Int,
    val cursor: Int,
    val entryHighlight: Int,
    val hover: Int,
    val letter: Int,
    val revealedLetter: Int,
    val wrong: Int,
    val number: Int,
    val ink: Int,
    val circle: Int,
    val shade: Int,
)

/**
 * The crossword grid, drawn and driven directly rather than through Compose so that every
 * detail of a stylus event is available: the tool type that separates an S Pen from a
 * palm, the eraser end and side button, pressure for stroke weight, the in-between points
 * Android batches into each move event, and hover, which the pen reports while it is still
 * above the screen.
 *
 * Writing works letter by letter across squares: strokes are collected as they are drawn,
 * and once the pen has been still for a moment they are grouped per square and handed to
 * the recognizer through [onInkSettled].
 */
class CrosswordGridView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {

    var puzzle: Puzzle? = null
        set(value) {
            field = value
            resetView()
            invalidate()
        }

    var state: SolveState = SolveState.empty(0)
        set(value) {
            field = value
            invalidate()
        }

    var cursor: Cursor = Cursor(0, Direction.ACROSS)
        set(value) {
            field = value
            invalidate()
        }

    var penMode: PenMode = PenMode.WRITE
        set(value) {
            field = value
            if (value != PenMode.WRITE) discardInk()
            invalidate()
        }

    /** When set, only a stylus writes; fingers select squares and pan, as a palm would. */
    var stylusOnlyWriting: Boolean = true

    /** How long the pen must rest before the strokes it left are recognised. */
    var inkSettleMillis: Long = 550L

    var colors: GridColors = DEFAULT_COLORS
        set(value) {
            field = value
            invalidate()
        }

    var onCellTapped: (Int) -> Unit = {}
    var onHoverCell: (Int?) -> Unit = {}
    var onEraseCell: (Int) -> Unit = {}
    var onLetterTyped: (Char) -> Unit = {}
    var onBackspace: () -> Unit = {}
    var onArrowKey: (rowDelta: Int, colDelta: Int) -> Unit = { _, _ -> }

    /** The strokes written in each square, handed over once the pen has settled. */
    var onInkSettled: (List<CellInk>) -> Unit = {}

    private val squarePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val letterPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }
    private val numberPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val circlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val inkPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val scratchRect = RectF()
    private val scratchPath = Path()

    private var cellSize = 0f
    private var originX = 0f
    private var originY = 0f
    private var scale = 1f
    private var panX = 0f
    private var panY = 0f

    private val strokes = mutableListOf<InkStroke>()
    private var activePoints: MutableList<InkPoint>? = null
    private var gesture = Gesture.NONE
    private var downX = 0f
    private var downY = 0f
    private var stylusDown = false
    private var hoveredCell: Int? = null
    private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop

    private val settleInk = Runnable { dispatchInk() }

    private val scaleDetector = ScaleGestureDetector(
        context,
        object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
            override fun onScale(detector: ScaleGestureDetector): Boolean {
                val next = (scale * detector.scaleFactor).coerceIn(1f, 4f)
                // Keep the point under the fingers fixed while the grid grows.
                val focusX = detector.focusX
                val focusY = detector.focusY
                panX = focusX - (focusX - panX) * (next / scale)
                panY = focusY - (focusY - panY) * (next / scale)
                scale = next
                clampPan()
                invalidate()
                return true
            }
        },
    )

    private enum class Gesture { NONE, TAP, INK, ERASE, TRANSFORM }

    init {
        isFocusableInTouchMode = true
        isHapticFeedbackEnabled = true
    }

    // ---------------------------------------------------------------- layout and drawing

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        measureGrid()
    }

    private fun measureGrid() {
        val current = puzzle ?: return
        cellSize = min(
            width.toFloat() / current.width,
            height.toFloat() / current.height,
        )
        originX = (width - cellSize * current.width) / 2f
        originY = (height - cellSize * current.height) / 2f
    }

    private fun resetView() {
        scale = 1f
        panX = 0f
        panY = 0f
        discardInk()
        measureGrid()
    }

    override fun onDraw(canvas: Canvas) {
        val current = puzzle ?: return
        if (cellSize <= 0f) measureGrid()

        canvas.drawColor(colors.background)
        canvas.save()
        canvas.translate(panX, panY)
        canvas.scale(scale, scale)

        val currentClue = current.clueAt(cursor.index, cursor.direction)
        val entryCells = currentClue?.let { current.cellIndices(it) }?.toSet().orEmpty()

        letterPaint.textSize = cellSize * 0.62f
        numberPaint.textSize = cellSize * 0.26f
        numberPaint.color = colors.number
        linePaint.strokeWidth = max(1f, cellSize * 0.035f)
        linePaint.color = colors.gridLine
        circlePaint.strokeWidth = max(1f, cellSize * 0.04f)
        circlePaint.color = colors.circle

        for (index in current.cells.indices) {
            val cell = current.cells[index]
            val left = originX + cell.col * cellSize
            val top = originY + cell.row * cellSize
            scratchRect.set(left, top, left + cellSize, top + cellSize)

            if (cell.isVoid) continue
            squarePaint.color = when {
                cell.isBlock -> colors.block
                index == cursor.index -> colors.cursor
                index in entryCells -> colors.entryHighlight
                cell.shaded -> colors.shade
                else -> colors.square
            }
            canvas.drawRect(scratchRect, squarePaint)

            if (index == hoveredCell && index != cursor.index && !cell.isBlock) {
                squarePaint.color = colors.hover
                canvas.drawRect(scratchRect, squarePaint)
            }
            if (cell.isBlock) {
                canvas.drawRect(scratchRect, linePaint)
                continue
            }
            if (cell.circled) {
                canvas.drawCircle(
                    scratchRect.centerX(),
                    scratchRect.centerY(),
                    cellSize * 0.44f,
                    circlePaint,
                )
            }
            canvas.drawRect(scratchRect, linePaint)

            cell.number?.let { number ->
                canvas.drawText(
                    number.toString(),
                    left + cellSize * 0.08f,
                    top + cellSize * 0.30f,
                    numberPaint,
                )
            }

            val entry = state.entryAt(index)
            if (entry.isNotEmpty()) {
                letterPaint.color = when {
                    index in state.wrong -> colors.wrong
                    index in state.revealed -> colors.revealedLetter
                    else -> colors.letter
                }
                // Rebus squares hold several letters; shrink them to fit the square.
                letterPaint.textSize =
                    if (entry.length > 1) cellSize * (0.62f / entry.length).coerceAtLeast(0.22f)
                    else cellSize * 0.62f
                canvas.drawText(
                    entry,
                    scratchRect.centerX(),
                    scratchRect.centerY() + letterPaint.textSize * 0.36f,
                    letterPaint,
                )
            }

            if (index in state.wrong) {
                linePaint.color = colors.wrong
                canvas.drawLine(
                    scratchRect.right - cellSize * 0.28f,
                    scratchRect.top + cellSize * 0.08f,
                    scratchRect.right - cellSize * 0.06f,
                    scratchRect.top + cellSize * 0.30f,
                    linePaint,
                )
                linePaint.color = colors.gridLine
            }
        }

        drawInk(canvas)
        canvas.restore()
    }

    private fun drawInk(canvas: Canvas) {
        if (strokes.isEmpty() && activePoints.isNullOrEmpty()) return
        inkPaint.color = colors.ink
        val all = strokes + listOfNotNull(activePoints?.takeIf { it.size > 1 }?.let(::InkStroke))
        for (stroke in all) {
            if (stroke.points.size < 2) {
                val point = stroke.points.firstOrNull() ?: continue
                inkPaint.strokeWidth = strokeWidthFor(point.pressure)
                canvas.drawPoint(point.x, point.y, inkPaint)
                continue
            }
            scratchPath.reset()
            scratchPath.moveTo(stroke.points[0].x, stroke.points[0].y)
            var pressure = stroke.points[0].pressure
            for (i in 1 until stroke.points.size) {
                val point = stroke.points[i]
                val previous = stroke.points[i - 1]
                // Quadratic segments keep fast strokes smooth instead of faceted.
                scratchPath.quadTo(
                    previous.x,
                    previous.y,
                    (previous.x + point.x) / 2f,
                    (previous.y + point.y) / 2f,
                )
                pressure = max(pressure, point.pressure)
            }
            inkPaint.strokeWidth = strokeWidthFor(pressure)
            canvas.drawPath(scratchPath, inkPaint)
        }
    }

    private fun strokeWidthFor(pressure: Float): Float =
        cellSize * 0.06f * (0.55f + 0.9f * pressure.coerceIn(0f, 1f))

    // ------------------------------------------------------------------------- pen input

    override fun onHoverEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_HOVER_ENTER, MotionEvent.ACTION_HOVER_MOVE -> {
                val cell = cellAt(event.x, event.y)
                if (cell != hoveredCell) {
                    hoveredCell = cell
                    onHoverCell(cell)
                    invalidate()
                }
            }
            MotionEvent.ACTION_HOVER_EXIT -> {
                if (hoveredCell != null) {
                    hoveredCell = null
                    onHoverCell(null)
                    invalidate()
                }
            }
        }
        return true
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (puzzle == null) return false
        if (gesture == Gesture.TRANSFORM || event.pointerCount > 1) {
            return handleTransform(event)
        }

        val toolType = event.getToolType(0)
        val isStylus = toolType == MotionEvent.TOOL_TYPE_STYLUS
        val isEraserTool = toolType == MotionEvent.TOOL_TYPE_ERASER
        val buttonHeld = event.buttonState and
            (MotionEvent.BUTTON_STYLUS_PRIMARY or MotionEvent.BUTTON_SECONDARY) != 0

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                // A palm landing next to a pen that is already writing must not draw.
                if (stylusDown && !isStylus && !isEraserTool) return true
                if (stylusOnlyWriting && !isStylus && !isEraserTool && penMode != PenMode.SELECT) {
                    gesture = Gesture.TAP
                } else {
                    gesture = when {
                        isEraserTool || buttonHeld || penMode == PenMode.ERASE -> Gesture.ERASE
                        penMode == PenMode.WRITE -> Gesture.INK
                        else -> Gesture.TAP
                    }
                }
                if (isStylus || isEraserTool) {
                    stylusDown = true
                    // Ask for unbuffered events so ink keeps up with a fast hand.
                    requestUnbufferedDispatch(event)
                }
                downX = event.x
                downY = event.y
                parent?.requestDisallowInterceptTouchEvent(gesture != Gesture.TAP)

                when (gesture) {
                    Gesture.INK -> {
                        removeCallbacks(settleInk)
                        activePoints = mutableListOf(pointFrom(event, 0, event.eventTime))
                    }
                    Gesture.ERASE -> eraseAt(event.x, event.y)
                    else -> Unit
                }
                invalidate()
                return true
            }

            MotionEvent.ACTION_MOVE -> {
                when (gesture) {
                    Gesture.INK -> {
                        val points = activePoints ?: return true
                        // Historical points are the samples Android batched into this event.
                        for (h in 0 until event.historySize) {
                            points.add(historicalPointFrom(event, 0, h))
                        }
                        points.add(pointFrom(event, 0, event.eventTime))
                        invalidate()
                    }
                    Gesture.ERASE -> {
                        for (h in 0 until event.historySize) {
                            eraseAt(event.getHistoricalX(h), event.getHistoricalY(h))
                        }
                        eraseAt(event.x, event.y)
                    }
                    Gesture.TAP -> {
                        if (abs(event.x - downX) > touchSlop || abs(event.y - downY) > touchSlop) {
                            // A drag with one finger pans a zoomed-in grid instead of selecting.
                            if (scale > 1f) {
                                panX += event.x - downX
                                panY += event.y - downY
                                downX = event.x
                                downY = event.y
                                clampPan()
                                invalidate()
                            } else {
                                gesture = Gesture.NONE
                            }
                        }
                    }
                    else -> Unit
                }
                return true
            }

            MotionEvent.ACTION_UP -> {
                when (gesture) {
                    Gesture.INK -> {
                        val points = activePoints
                        activePoints = null
                        val moved = abs(event.x - downX) > touchSlop ||
                            abs(event.y - downY) > touchSlop
                        if (points != null && !moved && strokes.isEmpty()) {
                            // Tapping with the pen selects a square instead of leaving a dot.
                            cellAt(event.x, event.y)?.let(onCellTapped)
                        } else if (points != null) {
                            points.add(pointFrom(event, 0, event.eventTime))
                            strokes.add(InkStroke(points.toList()))
                            // Give the writer a moment to add another stroke to this letter.
                            postDelayed(settleInk, inkSettleMillis)
                        }
                    }
                    Gesture.TAP -> {
                        if (abs(event.x - downX) <= touchSlop &&
                            abs(event.y - downY) <= touchSlop
                        ) {
                            cellAt(event.x, event.y)?.let { index ->
                                // Ink already on the grid belongs to where it was written.
                                if (strokes.isNotEmpty()) dispatchInk()
                                onCellTapped(index)
                            }
                        }
                    }
                    else -> Unit
                }
                endGesture(event)
                invalidate()
                return true
            }

            MotionEvent.ACTION_CANCEL -> {
                if (gesture == Gesture.INK) activePoints = null
                endGesture(event)
                invalidate()
                return true
            }
        }
        return true
    }

    private fun endGesture(event: MotionEvent) {
        val toolType = event.getToolType(0)
        if (toolType == MotionEvent.TOOL_TYPE_STYLUS || toolType == MotionEvent.TOOL_TYPE_ERASER) {
            stylusDown = false
        }
        gesture = Gesture.NONE
        parent?.requestDisallowInterceptTouchEvent(false)
    }

    /** Two fingers pinch to zoom and drag to pan; ink in progress is kept, not lost. */
    private fun handleTransform(event: MotionEvent): Boolean {
        if (gesture == Gesture.INK) {
            activePoints = null
        }
        gesture = Gesture.TRANSFORM
        scaleDetector.onTouchEvent(event)
        when (event.actionMasked) {
            MotionEvent.ACTION_POINTER_DOWN -> {
                downX = event.getX(0)
                downY = event.getY(0)
            }
            MotionEvent.ACTION_MOVE -> if (!scaleDetector.isInProgress) {
                panX += event.getX(0) - downX
                panY += event.getY(0) - downY
                downX = event.getX(0)
                downY = event.getY(0)
                clampPan()
                invalidate()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                gesture = Gesture.NONE
                parent?.requestDisallowInterceptTouchEvent(false)
            }
        }
        return true
    }

    private fun pointFrom(event: MotionEvent, pointerIndex: Int, time: Long): InkPoint =
        InkPoint(
            x = toGridX(event.getX(pointerIndex)),
            y = toGridY(event.getY(pointerIndex)),
            timestamp = time,
            pressure = event.getPressure(pointerIndex),
        )

    private fun historicalPointFrom(event: MotionEvent, pointerIndex: Int, position: Int): InkPoint =
        InkPoint(
            x = toGridX(event.getHistoricalX(pointerIndex, position)),
            y = toGridY(event.getHistoricalY(pointerIndex, position)),
            timestamp = event.getHistoricalEventTime(position),
            pressure = event.getHistoricalPressure(pointerIndex, position),
        )

    private fun eraseAt(x: Float, y: Float) {
        val index = cellAt(x, y) ?: return
        // Ink waiting to be recognised over this square goes with it.
        val remaining = strokes.filter { stroke ->
            cellAtGrid(stroke.centerX, stroke.centerY) != index
        }
        if (remaining.size != strokes.size) {
            strokes.clear()
            strokes.addAll(remaining)
            invalidate()
        }
        onEraseCell(index)
    }

    private fun dispatchInk() {
        removeCallbacks(settleInk)
        if (strokes.isEmpty()) return
        val current = puzzle ?: return
        val groups = StrokeSegmenter.groupByCell(strokes.toList()) { x, y -> writableCellAt(x, y) }
        strokes.clear()
        invalidate()
        if (groups.isEmpty()) return

        onInkSettled(
            groups.map { (index, cellStrokes) ->
                val cell = current.cells[index]
                CellInk(
                    cellIndex = index,
                    strokes = cellStrokes,
                    left = originX + cell.col * cellSize,
                    top = originY + cell.row * cellSize,
                    size = cellSize,
                )
            }
        )
    }

    private fun discardInk() {
        removeCallbacks(settleInk)
        strokes.clear()
        activePoints = null
    }

    /** Recognise whatever is on the grid right now, without waiting for the settle delay. */
    fun flushInk() = dispatchInk()

    // ------------------------------------------------------------------------- geometry

    private fun toGridX(screenX: Float): Float = (screenX - panX) / scale

    private fun toGridY(screenY: Float): Float = (screenY - panY) / scale

    /** The square under a point given in screen coordinates. */
    fun cellAt(screenX: Float, screenY: Float): Int? =
        cellAtGrid(toGridX(screenX), toGridY(screenY))

    private fun cellAtGrid(x: Float, y: Float): Int? {
        val current = puzzle ?: return null
        if (cellSize <= 0f) return null
        val col = ((x - originX) / cellSize).toInt()
        val row = ((y - originY) / cellSize).toInt()
        if (x < originX || y < originY) return null
        if (row !in 0 until current.height || col !in 0 until current.width) return null
        return current.index(row, col)
    }

    private fun writableCellAt(x: Float, y: Float): Int? {
        val index = cellAtGrid(x, y) ?: return null
        return if (puzzle?.cells?.get(index)?.isPlayable == true) index else null
    }

    private fun clampPan() {
        val current = puzzle ?: return
        val gridWidth = cellSize * current.width * scale
        val gridHeight = cellSize * current.height * scale
        val minX = min(0f, width - gridWidth - originX * scale)
        val maxX = max(0f, -originX * scale)
        val minY = min(0f, height - gridHeight - originY * scale)
        val maxY = max(0f, -originY * scale)
        panX = panX.coerceIn(minX, maxX)
        panY = panY.coerceIn(minY, maxY)
    }

    // ------------------------------------------------------- hardware keyboard, if any

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        val char = event.unicodeChar.toChar()
        return when {
            keyCode == KeyEvent.KEYCODE_DEL -> {
                onBackspace()
                true
            }
            keyCode == KeyEvent.KEYCODE_DPAD_LEFT -> {
                onArrowKey(0, -1); true
            }
            keyCode == KeyEvent.KEYCODE_DPAD_RIGHT -> {
                onArrowKey(0, 1); true
            }
            keyCode == KeyEvent.KEYCODE_DPAD_UP -> {
                onArrowKey(-1, 0); true
            }
            keyCode == KeyEvent.KEYCODE_DPAD_DOWN -> {
                onArrowKey(1, 0); true
            }
            char.isLetter() -> {
                onLetterTyped(char.uppercaseChar())
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(settleInk)
        super.onDetachedFromWindow()
    }

    companion object {
        private val DEFAULT_COLORS = GridColors(
            background = Color.TRANSPARENT,
            square = Color.WHITE,
            block = Color.BLACK,
            gridLine = Color.DKGRAY,
            cursor = Color.parseColor("#FFD54F"),
            entryHighlight = Color.parseColor("#BBDEFB"),
            hover = Color.parseColor("#22000000"),
            letter = Color.BLACK,
            revealedLetter = Color.parseColor("#1565C0"),
            wrong = Color.parseColor("#C62828"),
            number = Color.DKGRAY,
            ink = Color.parseColor("#3949AB"),
            circle = Color.GRAY,
            shade = Color.parseColor("#E0E0E0"),
        )
    }
}
