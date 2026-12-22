package com.redpen.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.redpen.app.core.DocTab
import com.redpen.app.core.Edit
import com.redpen.app.core.EditKind
import com.redpen.app.core.Mark
import com.redpen.app.core.Para
import com.redpen.app.core.Place
import com.redpen.app.core.Pt
import com.redpen.app.core.SpanKind
import com.redpen.app.core.StrokeInterpreter
import com.redpen.app.core.TextLine
import com.redpen.app.data.HandwritingReader
import com.redpen.app.data.InkPoint
import com.redpen.app.data.readAll
import com.redpen.app.data.writtenLines
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

/** Where each visible paragraph sits, so that ink can be matched to the text beneath it. */
private class PageLayout {
    class Entry(var coords: LayoutCoordinates? = null, var text: TextLayoutResult? = null, var fontPx: Float = 0f)

    var page: LayoutCoordinates? = null
    val paras = mutableMapOf<Int, Entry>()

    /** New paragraphs shown on the page, by edit. */
    val added = mutableMapOf<Long, LayoutCoordinates>()

    fun addedAt(at: Pt): Long? {
        val page = page ?: return null
        return added.entries.firstOrNull { (_, c) ->
            c.isAttached && page.localBoundingBoxOf(c).contains(Offset(at.x, at.y))
        }?.key
    }

    fun lines(): List<TextLine> {
        val page = page ?: return emptyList()
        return paras.toSortedMap().flatMap { (index, entry) ->
            val coords = entry.coords?.takeIf { it.isAttached } ?: return@flatMap emptyList()
            val layout = entry.text ?: return@flatMap emptyList()
            val origin = page.localPositionOf(coords, Offset.Zero)
            (0 until layout.lineCount).map { line ->
                val start = layout.getLineStart(line)
                val end = maxOf(start, layout.getLineEnd(line, visibleEnd = true))
                val baseline = origin.y + layout.getLineBaseline(line)
                TextLine(
                    para = index,
                    start = start,
                    top = baseline - 0.78f * entry.fontPx,
                    bottom = baseline + 0.22f * entry.fontPx,
                    edges = FloatArray(end - start + 1) { origin.x + layout.xOf(line, start + it) },
                )
            }
        }
    }
}

private fun TextLayoutResult.xOf(line: Int, offset: Int): Float =
    if (offset >= getLineEnd(line, visibleEnd = true) && offset > getLineStart(line)) getLineRight(line)
    else getHorizontalPosition(offset, usePrimaryDirection = true)

@Composable
fun Page(
    tab: DocTab,
    edits: List<Edit>,
    fingerDraws: Boolean,
    writing: Boolean,
    handwriting: HandwritingReader,
    onMark: (Mark) -> Unit,
    onWritten: (String, Place) -> Unit,
    onHint: (String) -> Unit,
    onTapEdit: (Edit) -> Unit,
    onErase: (List<Edit>) -> Unit,
    modifier: Modifier = Modifier,
) = key(tab.id) {
    val layout = remember { PageLayout() }
    val ink = remember { mutableStateListOf<InkPoint>() }
    // Handwriting waiting to be read, in write mode.
    val written = remember { mutableStateListOf<List<InkPoint>>() }
    var version by remember { mutableIntStateOf(0) }
    val currentWriting by rememberUpdatedState(writing)
    var erasing by remember { mutableStateOf(false) }
    val currentTab by rememberUpdatedState(tab)
    val currentEdits by rememberUpdatedState(edits.filter { it.tabId == tab.id && !it.conflict })
    val currentOnMark by rememberUpdatedState(onMark)
    val currentOnTap by rememberUpdatedState(onTapEdit)
    val currentOnErase by rememberUpdatedState(onErase)
    val inkColor = MaterialTheme.colorScheme.primary
    val eraserColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)

    fun find(at: Pt, lines: List<TextLine>): Edit? {
        val added = layout.addedAt(at)
        return currentEdits.firstOrNull { it.id == added } ?: editAt(at, lines, currentEdits.filter { !it.addsParagraph })
    }

    LaunchedEffect(writing) { if (!writing) written.clear() }
    LaunchedEffect(version) {
        if (written.isEmpty() || ink.isNotEmpty()) return@LaunchedEffect
        delay(1500)
        val strokes = written.toList()
        val text = { para: Int -> currentTab.paras[para].text }
        val firstLine = writtenLines(strokes).first().flatten().map { Pt(it.x, it.y) }
        val place = StrokeInterpreter.placeWriting(firstLine, layout.lines(), text) ?: return@LaunchedEffect
        val before = when (place) {
            is Place.InLine -> text(place.para).take(place.at)
            is Place.Paragraph -> ""
        }
        val reading = try {
            handwriting.readAll(strokes, layout.page?.size?.width?.toFloat() ?: 0f, before).firstOrNull()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            onHint("Handwriting isn't available yet. Check your connection, then write a little more to retry.")
            return@LaunchedEffect
        }
        if (reading == null) {
            onHint("Couldn't read that. Write a little more, or rub it out with the eraser.")
        } else {
            written.clear()
            onWritten(reading, place)
        }
    }

    val listener = remember {
        object : PenListener {
            override fun onPoint(point: InkPoint, first: Boolean, erasing: Boolean) {
                if (first) ink.clear()
                setErasing(erasing)
                ink += point
                if (first) version++
            }

            private fun setErasing(value: Boolean) {
                erasing = value
            }

            override fun onEnd(erasing: Boolean) {
                val points = ink.toList()
                val stroke = points.map { Pt(it.x, it.y) }
                ink.clear()
                val lines = layout.lines()
                version++
                if (erasing) {
                    val rubbed = written.filter { old ->
                        old.any { p -> stroke.any { hypot(it.x - p.x, it.y - p.y) < 24f } }
                    }
                    if (rubbed.isNotEmpty()) written.removeAll(rubbed)
                    else currentOnErase(stroke.mapNotNull { find(it, lines) }.distinct())
                    return
                }
                if (currentWriting) {
                    written += points
                    return
                }
                val mark = StrokeInterpreter.interpret(stroke, lines) { currentTab.paras[it].text }
                if (mark is Mark.Tap) find(mark.at, lines)?.let(currentOnTap) else currentOnMark(mark)
            }

            override fun onCancel() {
                ink.clear()
                version++
            }
        }
    }

    Box(
        modifier
            .fillMaxSize()
            .onGloballyPositioned { layout.page = it }
            .penInput(fingerDraws, listener)
            .pointerInput(Unit) {
                detectTapGestures { at ->
                    find(Pt(at.x, at.y), layout.lines())?.let(currentOnTap)
                }
            },
    ) {
        LazyColumn(
            Modifier.fillMaxSize(),
            state = rememberLazyListState(),
            contentPadding = PaddingValues(top = 16.dp, bottom = 160.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            itemsIndexed(tab.paras) { index, para ->
                Column(horizontalAlignment = Alignment.CenterHorizontally) { Paragraph(para, currentEdits.filter { it.para == index }, layout, index, writing) }
            }
        }
        Canvas(Modifier.fillMaxSize()) {
            written.forEach { drawInk(it, inkColor, 2.5.dp.toPx()) }
            if (ink.isEmpty()) return@Canvas
            drawInk(ink, if (erasing) eraserColor else inkColor, (if (erasing) 18.dp else 2.5.dp).toPx())
        }
    }
}

fun DrawScope.drawInk(points: List<InkPoint>, color: Color, width: Float) {
    if (points.isEmpty()) return
    val path = Path().apply {
        moveTo(points[0].x, points[0].y)
        if (points.size == 1) lineTo(points[0].x + 0.1f, points[0].y)
        for (i in 1 until points.size) {
            val (a, b) = points[i - 1] to points[i]
            quadraticTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
        }
        lineTo(points.last().x, points.last().y)
    }
    drawPath(path, color, style = Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

/** The edit drawn at a point, allowing for the carets and new text that sit around the line. */
private fun editAt(at: Pt, lines: List<TextLine>, edits: List<Edit>): Edit? {
    val line = lines.filter { at.y in (it.top - 0.7f * it.em)..(it.bottom + 0.5f * it.em) }
        .minByOrNull { kotlin.math.abs((it.top + it.bottom) / 2 - at.y) } ?: return null
    val slack = 0.6f * line.em
    return edits.filter { it.para == line.para && it.end >= line.start && it.start <= line.end }
        .filter {
            val from = line.edges[(it.start - line.start).coerceIn(line.edges.indices)]
            val to = line.edges[(it.end - line.start).coerceIn(line.edges.indices)]
            at.x in (from - slack)..(to + slack)
        }
        // Prefer the smallest, so an edit inside a long comment can still be reached.
        .minByOrNull { it.end - it.start }
}

@Composable
private fun Paragraph(para: Para, edits: List<Edit>, layout: PageLayout, index: Int, writing: Boolean) {
    val entry = remember(index) { PageLayout.Entry() }
    DisposableEffect(index) {
        layout.paras[index] = entry
        onDispose { if (layout.paras[index] === entry) layout.paras.remove(index) }
    }
    val colors = MaterialTheme.colorScheme
    val measurer = rememberTextMeasurer()
    var result by remember { mutableStateOf<TextLayoutResult?>(null) }
    val size = when (para.style) {
        "TITLE" -> 30.sp
        "HEADING_1" -> 26.sp
        "HEADING_2" -> 22.sp
        "HEADING_3", "SUBTITLE" -> 20.sp
        else -> 18.sp
    }
    val heading = para.isHeading
    val text = remember(para, colors) { para.annotated(colors.onSurfaceVariant) }
    val width = Modifier
        .widthIn(max = 720.dp)
        .fillMaxWidth()
        .padding(start = if (para.bullet) 48.dp else 28.dp, end = 28.dp)
    edits.filter { it.addsAbove }.forEach { AddedParagraph(it, layout, width) }
    // Write mode opens the paragraphs up to leave room for new ones between them.
    val gap = if (writing) 72.dp else 8.dp
    Box(width.padding(top = if (heading) 12.dp else 0.dp, bottom = if (edits.any { it.addsBelow }) 8.dp else gap)) {
        if (para.bullet) {
            Text("•", Modifier.offset(x = (-20).dp), fontSize = size, lineHeight = 2.em)
        }
        Text(
            text = text,
            style = TextStyle(
                fontFamily = FontFamily.Serif,
                fontSize = size,
                fontWeight = if (heading) FontWeight.SemiBold else FontWeight.Normal,
                // Roomy lines leave space to write marks between them.
                lineHeight = 2.em,
                lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
                color = colors.onBackground,
            ),
            onTextLayout = {
                result = it
                entry.text = it
                entry.fontPx = with(it.layoutInput.density) { size.toPx() }
            },
            modifier = Modifier
                .fillMaxWidth()
                .onGloballyPositioned { entry.coords = it }
                .drawWithContent {
                    val r = result
                    if (r == null || r.layoutInput.text != text) return@drawWithContent drawContent()
                    val font = size.toPx()
                    edits.filter { it.kind == EditKind.COMMENT }.forEach {
                        drawPath(r.getPathForRange(it.start, it.end), Color(0x55F9C80E))
                    }
                    drawContent()
                    edits.filter { !it.addsParagraph }.forEach { drawEdit(it, r, font, colors.primary, measurer) }
                },
        )
    }
    edits.filter { it.addsBelow }.forEach { AddedParagraph(it, layout, width.padding(bottom = gap)) }
}

/** A new paragraph, shown where it will go in the document. */
@Composable
private fun AddedParagraph(edit: Edit, layout: PageLayout, modifier: Modifier) {
    DisposableEffect(edit.id) { onDispose { layout.added.remove(edit.id) } }
    Text(
        edit.body,
        modifier.onGloballyPositioned { layout.added[edit.id] = it },
        style = TextStyle(
            fontFamily = FontFamily.Serif,
            fontSize = 18.sp,
            lineHeight = 2.em,
            color = MaterialTheme.colorScheme.primary,
        ),
    )
}

private fun DrawScope.drawEdit(e: Edit, r: TextLayoutResult, font: Float, color: Color, measurer: TextMeasurer) {
    if (e.kind == EditKind.COMMENT) return
    val line = r.getLineForOffset(e.start)
    val stroke = 2.dp.toPx()
    if (e.kind != EditKind.INSERT) {
        for (l in line..r.getLineForOffset(maxOf(e.start, e.end - 1))) {
            val y = r.getLineBaseline(l) - 0.28f * font
            val from = r.xOf(l, maxOf(e.start, r.getLineStart(l)))
            val to = r.xOf(l, minOf(e.end, r.getLineEnd(l, visibleEnd = true)))
            drawLine(color, Offset(from, y), Offset(to, y), stroke, StrokeCap.Round)
        }
    }
    if (e.kind == EditKind.DELETE) return
    val x = r.xOf(line, e.start)
    val baseline = r.getLineBaseline(line)
    if (e.kind == EditKind.INSERT) {
        val tip = Offset(x, baseline + 0.12f * font)
        val leg = 0.28f * font
        drawLine(color, tip, tip + Offset(-leg, leg * 1.3f), stroke, StrokeCap.Round)
        drawLine(color, tip, tip + Offset(leg, leg * 1.3f), stroke, StrokeCap.Round)
    }
    val label = measurer.measure(
        e.text.replace("\n", "¶").trim(),
        TextStyle(color = color, fontSize = (font * 0.72f).toSp(), fontWeight = FontWeight.Medium),
        overflow = TextOverflow.Ellipsis,
        maxLines = 1,
        constraints = Constraints(maxWidth = (this.size.width * 0.6f).roundToInt().coerceAtLeast(1)),
    )
    val left = (if (e.kind == EditKind.INSERT) x - label.size.width / 2f else x)
        .coerceIn(0f, maxOf(0f, this.size.width - label.size.width))
    drawText(label, topLeft = Offset(left, baseline - 0.86f * font - label.size.height * 0.88f))
}

private fun Para.annotated(suggested: Color): AnnotatedString = buildAnnotatedString {
    append(text)
    for (s in spans) {
        val style = when (s.kind) {
            SpanKind.BOLD -> SpanStyle(fontWeight = FontWeight.Bold)
            SpanKind.ITALIC -> SpanStyle(fontStyle = FontStyle.Italic)
            // Suggestions already in the document, shown quietly so new marks stand out.
            SpanKind.SUGGESTED_INSERT -> SpanStyle(color = Color(0xFF2E7D32), textDecoration = TextDecoration.Underline)
            SpanKind.SUGGESTED_DELETE -> SpanStyle(color = suggested, textDecoration = TextDecoration.LineThrough)
        }
        addStyle(style, s.start, s.end)
    }
}
