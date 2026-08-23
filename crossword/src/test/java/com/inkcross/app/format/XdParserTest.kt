package com.inkcross.app.format

import com.inkcross.app.model.Direction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class XdParserTest {

    private val wordSquare = """
        Title: Pen Practice
        Author: InkCross
        Date: 2026-01-01


        HEART
        EMBER
        ABUSE
        RESIN
        TREND


        A1. Ticker ~ HEART
        A6. Dying coal ~ EMBER
        A7. Misuse ~ ABUSE
        A8. Pine goo ~ RESIN
        A9. Current direction ~ TREND

        D1. Valentine shape ~ HEART
        D2. Fire remnant ~ EMBER
        D3. Mistreat ~ ABUSE
        D4. Amber, once ~ RESIN
        D5. What is in fashion ~ TREND
    """.trimIndent()

    @Test
    fun `reads metadata grid and clues`() {
        val puzzle = XdParser.parse(wordSquare)

        assertEquals("Pen Practice", puzzle.title)
        assertEquals("InkCross", puzzle.author)
        assertEquals(5, puzzle.width)
        assertEquals(5, puzzle.height)
        assertEquals(25, puzzle.playableIndices.size)
        assertEquals(10, puzzle.clues.size)
        assertTrue(puzzle.hasSolution)
    }

    @Test
    fun `numbers entries the standard way`() {
        val puzzle = XdParser.parse(wordSquare)

        // A grid with no black squares numbers the top row and then the left column.
        assertEquals(listOf(1, 2, 3, 4, 5), (0 until 5).map { puzzle.cellAt(0, it)?.number })
        assertEquals(listOf(1, 6, 7, 8, 9), (0 until 5).map { puzzle.cellAt(it, 0)?.number })
        assertNull(puzzle.cellAt(1, 1)?.number)

        val across = puzzle.clue(6, Direction.ACROSS)
        assertEquals("Dying coal", across?.text)
        assertEquals("EMBER", across?.answer)
        assertEquals(5, across?.length)
        assertEquals(1, across?.row)
    }

    @Test
    fun `handles blocks rebus squares circles and markup`() {
        val text = """
            Title: Extras
            Rebus: 1=ANT
            Special: circle


            1BC#d
            EFGHI
            #JKL#


            A1. Rebus start ~ ANTBC
            A5. Second row ~ EFGHI
            A6. Third row ~ JKL

            D1. Down one ~ ANTE
            D2. {*Bold*} down ~ BFJ
            D3. Down three ~ CGK
            D4. Down four ~ DI
        """.trimIndent()

        val puzzle = XdParser.parse(text)

        assertEquals("ANT", puzzle.cellAt(0, 0)?.solution)
        assertTrue(puzzle.cellAt(0, 0)?.isRebus == true)
        assertTrue(puzzle.cellAt(0, 3)?.isBlock == true)
        assertEquals("D", puzzle.cellAt(0, 4)?.solution)
        assertTrue(puzzle.cellAt(0, 4)?.circled == true)
        assertEquals("Bold down", puzzle.clue(2, Direction.DOWN)?.text)
    }

    @Test
    fun `reads the explicit section header form`() {
        val text = """
            ## Metadata
            Title: Headers

            ## Grid
            AB
            CD

            ## Clues
            A1. Top ~ AB
            A3. Bottom ~ CD
            D1. Left ~ AC
            D2. Right ~ BD
        """.trimIndent()

        val puzzle = XdParser.parse(text)

        assertEquals("Headers", puzzle.title)
        assertEquals(2, puzzle.width)
        assertEquals(4, puzzle.clues.size)
        assertEquals("Left", puzzle.clue(1, Direction.DOWN)?.text)
    }

    @Test(expected = PuzzleFormatException::class)
    fun `rejects a file with no grid`() {
        XdParser.parse("Title: Nothing here")
    }

    @Test
    fun `strips markup and expands the line break escape`() {
        // All four markup forms in the spec, since the pattern that strips them is shared.
        assertEquals("italic", XdParser.cleanClueText("{/italic/}"))
        assertEquals("bold", XdParser.cleanClueText("{*bold*}"))
        assertEquals("under", XdParser.cleanClueText("{_under_}"))
        assertEquals("struck", XdParser.cleanClueText("{-struck-}"))
        assertEquals("italic bold", XdParser.cleanClueText("{/italic/} {*bold*}"))
        assertEquals("first\nsecond", XdParser.cleanClueText("first\\second"))
    }
}
