package com.redpen.app.core

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Text is laid out with 10px letters that are 20px tall, on lines 40px apart. */
class StrokeInterpreterTest {
    private val first = "The quick brown fox jumps."
    private val second = "Over the lazy dog"
    private val texts = listOf(first, second)
    private val lines = texts.mapIndexed { i, t ->
        TextLine(i, 0, i * 40f, i * 40f + 20f, FloatArray(t.length + 1) { it * 10f })
    }

    private fun read(vararg pts: Pair<Number, Number>) = interpret(pts.map { Pt(it.first.toFloat(), it.second.toFloat()) })

    private fun interpret(corners: List<Pt>): Mark {
        val dense = corners.zipWithNext().flatMap { (a, b) ->
            (0..9).map { Pt(a.x + (b.x - a.x) * it / 10, a.y + (b.y - a.y) * it / 10) }
        } + corners.last()
        return StrokeInterpreter.interpret(dense, lines) { texts[it] }
    }

    private fun loop(cx: Float, cy: Float, rx: Float, ry: Float, from: Double = 0.3) = interpret(
        (0..40).map { val a = from + it * 2 * PI / 40; Pt(cx + rx * cos(a).toFloat(), cy + ry * sin(a).toFloat()) }
    )

    @Test fun `line through a word deletes it and one space`() {
        assertEquals(Mark.Delete(0, 4, 10), read(42 to 11, 88 to 9))
    }

    @Test fun `sloppy line still takes the whole word`() {
        assertEquals(Mark.Delete(0, 4, 10), read(48 to 14, 92 to 7))
    }

    @Test fun `short line deletes single letters`() {
        assertEquals(Mark.Delete(0, 24, 25), read(240 to 10, 250 to 10))
    }

    @Test fun `scribble deletes`() {
        assertEquals(Mark.Delete(0, 10, 16), read(100 to 2, 150 to 18, 100 to 6, 150 to 14, 102 to 10))
    }

    @Test fun `underline is not a deletion`() {
        assertTrue(read(40 to 21, 90 to 21) is Mark.Unknown)
    }

    @Test fun `caret under a gap inserts there`() {
        assertEquals(Mark.Insert(0, 9), read(82 to 34, 91 to 18, 100 to 34))
    }

    @Test fun `caret inside a word inserts there`() {
        assertEquals(Mark.Insert(0, 7), read(62 to 34, 70 to 18, 78 to 34))
    }

    @Test fun `downward caret belongs to the line below it`() {
        assertEquals(Mark.Insert(1, 4), read(32 to 26, 40 to 41, 48 to 26))
    }

    @Test fun `loop selects words whichever point it starts from`() {
        for (from in listOf(0.0, PI / 2, PI, 3 * PI / 2)) {
            assertEquals(Mark.Select(0, 10, 15), loop(125f, 10f, 32f, 18f, from))
        }
    }

    @Test fun `loop round two words`() {
        assertEquals(Mark.Select(1, 5, 13), loop(90f, 50f, 48f, 17f))
    }

    @Test fun `loop leaves out trailing punctuation unless that is all it holds`() {
        assertEquals(Mark.Select(0, 20, 25), loop(232f, 10f, 40f, 18f))
        assertEquals(Mark.Select(0, 25, 26), loop(256f, 10f, 8f, 14f))
    }

    @Test fun `dot is a tap`() {
        assertEquals(Mark.Tap(Pt(50f, 10f)), read(50 to 10, 51 to 10))
    }

    @Test fun `never splits an emoji`() {
        val text = "a😀b"
        val line = TextLine(0, 0, 0f, 20f, floatArrayOf(0f, 10f, 20f, 30f, 40f))
        val mark = StrokeInterpreter.interpret(listOf(Pt(9f, 10f), Pt(19f, 10f)), listOf(line)) { text }
        assertEquals(Mark.Delete(0, 1, 3), mark)
    }

    private fun place(x: Float, y: Float) =
        StrokeInterpreter.placeWriting(listOf(Pt(x, y - 8), Pt(x + 60, y + 8)), spread) { texts[it] }

    /** The same two paragraphs with room between them. */
    private val spread = texts.mapIndexed { i, t ->
        TextLine(i, 0, 100f + i * 120f, 120f + i * 120f, FloatArray(t.length + 1) { it * 10f })
    }

    @Test fun `writing on a line goes into it and writing in a gap is a paragraph`() {
        assertEquals(Place.InLine(0, 9), place(91f, 95f))
        assertEquals(Place.InLine(0, 26), place(300f, 110f))
        assertEquals(Place.Paragraph(0, before = false), place(20f, 170f))
        assertEquals(Place.Paragraph(1, before = false), place(20f, 400f))
        assertEquals(Place.Paragraph(0, before = true), place(20f, 40f))
    }
}
