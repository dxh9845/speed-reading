package com.inkcross.app.model

import com.inkcross.app.format.XdParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The test grid, with one black square in the bottom right:
 *
 *     C A T
 *     A R E
 *     B E #
 */
class SolvingTest {

    private val puzzle = XdParser.parse(
        """
        Title: Grid

        CAT
        ARE
        BE#

        A1. Feline ~ CAT
        A4. Exist ~ ARE
        A5. To be ~ BE
        D1. Taxi ~ CAB
        D2. Plural of is ~ ARE
        D3. Two letters ~ TE
        """.trimIndent().replace("\n\n", "\n\n\n")
    )

    private fun stateWith(vararg entries: Pair<Int, String>): SolveState {
        var state = SolveState.empty(puzzle.size)
        entries.forEach { (index, value) -> state = state.withEntry(index, value) }
        return state
    }

    @Test
    fun `numbers and lengths follow the black square`() {
        assertEquals(6, puzzle.clues.size)
        assertEquals(2, puzzle.clue(5, Direction.ACROSS)?.length)
        assertEquals(2, puzzle.clue(3, Direction.DOWN)?.length)
        assertEquals(3, puzzle.clue(1, Direction.DOWN)?.length)
        assertTrue(puzzle.cellAt(2, 2)?.isBlock == true)
    }

    @Test
    fun `tapping the selected square turns the cursor`() {
        val start = Cursor(0, Direction.ACROSS)
        val turned = Navigation.onTap(puzzle, start, 0)
        assertEquals(Direction.DOWN, turned.direction)

        // A black square is not selectable.
        assertEquals(turned, Navigation.onTap(puzzle, turned, puzzle.index(2, 2)))
    }

    @Test
    fun `tapping a square keeps the direction when an entry runs that way`() {
        val cursor = Navigation.onTap(puzzle, Cursor(0, Direction.ACROSS), puzzle.index(1, 1))
        assertEquals(Direction.ACROSS, cursor.direction)
        assertEquals(puzzle.index(1, 1), cursor.index)
    }

    @Test
    fun `writing walks to the next empty square and stops at the end of the entry`() {
        val state = stateWith(0 to "C")
        val next = Navigation.afterEntry(puzzle, Cursor(0, Direction.ACROSS), state)
        assertEquals(1, next.index)

        // With everything but the last square filled, the cursor skips ahead to it.
        val nearlyDone = stateWith(0 to "C", 1 to "A")
        assertEquals(2, Navigation.afterEntry(puzzle, Cursor(0, Direction.ACROSS), nearlyDone).index)

        // At the end of a full entry the cursor stays where it is.
        val full = stateWith(0 to "C", 1 to "A", 2 to "T")
        assertEquals(2, Navigation.afterEntry(puzzle, Cursor(2, Direction.ACROSS), full).index)
    }

    @Test
    fun `arrow movement skips black squares and picks a usable direction`() {
        val fromTopRight = Cursor(puzzle.index(0, 2), Direction.DOWN)
        val down = Navigation.move(puzzle, fromTopRight, rowDelta = 1, colDelta = 0)
        assertEquals(puzzle.index(1, 2), down.index)

        // Moving down again would land on the black square, so the cursor stays put.
        val blocked = Navigation.move(puzzle, down, rowDelta = 1, colDelta = 0)
        assertEquals(down.index, blocked.index)
    }

    @Test
    fun `checking marks only the squares that are filled in wrong`() {
        val state = stateWith(0 to "C", 1 to "X", 2 to "")
        val checked = Solving.check(puzzle, state, puzzle.playableIndices)

        assertEquals(setOf(1), checked.wrong)
        assertFalse(Solving.isSolved(puzzle, checked))

        // Writing over a marked square clears the mark.
        assertTrue(checked.withEntry(1, "A").wrong.isEmpty())
    }

    @Test
    fun `revealing an entry fills it in and records what was given away`() {
        val state = stateWith(0 to "X")
        val clue = puzzle.clue(1, Direction.DOWN)!!
        val revealed = Solving.reveal(puzzle, state, puzzle.cellIndices(clue))

        assertEquals("C", revealed.entryAt(0))
        assertEquals("A", revealed.entryAt(3))
        assertEquals("B", revealed.entryAt(6))
        assertTrue(0 in revealed.revealed)
    }

    @Test
    fun `a puzzle is solved when every square matches`() {
        var state = SolveState.empty(puzzle.size)
        val answers = listOf("C", "A", "T", "A", "R", "E", "B", "E")
        answers.forEachIndexed { index, letter -> state = state.withEntry(index, letter) }

        assertTrue(Solving.isSolved(puzzle, state))
        assertTrue(Solving.isSolved(puzzle, state.withEntry(0, "c")))
        assertFalse(Solving.isSolved(puzzle, state.withEntry(0, "")))
    }

    @Test
    fun `clearing removes entries marks and reveals together`() {
        val state = stateWith(0 to "C", 1 to "X").copy(wrong = setOf(1), revealed = setOf(0))
        val cleared = Solving.clear(state, listOf(0, 1))

        assertEquals("", cleared.entryAt(0))
        assertTrue(cleared.wrong.isEmpty())
        assertTrue(cleared.revealed.isEmpty())
    }
}
