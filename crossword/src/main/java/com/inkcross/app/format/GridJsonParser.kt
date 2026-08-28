package com.inkcross.app.format

import com.inkcross.app.model.Cell
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Numbering
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.Slot
import org.json.JSONObject

/**
 * Reader for the flat JSON shape used by the crossword corpora published on GitHub: a
 * `size`, a row-major `grid` of letters with `.` for black squares, the numbers in
 * `gridnums`, and clues listed per direction as `"1. Clue text"`.
 *
 * `answers` runs parallel to `clues`, so the two are read together by position.
 */
object GridJsonParser {

    private val NUMBERED = Regex("""^(\d+)\s*[.)]\s*(.*)$""", RegexOption.DOT_MATCHES_ALL)

    fun looksLikeGridJson(root: JSONObject): Boolean =
        root.has("grid") && (root.has("clues") || root.has("answers"))

    fun parse(root: JSONObject, source: String = ""): Puzzle {
        val gridArray = root.optJSONArray("grid")
            ?: throw PuzzleFormatException("The JSON file has no grid")
        val entries = (0 until gridArray.length())
            .map { JsonText.asString(gridArray.opt(it)).orEmpty() }

        val size = root.optJSONObject("size")
        val width = size?.optInt("cols")?.takeIf { it > 0 }
            ?: entries.firstOrNull()?.length?.takeIf { it > 0 }
            ?: throw PuzzleFormatException("The JSON file does not say how wide the grid is")
        val height = size?.optInt("rows")?.takeIf { it > 0 } ?: entries.size

        // Squares are listed either one per entry or one row-string per entry.
        val squares =
            if (entries.size == width * height) entries
            else entries.flatMap { row -> row.map { it.toString() } }
        if (squares.size < width * height) {
            throw PuzzleFormatException(
                "The JSON grid has ${squares.size} squares, too few for ${width}x$height"
            )
        }

        val numbers = root.optJSONArray("gridnums")
        val circles = root.optJSONArray("circles")
        val cells = (0 until width * height).map { index ->
            val value = squares[index].trim()
            val isBlock = value == "." || value == "#" || value.isEmpty()
            Cell(
                row = index / width,
                col = index % width,
                solution = if (isBlock) null else value.uppercase(),
                number = numbers?.optInt(index, 0)?.takeIf { it > 0 },
                circled = (circles?.optInt(index, 0) ?: 0) > 0,
            )
        }

        val playable = { row: Int, col: Int -> cells[row * width + col].isPlayable }
        val slots = Numbering.slots(width, height, playable)
        val computed = arrayOfNulls<Int>(width * height)
        for (slot in slots) computed[slot.row * width + slot.col] = slot.number
        val numbered = cells.mapIndexed { index, cell ->
            if (cell.number != null) cell else cell.copy(number = computed[index])
        }

        val clues = Direction.entries.flatMap { direction ->
            cluesFor(root, direction, slots.filter { it.direction == direction }, numbered, width)
        }
        if (clues.isEmpty()) throw PuzzleFormatException("The JSON file has no clues for its grid")

        return Puzzle(
            title = JsonText.clean(root.optString("title")).ifBlank {
                listOf(root.optString("dow"), root.optString("date"))
                    .filter { it.isNotBlank() }
                    .joinToString(", ")
                    .ifBlank { "Untitled crossword" }
            },
            author = listOf(root.optString("author"), root.optString("editor"))
                .filter { it.isNotBlank() }
                .joinToString(" · "),
            copyright = JsonText.clean(root.optString("copyright")),
            notes = JsonText.clean(root.optString("notepad").ifBlank { root.optString("notes") }),
            date = root.optString("date"),
            source = source,
            width = width,
            height = height,
            cells = numbered,
            clues = clues,
        )
    }

    /**
     * Builds the clues of one direction. Clue strings normally carry their own number; when
     * they do not, they are matched to the grid's entries in order, which is the same order
     * the corpus files list them in.
     */
    private fun cluesFor(
        root: JSONObject,
        direction: Direction,
        slots: List<Slot>,
        cells: List<Cell>,
        width: Int,
    ): List<Clue> {
        val texts = directionArray(root.optJSONObject("clues"), direction)
        val answers = directionArray(root.optJSONObject("answers"), direction)
        if (texts.isEmpty()) return emptyList()

        val slotsByNumber = slots.associateBy { it.number }
        return texts.mapIndexedNotNull { position, raw ->
            val match = NUMBERED.find(raw.trim())
            val number = match?.groupValues?.get(1)?.toIntOrNull()
            val slot = if (number != null) {
                slotsByNumber[number]
            } else {
                slots.getOrNull(position)
            } ?: return@mapIndexedNotNull null

            val fromGrid = (0 until slot.length).joinToString("") { step ->
                val row = slot.row + if (direction == Direction.DOWN) step else 0
                val col = slot.col + if (direction == Direction.ACROSS) step else 0
                cells[row * width + col].solution.orEmpty()
            }
            Clue(
                number = slot.number,
                direction = direction,
                text = JsonText.clean(match?.groupValues?.get(2)?.trim() ?: raw.trim()),
                answer = answers.getOrNull(position)?.uppercase()?.ifBlank { fromGrid } ?: fromGrid,
                row = slot.row,
                col = slot.col,
                length = slot.length,
            )
        }
    }

    private fun directionArray(groups: JSONObject?, direction: Direction): List<String> {
        if (groups == null) return emptyList()
        val key = groups.keys().asSequence().firstOrNull { name ->
            when (direction) {
                Direction.ACROSS -> name.contains("across", ignoreCase = true)
                Direction.DOWN -> name.contains("down", ignoreCase = true)
            }
        } ?: return emptyList()
        val list = groups.optJSONArray(key) ?: return emptyList()
        return (0 until list.length()).map { JsonText.asString(list.opt(it)).orEmpty() }
    }
}
