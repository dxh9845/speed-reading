package com.redpen.app.core

import kotlin.math.abs
import kotlin.math.hypot

data class Pt(val x: Float, val y: Float)

/**
 * One laid-out line of text on screen. [top] and [bottom] bound the letters themselves, not the
 * space between lines. [edges] holds the x position of every caret slot, so it has
 * `end - start + 1` entries.
 */
class TextLine(
    val para: Int,
    val start: Int,
    val top: Float,
    val bottom: Float,
    val edges: FloatArray,
) {
    val end get() = start + edges.size - 1
    val em get() = bottom - top
    fun centerOf(offset: Int) = (edges[offset - start] + edges[offset - start + 1]) / 2
}

sealed interface Mark {
    data class Delete(val para: Int, val start: Int, val end: Int) : Mark
    data class Insert(val para: Int, val at: Int) : Mark
    data class Select(val para: Int, val start: Int, val end: Int) : Mark
    data class Tap(val at: Pt) : Mark
    data class Unknown(val hint: String) : Mark
}

/** Where handwriting on the page goes. */
sealed interface Place {
    data class InLine(val para: Int, val at: Int) : Place
    data class Paragraph(val para: Int, val before: Boolean) : Place
}

/**
 * Reads a single pen stroke as a proofreading mark: a line or scribble through text deletes it, a
 * caret inserts, and a loop selects.
 */
object StrokeInterpreter {
    fun interpret(stroke: List<Pt>, lines: List<TextLine>, paraText: (Int) -> String): Mark {
        if (stroke.isEmpty() || lines.isEmpty()) return Mark.Unknown("There's no text there.")
        val minX = stroke.minOf { it.x }
        val maxX = stroke.maxOf { it.x }
        val minY = stroke.minOf { it.y }
        val maxY = stroke.maxOf { it.y }
        val w = maxX - minX
        val h = maxY - minY
        val meanY = stroke.map { it.y }.average().toFloat()
        val em = nearest(lines, meanY).em
        val length = stroke.zipWithNext { a, b -> dist(a, b) }.sum()

        if (length < 0.3f * em) return Mark.Tap(stroke.first())

        caret(stroke, em, w, h, length)?.let { (tip, pointsUp) ->
            // An upward caret sits under the line it edits; a downward one sits over it.
            val line = lines.filter {
                if (pointsUp) tip.y in it.top..(it.bottom + 0.9f * em)
                else tip.y in (it.top - 0.9f * em)..it.bottom
            }.minByOrNull { distanceTo(it, tip.y) } ?: return Mark.Unknown("Draw the caret closer to the line.")
            return Mark.Insert(line.para, caretOffset(line, tip.x, paraText(line.para)))
        }

        val closed = dist(stroke.first(), stroke.last()) < 0.25f * length
        if (closed && w > 0.6f * em && h > 0.6f * em && area(stroke) > 0.5f * w * h) {
            return select(stroke, lines, paraText)
        }

        val flat = w >= 0.4f * em && h <= maxOf(0.6f * em, 0.2f * w)
        val scribble = w >= 0.4f * em && h <= 1.5f * em && length > 2.2f * w
        if (flat || scribble) {
            val line = lines.firstOrNull { meanY >= it.top && meanY <= it.top + 0.8f * it.em }
                ?: return Mark.Unknown("To delete, draw the line through the middle of the words.")
            val hit = (line.start until line.end).filter { line.centerOf(it) in minX..maxX }
            if (hit.isEmpty()) return Mark.Unknown("There's no text there.")
            val text = paraText(line.para)
            val (s, e) = snap(text, hit.first(), hit.last() + 1)
            val range = Edits.expandDeletion(text, s, e)
            return Mark.Delete(line.para, range.first, range.last + 1)
        }
        return Mark.Unknown("Mark not recognised. Strike through, draw a caret, or circle.")
    }

    /** Works out where text handwritten on the page belongs: in the line it touches, or between paragraphs. */
    fun placeWriting(stroke: List<Pt>, lines: List<TextLine>, paraText: (Int) -> String): Place? {
        if (stroke.isEmpty() || lines.isEmpty()) return null
        val x = stroke.minOf { it.x }
        val y = (stroke.minOf { it.y } + stroke.maxOf { it.y }) / 2
        val line = nearest(lines, y)
        if (distanceTo(line, y) <= 0.6f * line.em) {
            return Place.InLine(line.para, caretOffset(line, x, paraText(line.para)))
        }
        val above = lines.filter { it.bottom < y }.maxByOrNull { it.bottom }
        return if (above != null) Place.Paragraph(above.para, before = false)
        else Place.Paragraph(line.para, before = true)
    }

    /** The tip of the caret and whether it points up, or null if the stroke is not a caret. */
    private fun caret(s: List<Pt>, em: Float, w: Float, h: Float, length: Float): Pair<Pt, Boolean>? {
        if (w > 2.5f * em || h > 2.5f * em || h < 0.3f * em || h < 0.35f * w || w < 0.15f * em) return null
        for (up in listOf(true, false)) {
            val tip = if (up) s.minBy { it.y } else s.maxBy { it.y }
            val a = s.first()
            val b = s.last()
            val legsLongEnough = abs(a.y - tip.y) > 0.5f * h && abs(b.y - tip.y) > 0.5f * h
            val between = tip.x > minOf(a.x, b.x) && tip.x < maxOf(a.x, b.x)
            val straight = length < 1.25f * (dist(a, tip) + dist(tip, b))
            if (legsLongEnough && between && straight) return tip to up
        }
        return null
    }

    private fun caretOffset(line: TextLine, x: Float, text: String): Int {
        val nearest = line.edges.indices.minBy { abs(line.edges[it] - x) } + line.start
        // Prefer the gap between words when the tip is almost on it.
        val boundary = listOf(nearest, nearest - 1, nearest + 1).firstOrNull {
            it in line.start..line.end && Edits.atWordBoundary(text, it) &&
                abs(line.edges[it - line.start] - x) < 0.35f * line.em
        }
        return wholeChar(text, boundary ?: nearest)
    }

    private fun select(loop: List<Pt>, lines: List<TextLine>, paraText: (Int) -> String): Mark {
        val byPara = lines.groupBy { it.para }.mapValues { (_, paraLines) ->
            paraLines.flatMap { line ->
                val midY = line.top + 0.55f * line.em
                (line.start until line.end).filter { inside(loop, line.centerOf(it), midY) }
            }
        }
        val (para, chars) = byPara.maxBy { it.value.size }
        val text = paraText(para)
        // A loop drawn round a word tends to catch the comma after it, so punctuation at the ends
        // only counts when there is nothing else inside.
        val solid = chars.filter { !text[it].isWhitespace() }.let { all ->
            val words = all.filter { text[it].isLetterOrDigit() || text[it].isSurrogate() }
            if (words.isEmpty()) all else all.filter { it in words.first()..words.last() }
        }
        if (solid.isEmpty()) return Mark.Unknown("Circle the words you want to change.")
        val (s, e) = snap(text, solid.first(), solid.last() + 1)
        return Mark.Select(para, s, e)
    }

    /** Grows a range over any word that is mostly covered, so marks need not be exact. */
    internal fun snap(text: String, start: Int, end: Int): Pair<Int, Int> {
        var s = start
        var e = end
        val left = wordAt(text, start)
        if (left != null && covered(left, start, end) > 0.6f) s = left.first
        val right = wordAt(text, end - 1)
        if (right != null && covered(right, start, end) > 0.6f) e = right.last + 1
        // Loose ends that only brushed a neighbouring space are not part of the mark.
        if (text.substring(s, e).isNotBlank()) {
            while (text[s].isWhitespace()) s++
            while (text[e - 1].isWhitespace()) e--
        }
        s = wholeChar(text, s)
        if (e < text.length && text[e].isLowSurrogate()) e++
        return s to e
    }

    private fun covered(word: IntRange, start: Int, end: Int): Float =
        (minOf(word.last + 1, end) - maxOf(word.first, start)).toFloat() / word.count()

    private fun wordAt(text: String, at: Int): IntRange? {
        fun inWord(i: Int): Boolean {
            val c = text.getOrNull(i) ?: return false
            if (c.isLetterOrDigit()) return true
            return c in "'’-" && text.getOrNull(i - 1)?.isLetterOrDigit() == true &&
                text.getOrNull(i + 1)?.isLetterOrDigit() == true
        }
        if (!inWord(at)) return null
        var s = at
        var e = at
        while (inWord(s - 1)) s--
        while (inWord(e + 1)) e++
        return s..e
    }

    private fun wholeChar(text: String, at: Int) =
        if (at in 1 until text.length && text[at].isLowSurrogate()) at - 1 else at

    private fun distanceTo(l: TextLine, y: Float) = when {
        y < l.top -> l.top - y
        y > l.bottom -> y - l.bottom
        else -> 0f
    }

    private fun nearest(lines: List<TextLine>, y: Float) = lines.minBy { distanceTo(it, y) }

    private fun dist(a: Pt, b: Pt) = hypot(a.x - b.x, a.y - b.y)

    private fun area(p: List<Pt>): Float =
        abs(p.indices.map { p[it] to p[(it + 1) % p.size] }.sumOf { (a, b) -> (a.x * b.y - b.x * a.y).toDouble() } / 2).toFloat()

    private fun inside(p: List<Pt>, x: Float, y: Float): Boolean {
        var odd = false
        for (i in p.indices) {
            val a = p[i]
            val b = p[(i + 1) % p.size]
            if ((a.y > y) != (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) odd = !odd
        }
        return odd
    }
}
