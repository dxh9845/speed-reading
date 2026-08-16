package com.inkcross.app.format

import com.inkcross.app.model.Cell
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Numbering
import com.inkcross.app.model.Puzzle
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reader for iPuz, the open JSON puzzle standard (ipuz.org).
 *
 * A file carries the grid twice: `puzzle` holds what the solver sees (numbers, blocks and
 * square styling) and `solution` holds the answers. Squares appear in several shapes —
 * a bare number, a string, or an object with a `cell` and a `style` — so each one is
 * normalised before use.
 */
object IpuzParser {

    fun looksLikeIpuz(root: JSONObject): Boolean =
        root.has("kind") || (root.has("dimensions") && root.has("puzzle"))

    fun parse(root: JSONObject, source: String = ""): Puzzle {
        val kinds = root.optJSONArray("kind")?.let { array ->
            (0 until array.length()).map { array.optString(it) }
        }.orEmpty()
        if (kinds.isNotEmpty() && kinds.none { it.contains("crossword", ignoreCase = true) }) {
            throw PuzzleFormatException(
                "This iPuz file is a ${kinds.first().substringAfterLast('/')}, not a crossword"
            )
        }

        val dimensions = root.optJSONObject("dimensions")
            ?: throw PuzzleFormatException("The iPuz file has no dimensions")
        val width = dimensions.optInt("width")
        val height = dimensions.optInt("height")
        if (width <= 0 || height <= 0) throw PuzzleFormatException("The iPuz file has an empty grid")

        val blockMarker = root.optString("block", "#").ifEmpty { "#" }
        val emptyMarker = root.optString("empty", "0").ifEmpty { "0" }

        val puzzleRows = root.optJSONArray("puzzle")
            ?: throw PuzzleFormatException("The iPuz file has no grid")
        val solutionRows = root.optJSONArray("solution")

        val cells = ArrayList<Cell>(width * height)
        for (row in 0 until height) {
            val puzzleRow = puzzleRows.optJSONArray(row)
            val solutionRow = solutionRows?.optJSONArray(row)
            for (col in 0 until width) {
                cells.add(
                    readCell(
                        row = row,
                        col = col,
                        square = puzzleRow?.opt(col),
                        answer = solutionRow?.opt(col),
                        blockMarker = blockMarker,
                        emptyMarker = emptyMarker,
                    )
                )
            }
        }

        val playable = { row: Int, col: Int -> cells[row * width + col].isPlayable }
        // Fall back to computed numbering when the file leaves squares unnumbered.
        val computed = Numbering.numbers(width, height, playable)
        val numbered = cells.mapIndexed { index, cell ->
            if (cell.number != null) cell else cell.copy(number = computed[index])
        }

        val clueGroups = root.optJSONObject("clues")
            ?: throw PuzzleFormatException("The iPuz file has no clues")
        val clues = readClues(clueGroups, numbered, width, height)
        if (clues.isEmpty()) throw PuzzleFormatException("The iPuz file has no across or down clues")

        return Puzzle(
            title = JsonText.clean(root.optString("title")).ifBlank { "Untitled crossword" },
            author = JsonText.clean(root.optString("author")),
            copyright = JsonText.clean(root.optString("copyright")),
            notes = JsonText.clean(root.optString("notes")),
            date = root.optString("date"),
            source = source,
            width = width,
            height = height,
            cells = numbered,
            clues = clues,
        )
    }

    private fun readCell(
        row: Int,
        col: Int,
        square: Any?,
        answer: Any?,
        blockMarker: String,
        emptyMarker: String,
    ): Cell {
        val style = (square as? JSONObject)?.optJSONObject("style")
        val marker = when {
            // An object without a `cell` is a styled but otherwise ordinary square.
            square is JSONObject -> if (square.has("cell")) square.opt("cell") else emptyMarker
            else -> square
        }
        val markerText = JsonText.asString(marker)

        val isBlock = markerText == blockMarker
        val isVoid = marker == null || marker == JSONObject.NULL
        if (isBlock || isVoid) {
            return Cell(row, col, solution = null, isVoid = isVoid && !isBlock)
        }

        val answerText = when (answer) {
            is JSONObject -> JsonText.asString(answer.opt("value"))
            else -> JsonText.asString(answer)
        }
        val solution = when {
            answerText == null || answerText == blockMarker -> ""
            answerText == emptyMarker -> ""
            else -> answerText.uppercase()
        }

        val number = markerText?.takeIf { it != emptyMarker }?.toIntOrNull()
        val shape = style?.optString("shapebg").orEmpty()
        return Cell(
            row = row,
            col = col,
            solution = solution,
            number = number,
            circled = shape.equals("circle", ignoreCase = true),
            shaded = style?.has("background") == true || style?.has("color") == true,
        )
    }

    private fun readClues(
        groups: JSONObject,
        cells: List<Cell>,
        width: Int,
        height: Int,
    ): List<Clue> {
        val result = mutableListOf<Clue>()
        for (key in groups.keys()) {
            val direction = when {
                key.contains("across", ignoreCase = true) -> Direction.ACROSS
                key.contains("down", ignoreCase = true) -> Direction.DOWN
                else -> continue
            }
            val list = groups.optJSONArray(key) ?: continue
            for (position in 0 until list.length()) {
                val clue = readClue(list.opt(position), direction, cells, width, height) ?: continue
                result.add(clue)
            }
        }
        return result
    }

    private fun readClue(
        entry: Any?,
        direction: Direction,
        cells: List<Cell>,
        width: Int,
        height: Int,
    ): Clue? {
        val number: Int
        val text: String
        when (entry) {
            is JSONArray -> {
                number = JsonText.asString(entry.opt(0))?.toIntOrNull() ?: return null
                text = JsonText.asString(entry.opt(1)).orEmpty()
            }
            is JSONObject -> {
                number = JsonText.asString(entry.opt("number"))?.toIntOrNull() ?: return null
                text = JsonText.asString(entry.opt("clue")).orEmpty()
            }
            else -> return null
        }

        val start = cells.firstOrNull { it.number == number && it.isPlayable } ?: return null
        var length = 0
        while (true) {
            val row = start.row + if (direction == Direction.DOWN) length else 0
            val col = start.col + if (direction == Direction.ACROSS) length else 0
            if (row >= height || col >= width) break
            if (!cells[row * width + col].isPlayable) break
            length++
        }
        if (length < 1) return null

        val answer = (0 until length).joinToString("") { step ->
            val row = start.row + if (direction == Direction.DOWN) step else 0
            val col = start.col + if (direction == Direction.ACROSS) step else 0
            cells[row * width + col].solution.orEmpty()
        }

        return Clue(
            number = number,
            direction = direction,
            text = JsonText.clean(text),
            answer = answer,
            row = start.row,
            col = start.col,
            length = length,
        )
    }
}
