package com.inkcross.app.format

import com.inkcross.app.model.Cell
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.SolveState
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * How a puzzle and the solver's progress are written to disk.
 *
 * Imported files are converted once and then stored in this shape, so opening a saved
 * puzzle never depends on re-parsing the original format.
 */
object PuzzleJson {

    private const val VERSION = 1

    fun encode(
        id: String,
        puzzle: Puzzle,
        state: SolveState,
        importedAt: Long,
        updatedAt: Long,
    ): String = JSONObject().apply {
        put("version", VERSION)
        put("id", id)
        put("importedAt", importedAt)
        put("updatedAt", updatedAt)
        put("puzzle", encodePuzzle(puzzle))
        put("state", encodeState(state))
    }.toString()

    fun decode(text: String): Saved = try {
        val root = JSONObject(text)
        val puzzle = decodePuzzle(root.getJSONObject("puzzle"))
        Saved(
            id = root.optString("id"),
            puzzle = puzzle,
            state = decodeState(root.optJSONObject("state"), puzzle.size),
            importedAt = root.optLong("importedAt"),
            updatedAt = root.optLong("updatedAt"),
        )
    } catch (error: JSONException) {
        throw PuzzleFormatException("A saved puzzle could not be read", error)
    }

    data class Saved(
        val id: String,
        val puzzle: Puzzle,
        val state: SolveState,
        val importedAt: Long,
        val updatedAt: Long,
    )

    private fun encodePuzzle(puzzle: Puzzle): JSONObject = JSONObject().apply {
        put("title", puzzle.title)
        put("author", puzzle.author)
        put("copyright", puzzle.copyright)
        put("notes", puzzle.notes)
        put("date", puzzle.date)
        put("source", puzzle.source)
        put("width", puzzle.width)
        put("height", puzzle.height)
        put("cells", JSONArray().apply { puzzle.cells.forEach { put(encodeCell(it)) } })
        put("clues", JSONArray().apply { puzzle.clues.forEach { put(encodeClue(it)) } })
    }

    private fun encodeCell(cell: Cell): JSONObject = JSONObject().apply {
        cell.solution?.let { put("s", it) }
        cell.number?.let { put("n", it) }
        if (cell.circled) put("c", true)
        if (cell.shaded) put("h", true)
        if (cell.isVoid) put("v", true)
    }

    private fun encodeClue(clue: Clue): JSONObject = JSONObject().apply {
        put("n", clue.number)
        put("d", clue.direction.code.toString())
        put("t", clue.text)
        put("a", clue.answer)
        put("r", clue.row)
        put("c", clue.col)
        put("l", clue.length)
    }

    private fun decodePuzzle(json: JSONObject): Puzzle {
        val width = json.getInt("width")
        val height = json.getInt("height")
        val cellArray = json.getJSONArray("cells")
        val cells = (0 until cellArray.length()).map { index ->
            val cell = cellArray.getJSONObject(index)
            Cell(
                row = index / width,
                col = index % width,
                solution = if (cell.has("s")) cell.getString("s") else null,
                number = if (cell.has("n")) cell.getInt("n") else null,
                circled = cell.optBoolean("c"),
                shaded = cell.optBoolean("h"),
                isVoid = cell.optBoolean("v"),
            )
        }
        val clueArray = json.optJSONArray("clues") ?: JSONArray()
        val clues = (0 until clueArray.length()).map { index ->
            val clue = clueArray.getJSONObject(index)
            Clue(
                number = clue.getInt("n"),
                direction = if (clue.optString("d") == "D") Direction.DOWN else Direction.ACROSS,
                text = clue.optString("t"),
                answer = clue.optString("a"),
                row = clue.optInt("r"),
                col = clue.optInt("c"),
                length = clue.optInt("l"),
            )
        }
        return Puzzle(
            title = json.optString("title"),
            author = json.optString("author"),
            copyright = json.optString("copyright"),
            notes = json.optString("notes"),
            date = json.optString("date"),
            source = json.optString("source"),
            width = width,
            height = height,
            cells = cells,
            clues = clues,
        )
    }

    private fun encodeState(state: SolveState): JSONObject = JSONObject().apply {
        put("entries", JSONArray().apply { state.entries.forEach { put(it) } })
        put("wrong", JSONArray().apply { state.wrong.sorted().forEach { put(it) } })
        put("revealed", JSONArray().apply { state.revealed.sorted().forEach { put(it) } })
        put("elapsed", state.elapsedMillis)
        put("completed", state.completed)
    }

    private fun decodeState(json: JSONObject?, size: Int): SolveState {
        if (json == null) return SolveState.empty(size)
        val entryArray = json.optJSONArray("entries")
        val entries = List(size) { index -> entryArray?.optString(index).orEmpty() }
        return SolveState(
            entries = entries,
            wrong = json.optJSONArray("wrong").toIntSet(),
            revealed = json.optJSONArray("revealed").toIntSet(),
            elapsedMillis = json.optLong("elapsed"),
            completed = json.optBoolean("completed"),
        )
    }

    private fun JSONArray?.toIntSet(): Set<Int> {
        if (this == null) return emptySet()
        return (0 until length()).map { optInt(it) }.toSet()
    }
}
