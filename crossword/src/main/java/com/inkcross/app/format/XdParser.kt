package com.inkcross.app.format

import com.inkcross.app.model.Cell
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Numbering
import com.inkcross.app.model.Puzzle

/**
 * Reader for the `.xd` format used by the xd crossword corpus (xd.saul.pw), which stores
 * a puzzle as plain UTF-8 text: a metadata block, the grid, then the clues.
 *
 * Both section styles in the spec are supported — sections separated by two or more blank
 * lines, and explicit `## Section` headers.
 */
object XdParser {

    private val CLUE_LINE = Regex("""^([A-Za-z])(\d+)\.\s?(.*)$""")
    private val SECTION_HEADER = Regex("""^##\s*(.+?)\s*$""")
    // Both braces are escaped deliberately: Android's regex engine is ICU-backed and rejects
    // a bare '}' that the JVM's engine accepts, so an unescaped one only fails on a device.
    private val MARKUP = Regex("""\{([/*_-])(.*?)\1?\}""", RegexOption.DOT_MATCHES_ALL)

    fun looksLikeXd(text: String): Boolean {
        val head = text.take(4000)
        return CLUE_LINE.containsMatchIn(head.replace("\r\n", "\n")) ||
            head.lineSequence().any { it.startsWith("Title:") || SECTION_HEADER.matches(it) }
    }

    fun parse(text: String, source: String = ""): Puzzle {
        val normalized = text.replace("\r\n", "\n").replace('\r', '\n')
        val sections = splitSections(normalized)

        val metadata = parseMetadata(sections.metadata)
        val rebus = parseRebus(metadata["rebus"])
        val specialIsShaded = metadata["special"]?.trim()?.lowercase()?.startsWith("shad") == true

        val gridLines = sections.grid
            .lineSequence()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .toList()
        if (gridLines.isEmpty()) throw PuzzleFormatException("The .xd file has no grid")

        val height = gridLines.size
        val width = gridLines.maxOf { it.codePointCount(0, it.length) }
        val cells = buildCells(gridLines, width, height, rebus, specialIsShaded)

        val playable = { row: Int, col: Int -> cells[row * width + col].isPlayable }
        val numbers = Numbering.numbers(width, height, playable)
        val numbered = cells.mapIndexed { index, cell -> cell.copy(number = numbers[index]) }

        val parsedClues = parseClues(sections.clues)
        val clues = Numbering.buildClues(
            width = width,
            height = height,
            playable = playable,
            text = { number, direction -> parsedClues[number to direction]?.first },
            answer = { number, direction -> parsedClues[number to direction]?.second },
        )
        if (clues.isEmpty()) throw PuzzleFormatException("The .xd file has no clues for its grid")

        return Puzzle(
            title = metadata["title"].orEmpty().ifBlank { "Untitled crossword" },
            author = listOfNotNull(metadata["author"], metadata["editor"]?.let { "ed. $it" })
                .joinToString(" · "),
            copyright = metadata["copyright"].orEmpty(),
            notes = sections.notes.trim(),
            date = metadata["date"].orEmpty(),
            source = source,
            width = width,
            height = height,
            cells = numbered,
            clues = clues,
        )
    }

    private class Sections(
        val metadata: String,
        val grid: String,
        val clues: String,
        val notes: String,
    )

    private fun splitSections(text: String): Sections {
        val hasHeaders = text.lineSequence().any { SECTION_HEADER.matches(it) }
        if (hasHeaders) {
            val named = mutableMapOf<String, StringBuilder>()
            var current: StringBuilder? = null
            for (line in text.lineSequence()) {
                val header = SECTION_HEADER.matchEntire(line)
                if (header != null) {
                    current = named.getOrPut(header.groupValues[1].trim().lowercase()) {
                        StringBuilder()
                    }
                } else {
                    current?.append(line)?.append('\n')
                }
            }
            val grid = named["grid"]?.toString()
                ?: throw PuzzleFormatException("The .xd file has no grid section")
            return Sections(
                metadata = named["metadata"]?.toString().orEmpty(),
                grid = grid,
                clues = named["clues"]?.toString().orEmpty(),
                notes = named["notes"]?.toString().orEmpty(),
            )
        }

        // Implicit form: metadata, grid, clues, notes, split on runs of blank lines.
        val blocks = text.split(Regex("\n\\s*\n\\s*\n+"))
            .map { it.trim('\n') }
            .filter { it.isNotBlank() }
        if (blocks.size < 3) {
            throw PuzzleFormatException(
                "The .xd file needs a metadata, grid, and clue section separated by blank lines"
            )
        }
        return Sections(
            metadata = blocks[0],
            grid = blocks[1],
            clues = blocks[2],
            notes = blocks.drop(3).joinToString("\n\n"),
        )
    }

    private fun parseMetadata(section: String): Map<String, String> =
        section.lineSequence()
            .mapNotNull { line ->
                val separator = line.indexOf(':')
                if (separator <= 0) return@mapNotNull null
                val key = line.substring(0, separator).trim().lowercase()
                val value = line.substring(separator + 1).trim()
                if (key.isEmpty()) null else key to value
            }
            .toMap()

    /** `Rebus: 1=HEART 2=DIAMOND` maps a grid character to the string it stands for. */
    private fun parseRebus(header: String?): Map<Int, String> {
        if (header.isNullOrBlank()) return emptyMap()
        return header.split(' ', '\t')
            .mapNotNull { pair ->
                val equals = pair.indexOf('=')
                if (equals <= 0) return@mapNotNull null
                val key = pair.substring(0, equals)
                val value = pair.substring(equals + 1).trim()
                if (key.isEmpty() || value.isEmpty()) null
                else key.codePointAt(0) to value.uppercase()
            }
            .toMap()
    }

    private fun buildCells(
        lines: List<String>,
        width: Int,
        height: Int,
        rebus: Map<Int, String>,
        specialIsShaded: Boolean,
    ): List<Cell> {
        val cells = ArrayList<Cell>(width * height)
        for (row in 0 until height) {
            val codePoints = lines[row].codePoints().toArray()
            for (col in 0 until width) {
                val point = codePoints.getOrNull(col)
                // Short rows mean the puzzle is not rectangular; pad with squares outside it.
                if (point == null) {
                    cells.add(Cell(row, col, solution = null, isVoid = true))
                    continue
                }
                cells.add(cellFor(row, col, point, rebus, specialIsShaded))
            }
        }
        return cells
    }

    private fun cellFor(
        row: Int,
        col: Int,
        codePoint: Int,
        rebus: Map<Int, String>,
        specialIsShaded: Boolean,
    ): Cell {
        val char = codePoint.toChar()
        return when {
            char == '#' -> Cell(row, col, solution = null)
            char == '_' -> Cell(row, col, solution = null, isVoid = true)
            char == '.' -> Cell(row, col, solution = "")
            else -> {
                val special = char.isLowerCase()
                val solution = rebus[codePoint]
                    ?: rebus[Character.toLowerCase(codePoint)]
                    ?: String(Character.toChars(codePoint)).uppercase()
                Cell(
                    row = row,
                    col = col,
                    solution = solution,
                    circled = special && !specialIsShaded,
                    shaded = special && specialIsShaded,
                )
            }
        }
    }

    /** Clue lines look like `A1. Sadness. ~ HEARTACHE`; the answer half is optional. */
    private fun parseClues(section: String): Map<Pair<Int, Direction>, Pair<String, String>> {
        val clues = mutableMapOf<Pair<Int, Direction>, Pair<String, String>>()
        for (raw in section.lineSequence()) {
            val line = raw.trim()
            if (line.isEmpty()) continue
            val match = CLUE_LINE.matchEntire(line) ?: continue
            val direction = when (match.groupValues[1].uppercase()) {
                "A" -> Direction.ACROSS
                "D" -> Direction.DOWN
                else -> continue // Other cluegroups are outside what this app can lay out.
            }
            val number = match.groupValues[2].toIntOrNull() ?: continue
            val body = match.groupValues[3]
            val split = body.lastIndexOf(" ~ ")
            val text = if (split >= 0) body.substring(0, split) else body
            val answer = if (split >= 0) body.substring(split + 3).trim() else ""
            clues[number to direction] = cleanClueText(text) to answer.uppercase()
        }
        return clues
    }

    /** Strips the format's inline markup and expands its line-break escape. */
    fun cleanClueText(text: String): String =
        MARKUP.replace(text) { it.groupValues[2] }
            .replace("\\", "\n")
            .trim()
}
