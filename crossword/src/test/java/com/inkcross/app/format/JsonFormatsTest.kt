package com.inkcross.app.format

import com.inkcross.app.model.Direction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class JsonFormatsTest {

    private val ipuz = """
        {
          "version": "http://ipuz.org/v2",
          "kind": ["http://ipuz.org/crossword#1"],
          "title": "Small iPuz",
          "author": "A Setter",
          "dimensions": { "width": 3, "height": 3 },
          "puzzle": [
            [1, 2, 3],
            [4, 0, 0],
            [{"cell": 5, "style": {"shapebg": "circle"}}, 0, "#"]
          ],
          "solution": [
            ["C", "A", "T"],
            ["A", "R", "E"],
            ["B", "E", "#"]
          ],
          "clues": {
            "Across": [[1, "Feline"], [4, "Exist"], [5, "Cab, once"]],
            "Down": [
              {"number": 1, "clue": "Taxi"},
              {"number": 2, "clue": "Exist, again"},
              {"number": 3, "clue": "Two letters"}
            ]
          }
        }
    """.trimIndent()

    private val gridJson = """
        {
          "title": "Corpus style",
          "author": "A Constructor",
          "editor": "An Editor",
          "date": "1/1/2020",
          "size": { "rows": 3, "cols": 3 },
          "grid": ["C", "A", "T", "A", "R", "E", "B", "E", "."],
          "gridnums": [1, 2, 3, 4, 0, 0, 5, 0, 0],
          "circles": [1, 0, 0, 0, 0, 0, 0, 0, 0],
          "clues": {
            "across": ["1. Feline", "4. Exist", "5. Bee's home, sort of"],
            "down": ["1. Taxi", "2. Sounds like R", "3. Two letters"]
          },
          "answers": {
            "across": ["CAT", "ARE", "BE"],
            "down": ["CAB", "ARE", "TE"]
          }
        }
    """.trimIndent()

    @Test
    fun `reads an ipuz crossword`() {
        val puzzle = PuzzleFormats.parse(ipuz.toByteArray(), "small.ipuz")

        assertEquals("Small iPuz", puzzle.title)
        assertEquals(3, puzzle.width)
        assertEquals("CAT", puzzle.clue(1, Direction.ACROSS)?.answer)
        assertEquals("Taxi", puzzle.clue(1, Direction.DOWN)?.text)
        assertEquals("CAB", puzzle.clue(1, Direction.DOWN)?.answer)
        assertTrue(puzzle.cellAt(2, 2)?.isBlock == true)
        assertTrue(puzzle.cellAt(2, 0)?.circled == true)
        assertEquals(2, puzzle.clue(3, Direction.DOWN)?.length)
    }

    @Test
    fun `reads the corpus json shape`() {
        val puzzle = PuzzleFormats.parse(gridJson.toByteArray(), "2020-01-01.json")

        assertEquals("Corpus style", puzzle.title)
        assertEquals("A Constructor · An Editor", puzzle.author)
        assertEquals(3, puzzle.height)
        assertEquals("Feline", puzzle.clue(1, Direction.ACROSS)?.text)
        assertEquals("CAB", puzzle.clue(1, Direction.DOWN)?.answer)
        assertEquals("Bee's home, sort of", puzzle.clue(5, Direction.ACROSS)?.text)
        assertTrue(puzzle.cellAt(0, 0)?.circled == true)
        assertTrue(puzzle.cellAt(2, 2)?.isBlock == true)
    }

    @Test
    fun `unescapes html entities in clue text`() {
        val text = gridJson.replace("1. Feline", "1. Tom &amp; Jerry&#39;s star")
        val puzzle = PuzzleFormats.parse(text.toByteArray(), "entities.json")

        assertEquals("Tom & Jerry's star", puzzle.clue(1, Direction.ACROSS)?.text)
    }

    @Test(expected = PuzzleFormatException::class)
    fun `rejects json that is not a crossword`() {
        PuzzleFormats.parse("""{"hello":"world"}""".toByteArray(), "other.json")
    }

    @Test
    fun `picks the format from the file content`() {
        val xd = """
            Title: Sniffed

            AB
            CD

            A1. Top ~ AB
            A3. Bottom ~ CD
            D1. Left ~ AC
            D2. Right ~ BD
        """.trimIndent().replace("\n\n", "\n\n\n")

        assertEquals("Sniffed", PuzzleFormats.parse(xd.toByteArray(), "puzzle.txt").title)
        assertEquals("Small iPuz", PuzzleFormats.parse(ipuz.toByteArray(), "x").title)
    }
}
