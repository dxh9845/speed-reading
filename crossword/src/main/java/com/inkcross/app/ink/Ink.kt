package com.inkcross.app.ink

/** One sampled point of a pen stroke, in the coordinate space of the grid view. */
data class InkPoint(
    val x: Float,
    val y: Float,
    val timestamp: Long,
    val pressure: Float = 1f,
)

/** A single pen-down to pen-up mark. */
class InkStroke(val points: List<InkPoint>) {

    val minX: Float = points.minOfOrNull { it.x } ?: 0f
    val maxX: Float = points.maxOfOrNull { it.x } ?: 0f
    val minY: Float = points.minOfOrNull { it.y } ?: 0f
    val maxY: Float = points.maxOfOrNull { it.y } ?: 0f

    val centerX: Float get() = (minX + maxX) / 2f
    val centerY: Float get() = (minY + maxY) / 2f

    val lastTimestamp: Long get() = points.lastOrNull()?.timestamp ?: 0L

    val isEmpty: Boolean get() = points.isEmpty()
}

/** The ink written inside one square, with that square's position on screen. */
data class CellInk(
    val cellIndex: Int,
    val strokes: List<InkStroke>,
    val left: Float,
    val top: Float,
    val size: Float,
)

/**
 * Decides which square each stroke belongs to, so a whole word can be written across the
 * grid in one go and still land letter-by-letter in the right places.
 *
 * A stroke is claimed by the square under the middle of its bounding box — that is what
 * matches a writer's intent for tall or wide letters that spill over a square's edges.
 * When the middle lands on a black square or off the grid, the square holding most of the
 * stroke's points is used instead, and if that fails too the stroke is dropped rather than
 * guessed at.
 */
object StrokeSegmenter {

    fun interface CellLocator {
        /** The index of the writable square at a point, or null if there is none. */
        fun cellAt(x: Float, y: Float): Int?
    }

    fun groupByCell(strokes: List<InkStroke>, locator: CellLocator): Map<Int, List<InkStroke>> {
        val grouped = linkedMapOf<Int, MutableList<InkStroke>>()
        for (stroke in strokes) {
            if (stroke.isEmpty) continue
            val cell = locator.cellAt(stroke.centerX, stroke.centerY)
                ?: majorityCell(stroke, locator)
                ?: continue
            grouped.getOrPut(cell) { mutableListOf() }.add(stroke)
        }
        return grouped.toSortedMap()
    }

    private fun majorityCell(stroke: InkStroke, locator: CellLocator): Int? {
        val counts = mutableMapOf<Int, Int>()
        for (point in stroke.points) {
            val cell = locator.cellAt(point.x, point.y) ?: continue
            counts[cell] = (counts[cell] ?: 0) + 1
        }
        return counts.maxByOrNull { it.value }?.key
    }
}

/**
 * Turns recognizer output into a crossword letter.
 *
 * The handwriting model is a general text recognizer, so its candidates include lowercase
 * letters, punctuation, and digits. A crossword square only ever takes a letter, which
 * makes the filtering here worth doing: the top candidate is often "l" for an I or "0"
 * for an O, and reading those as letters is what the writer meant.
 */
object LetterCandidates {

    /** Digits the recognizer commonly returns for a hand-drawn capital. */
    private val DIGIT_LOOKALIKES = mapOf(
        '0' to 'O',
        '1' to 'I',
        '2' to 'Z',
        '4' to 'A',
        '5' to 'S',
        '6' to 'G',
        '7' to 'T',
        '8' to 'B',
        '9' to 'G',
    )

    fun bestLetter(candidates: List<String>): Char? {
        val cleaned = candidates.map { it.trim() }.filter { it.isNotEmpty() }

        // A candidate that is already a single letter is the best answer available.
        cleaned.firstOrNull { it.length == 1 && it[0].isLetter() }
            ?.let { return it[0].uppercaseChar() }

        // Otherwise take the first letter out of a longer candidate, which is what the
        // recognizer returns when a stroke gets split ("IT" for a wide I, say).
        cleaned.firstOrNull { it.any { char -> char.isLetter() } }
            ?.first { it.isLetter() }
            ?.let { return it.uppercaseChar() }

        cleaned.firstOrNull { it.length == 1 && it[0] in DIGIT_LOOKALIKES }
            ?.let { return DIGIT_LOOKALIKES[it[0]] }

        return null
    }
}
