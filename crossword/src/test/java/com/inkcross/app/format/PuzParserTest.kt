package com.inkcross.app.format

import com.inkcross.app.model.Direction
import java.io.ByteArrayOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PuzParserTest {

    @Test
    fun `reads a plain puzzle`() {
        val bytes = puz(
            width = 3,
            height = 3,
            solution = "CATAREBED",
            title = "Tiny",
            author = "A Constructor",
            copyright = "(c) 2026",
            // Reading order, across before down where an entry starts at the same square.
            clues = listOf("Feline", "Taxi, in London", "Sun ray, to a poet", "Third letter run", "Exist", "Where you sleep"),
        )

        val puzzle = PuzParser.parse(bytes, "tiny.puz")

        assertEquals("Tiny", puzzle.title)
        assertEquals("A Constructor", puzzle.author)
        assertEquals(3, puzzle.width)
        assertEquals(6, puzzle.clues.size)
        assertEquals("Feline", puzzle.clue(1, Direction.ACROSS)?.text)
        assertEquals("CAT", puzzle.clue(1, Direction.ACROSS)?.answer)
        assertEquals("Taxi, in London", puzzle.clue(1, Direction.DOWN)?.text)
        assertEquals("CAB", puzzle.clue(1, Direction.DOWN)?.answer)
        assertEquals("Where you sleep", puzzle.clue(5, Direction.ACROSS)?.text)
        assertEquals("BED", puzzle.clue(5, Direction.ACROSS)?.answer)
    }

    @Test
    fun `treats a dot as a black square and numbers around it`() {
        val bytes = puz(
            width = 3,
            height = 3,
            solution = "CATAREB.D",
            title = "Blocked",
            author = "",
            copyright = "",
            clues = listOf("Feline", "Taxi, in London", "Two letters", "Third column", "Exist"),
        )

        val puzzle = PuzParser.parse(bytes, "blocked.puz")

        assertTrue(puzzle.cellAt(2, 1)?.isBlock == true)
        assertEquals(5, puzzle.clues.size)
        assertEquals(2, puzzle.clue(2, Direction.DOWN)?.length)
        // The bottom row holds only single squares, so nothing starts there.
        assertEquals(null, puzzle.cellAt(2, 0)?.number)
    }

    @Test
    fun `reads circled squares and rebus squares from the extra sections`() {
        val bytes = puz(
            width = 3,
            height = 3,
            solution = "CATAREBED",
            title = "Extras",
            author = "",
            copyright = "",
            clues = listOf("1", "2", "3", "4", "5", "6"),
            circles = setOf(0, 4),
            rebus = mapOf(8 to "DEE"),
        )

        val puzzle = PuzParser.parse(bytes)

        assertTrue(puzzle.cellAt(0, 0)?.circled == true)
        assertTrue(puzzle.cellAt(1, 1)?.circled == true)
        assertFalse(puzzle.cellAt(0, 1)?.circled == true)
        assertEquals("DEE", puzzle.cellAt(2, 2)?.solution)
        assertEquals("BEDEE", puzzle.clue(5, Direction.ACROSS)?.answer)
    }

    @Test(expected = PuzzleFormatException::class)
    fun `refuses a locked puzzle`() {
        val bytes = puz(
            width = 3,
            height = 3,
            solution = "CATAREBED",
            title = "Locked",
            author = "",
            copyright = "",
            clues = listOf("1", "2", "3", "4", "5", "6"),
            scrambled = true,
        )
        PuzParser.parse(bytes)
    }

    @Test(expected = PuzzleFormatException::class)
    fun `refuses a file that is not a puzzle`() {
        PuzParser.parse("just some text".toByteArray())
    }

    /** Builds a .puz file in memory, the same way Across Lite lays one out. */
    private fun puz(
        width: Int,
        height: Int,
        solution: String,
        title: String,
        author: String,
        copyright: String,
        clues: List<String>,
        notes: String = "",
        circles: Set<Int> = emptySet(),
        rebus: Map<Int, String> = emptyMap(),
        scrambled: Boolean = false,
    ): ByteArray {
        val squares = width * height
        val output = ByteArrayOutputStream()

        output.write(ByteArray(2)) // File checksum, which this parser does not verify.
        output.write("ACROSS&DOWN".toByteArray(Charsets.ISO_8859_1))
        output.write(0)
        output.write(ByteArray(0x2C - 0x0E)) // Checksums, version and reserved bytes.
        output.write(width)
        output.write(height)
        output.write(clues.size and 0xFF)
        output.write((clues.size shr 8) and 0xFF)
        output.write(1); output.write(0) // Puzzle type.
        output.write(if (scrambled) 4 else 0); output.write(0)

        output.write(solution.toByteArray(Charsets.ISO_8859_1))
        val progress = solution.map { if (it == '.') '.' else '-' }.joinToString("")
        output.write(progress.toByteArray(Charsets.ISO_8859_1))

        for (text in listOf(title, author, copyright) + clues + listOf(notes)) {
            output.write(text.toByteArray(Charsets.ISO_8859_1))
            output.write(0)
        }

        if (circles.isNotEmpty()) {
            val flags = ByteArray(squares)
            circles.forEach { flags[it] = 0x80.toByte() }
            writeSection(output, "GEXT", flags)
        }
        if (rebus.isNotEmpty()) {
            val board = ByteArray(squares)
            val table = StringBuilder()
            rebus.entries.forEachIndexed { position, (index, value) ->
                board[index] = (position + 1).toByte()
                table.append(String.format("%2d:%s;", position, value))
            }
            writeSection(output, "GRBS", board)
            writeSection(output, "RTBL", table.toString().toByteArray(Charsets.ISO_8859_1))
        }
        return output.toByteArray()
    }

    private fun writeSection(output: ByteArrayOutputStream, name: String, data: ByteArray) {
        output.write(name.toByteArray(Charsets.ISO_8859_1))
        output.write(data.size and 0xFF)
        output.write((data.size shr 8) and 0xFF)
        output.write(ByteArray(2)) // Section checksum.
        output.write(data)
        output.write(0)
    }
}
