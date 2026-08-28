package com.inkcross.app.format

import com.inkcross.app.model.Direction
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.SolveState
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Checks the puzzles shipped with the app.
 *
 * A crossword is only valid if every clue's answer is exactly what the grid spells along
 * that entry, so the samples are held to that rather than merely parsed.
 */
class SamplePuzzlesTest {

    private fun sample(name: String): Puzzle {
        val file = File("src/main/assets/samples/$name")
        assertTrue("Missing sample asset: ${file.absolutePath}", file.exists())
        return PuzzleFormats.parse(file.readBytes(), name)
    }

    private fun assertConsistent(puzzle: Puzzle) {
        assertTrue("The puzzle has no clues", puzzle.clues.isNotEmpty())
        for (clue in puzzle.clues) {
            val spelled = puzzle.cellIndices(clue)
                .joinToString("") { puzzle.cells[it].solution.orEmpty() }
            assertEquals("${clue.label} does not match the grid", spelled, clue.answer)
            assertTrue("${clue.label} has no clue text", clue.text.isNotBlank())
        }
        // Every entry in the grid should have a clue written for it.
        val expected = puzzle.playableIndices.sumOf { index ->
            Direction.entries.count { direction ->
                val clue = puzzle.clueAt(index, direction)
                clue != null && puzzle.index(clue.row, clue.col) == index
            }
        }
        assertEquals("Clue count does not match the grid", expected, puzzle.clues.size)
    }

    @Test
    fun `the word square sample is a valid puzzle`() {
        val puzzle = sample("word-square.xd")

        assertEquals("Pen Practice", puzzle.title)
        assertEquals(5, puzzle.width)
        assertEquals(5, puzzle.height)
        assertEquals(10, puzzle.clues.size)
        assertConsistent(puzzle)
    }

    @Test
    fun `the sample with black squares is a valid puzzle`() {
        val puzzle = sample("bright-idea.xd")

        assertEquals("Bright Idea", puzzle.title)
        assertEquals(10, puzzle.clues.size)
        assertEquals(4, puzzle.cells.count { it.isBlock })
        assertEquals(5, puzzle.cells.count { it.circled })
        assertConsistent(puzzle)

        // The circled squares spell the answer to the clue that points at them.
        val circled = puzzle.cells.filter { it.circled }.joinToString("") { it.solution.orEmpty() }
        assertEquals("IDEAL", circled)
    }

    @Test
    fun `a sample survives being saved and read back`() {
        val puzzle = sample("bright-idea.xd")
        val state = SolveState.empty(puzzle.size).withEntry(1, "H").withEntry(2, "I")

        val saved = PuzzleJson.decode(
            PuzzleJson.encode("abc123", puzzle, state, importedAt = 10L, updatedAt = 20L)
        )

        assertEquals("abc123", saved.id)
        assertEquals(20L, saved.updatedAt)
        assertEquals(puzzle.title, saved.puzzle.title)
        assertEquals(puzzle.width, saved.puzzle.width)
        assertEquals(puzzle.clues.size, saved.puzzle.clues.size)
        assertEquals("H", saved.state.entryAt(1))
        assertTrue(saved.puzzle.cells[7].circled)
        assertEquals(puzzle.contentKey(), saved.puzzle.contentKey())
    }
}
