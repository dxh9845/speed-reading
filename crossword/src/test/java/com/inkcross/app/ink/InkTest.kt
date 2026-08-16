package com.inkcross.app.ink

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StrokeSegmenterTest {

    /** A 4x4 grid of 100pt squares whose bottom-right square is black. */
    private val locator = StrokeSegmenter.CellLocator { x, y ->
        val col = (x / 100f).toInt()
        val row = (y / 100f).toInt()
        when {
            x < 0f || y < 0f || col !in 0..3 || row !in 0..3 -> null
            row == 3 && col == 3 -> null
            else -> row * 4 + col
        }
    }

    private fun stroke(vararg points: Pair<Float, Float>): InkStroke =
        InkStroke(points.mapIndexed { index, (x, y) -> InkPoint(x, y, index * 10L) })

    @Test
    fun `each stroke lands in the square it was written in`() {
        val groups = StrokeSegmenter.groupByCell(
            listOf(
                stroke(20f to 20f, 60f to 80f),
                stroke(120f to 30f, 180f to 90f),
            ),
            locator,
        )

        assertEquals(listOf(0, 1), groups.keys.toList())
        assertEquals(1, groups[0]?.size)
        assertEquals(1, groups[1]?.size)
    }

    @Test
    fun `strokes of the same letter stay together`() {
        val groups = StrokeSegmenter.groupByCell(
            listOf(
                stroke(120f to 20f, 120f to 80f),
                stroke(105f to 20f, 175f to 20f),
                stroke(105f to 80f, 175f to 80f),
            ),
            locator,
        )

        assertEquals(setOf(1), groups.keys)
        assertEquals(3, groups.getValue(1).size)
    }

    @Test
    fun `a tall letter belongs to the square its middle sits in`() {
        // A stroke that overhangs into the square above still reads as the lower square's.
        val groups = StrokeSegmenter.groupByCell(
            listOf(stroke(150f to 190f, 150f to 260f)),
            locator,
        )

        assertEquals(setOf(9), groups.keys)
    }

    @Test
    fun `ink over a black square falls back to where most of it was written`() {
        val groups = StrokeSegmenter.groupByCell(
            listOf(stroke(390f to 390f, 340f to 340f, 290f to 290f, 250f to 250f)),
            locator,
        )

        assertEquals(setOf(10), groups.keys)
    }

    @Test
    fun `ink written off the grid is dropped rather than guessed at`() {
        val groups = StrokeSegmenter.groupByCell(
            listOf(stroke(900f to 900f, 950f to 950f)),
            locator,
        )

        assertTrue(groups.isEmpty())
    }

    @Test
    fun `squares come back in grid order`() {
        val groups = StrokeSegmenter.groupByCell(
            listOf(
                stroke(250f to 150f),
                stroke(50f to 50f),
                stroke(150f to 150f),
            ),
            locator,
        )

        assertEquals(listOf(0, 5, 6), groups.keys.toList())
    }
}

class LetterCandidatesTest {

    @Test
    fun `a single letter candidate wins`() {
        assertEquals('A', LetterCandidates.bestLetter(listOf("a", "o", "0")))
    }

    @Test
    fun `letters are preferred over punctuation and digits`() {
        assertEquals('L', LetterCandidates.bestLetter(listOf(".", "|", "l", "1")))
    }

    @Test
    fun `a digit is read as the letter it was drawn as`() {
        assertEquals('O', LetterCandidates.bestLetter(listOf("0")))
        assertEquals('S', LetterCandidates.bestLetter(listOf("5")))
    }

    @Test
    fun `the first letter of a longer reading is used`() {
        assertEquals('T', LetterCandidates.bestLetter(listOf("Th", "TL")))
    }

    @Test
    fun `nothing legible gives nothing`() {
        assertNull(LetterCandidates.bestLetter(listOf("~", "-", "")))
        assertNull(LetterCandidates.bestLetter(emptyList()))
    }
}
