package com.inkcross.app.format

import com.inkcross.app.model.Cell
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Numbering
import com.inkcross.app.model.Puzzle

/**
 * Reader for Across Lite `.puz` files, the binary format most crossword downloads come in.
 *
 * Layout: a fixed header, the solution grid, the solver's grid, then NUL-terminated strings
 * for the title, author, copyright and clues. Optional trailing sections carry the extras —
 * `GEXT` for circled squares and `GRBS`/`RTBL` for rebus squares.
 */
object PuzParser {

    private const val MAGIC = "ACROSS&DOWN"
    private const val MAGIC_OFFSET = 0x02
    private const val HEADER_END = 0x34
    private val LATIN1 = Charsets.ISO_8859_1

    fun looksLikePuz(bytes: ByteArray): Boolean {
        if (bytes.size < MAGIC_OFFSET + MAGIC.length) return false
        return String(bytes, MAGIC_OFFSET, MAGIC.length, LATIN1) == MAGIC
    }

    fun parse(bytes: ByteArray, source: String = ""): Puzzle {
        if (!looksLikePuz(bytes)) throw PuzzleFormatException("Not an Across Lite .puz file")
        if (bytes.size < HEADER_END) throw PuzzleFormatException("The .puz file is truncated")

        val width = bytes[0x2C].toInt() and 0xFF
        val height = bytes[0x2D].toInt() and 0xFF
        val clueCount = readShort(bytes, 0x2E)
        val scrambled = readShort(bytes, 0x32)
        if (width == 0 || height == 0) throw PuzzleFormatException("The .puz file has an empty grid")

        val squares = width * height
        if (bytes.size < HEADER_END + squares * 2) {
            throw PuzzleFormatException("The .puz file is truncated")
        }
        if (scrambled != 0) {
            throw PuzzleFormatException(
                "This .puz file is locked with a solution key, which this app cannot open"
            )
        }

        val solution = String(bytes, HEADER_END, squares, LATIN1)
        var offset = HEADER_END + squares * 2 // Skip the saved progress grid.

        val strings = ArrayList<String>(clueCount + 4)
        while (strings.size < clueCount + 4 && offset < bytes.size) {
            val end = bytes.indexOfZero(offset)
            strings.add(String(bytes, offset, end - offset, LATIN1))
            offset = end + 1
        }
        if (strings.size < clueCount + 3) {
            throw PuzzleFormatException("The .puz file is missing clues")
        }

        val extras = readExtras(bytes, offset)
        val rebus = readRebus(extras, squares)
        val circles = readCircles(extras, squares)

        val cells = ArrayList<Cell>(squares)
        for (index in 0 until squares) {
            val char = solution[index]
            val isBlock = char == '.' || char == ':'
            cells.add(
                Cell(
                    row = index / width,
                    col = index % width,
                    solution = when {
                        isBlock -> null
                        rebus[index] != null -> rebus[index]
                        char == '-' || char == ' ' -> ""
                        else -> char.uppercase()
                    },
                    circled = circles[index],
                )
            )
        }

        val playable = { row: Int, col: Int -> cells[row * width + col].isPlayable }
        val slots = Numbering.slots(width, height, playable)
        val numbers = arrayOfNulls<Int>(squares)
        for (slot in slots) numbers[slot.row * width + slot.col] = slot.number

        // Clues are stored in one flat run: for each square in reading order, the across clue
        // comes first if an entry starts there, then the down clue.
        val clueTexts = strings.subList(3, minOf(3 + clueCount, strings.size))
        val ordered = slots.sortedWith(
            compareBy({ it.row * width + it.col }, { if (it.direction == Direction.ACROSS) 0 else 1 })
        )
        if (ordered.size != clueTexts.size) {
            throw PuzzleFormatException(
                "The .puz file has ${clueTexts.size} clues but its grid needs ${ordered.size}"
            )
        }
        val clues = ordered.mapIndexed { position, slot ->
            Clue(
                number = slot.number,
                direction = slot.direction,
                text = clueTexts[position].trim(),
                answer = (0 until slot.length).joinToString("") { step ->
                    val row = slot.row + if (slot.direction == Direction.DOWN) step else 0
                    val col = slot.col + if (slot.direction == Direction.ACROSS) step else 0
                    cells[row * width + col].solution.orEmpty()
                },
                row = slot.row,
                col = slot.col,
                length = slot.length,
            )
        }

        return Puzzle(
            title = strings[0].trim().ifBlank { "Untitled crossword" },
            author = strings[1].trim(),
            copyright = strings[2].trim(),
            notes = strings.getOrNull(3 + clueCount)?.trim().orEmpty(),
            source = source,
            width = width,
            height = height,
            cells = cells.mapIndexed { index, cell -> cell.copy(number = numbers[index]) },
            clues = clues,
        )
    }

    /** Trailing sections are a 4-byte name, a length, a checksum, then that many bytes. */
    private fun readExtras(bytes: ByteArray, start: Int): Map<String, ByteArray> {
        val extras = mutableMapOf<String, ByteArray>()
        var offset = start
        while (offset + 8 <= bytes.size) {
            val name = String(bytes, offset, 4, LATIN1)
            val length = readShort(bytes, offset + 4)
            val dataStart = offset + 8
            if (dataStart + length > bytes.size) break
            extras[name] = bytes.copyOfRange(dataStart, dataStart + length)
            offset = dataStart + length + 1 // Sections are NUL-terminated.
        }
        return extras
    }

    /** `GRBS` marks which squares are rebus; `RTBL` says what each marker spells. */
    private fun readRebus(extras: Map<String, ByteArray>, squares: Int): Array<String?> {
        val result = arrayOfNulls<String>(squares)
        val board = extras["GRBS"] ?: return result
        val table = extras["RTBL"] ?: return result

        val lookup = String(table, LATIN1)
            .split(';')
            .mapNotNull { entry ->
                val colon = entry.indexOf(':')
                if (colon <= 0) return@mapNotNull null
                val key = entry.substring(0, colon).trim().toIntOrNull() ?: return@mapNotNull null
                key to entry.substring(colon + 1).trim().uppercase()
            }
            .toMap()

        for (index in 0 until minOf(squares, board.size)) {
            val marker = board[index].toInt() and 0xFF
            if (marker > 0) result[index] = lookup[marker - 1]
        }
        return result
    }

    /** `GEXT` flags per square; the high bit means the square is drawn with a circle. */
    private fun readCircles(extras: Map<String, ByteArray>, squares: Int): BooleanArray {
        val result = BooleanArray(squares)
        val flags = extras["GEXT"] ?: return result
        for (index in 0 until minOf(squares, flags.size)) {
            result[index] = (flags[index].toInt() and 0x80) != 0
        }
        return result
    }

    private fun readShort(bytes: ByteArray, offset: Int): Int =
        (bytes[offset].toInt() and 0xFF) or ((bytes[offset + 1].toInt() and 0xFF) shl 8)

    private fun ByteArray.indexOfZero(from: Int): Int {
        var index = from
        while (index < size && this[index].toInt() != 0) index++
        return index
    }
}
