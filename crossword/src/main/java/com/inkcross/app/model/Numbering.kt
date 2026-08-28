package com.inkcross.app.model

/** Where an entry starts, how long it is, and the number it was given. */
data class Slot(
    val number: Int,
    val direction: Direction,
    val row: Int,
    val col: Int,
    val length: Int,
)

/**
 * Standard crossword numbering: walking the grid in reading order, a square gets the next
 * number when an entry starts there, and an entry starts where a run of playable squares
 * begins and is at least two squares long.
 */
object Numbering {

    fun slots(width: Int, height: Int, isPlayable: (row: Int, col: Int) -> Boolean): List<Slot> {
        // Bounds are handled here so callers can pass a plain grid lookup.
        val playable = { row: Int, col: Int ->
            row in 0 until height && col in 0 until width && isPlayable(row, col)
        }
        val result = mutableListOf<Slot>()
        var number = 1
        for (row in 0 until height) {
            for (col in 0 until width) {
                if (!playable(row, col)) continue

                val startsAcross = !playable(row, col - 1) && playable(row, col + 1)
                val startsDown = !playable(row - 1, col) && playable(row + 1, col)
                if (!startsAcross && !startsDown) continue

                if (startsAcross) {
                    var length = 0
                    while (playable(row, col + length)) length++
                    result.add(Slot(number, Direction.ACROSS, row, col, length))
                }
                if (startsDown) {
                    var length = 0
                    while (playable(row + length, col)) length++
                    result.add(Slot(number, Direction.DOWN, row, col, length))
                }
                number++
            }
        }
        return result
    }

    /** The number for each square index, or `null` where no entry starts. */
    fun numbers(width: Int, height: Int, playable: (row: Int, col: Int) -> Boolean): Array<Int?> {
        val numbers = arrayOfNulls<Int>(width * height)
        for (slot in slots(width, height, playable)) {
            numbers[slot.row * width + slot.col] = slot.number
        }
        return numbers
    }

    /**
     * Attaches clue text to the slots computed from a grid.
     *
     * Corpus files give clues as a number plus a direction and leave the geometry implicit,
     * so this is how a parsed file becomes something the solver can navigate. Clues that do
     * not line up with a slot are dropped: they describe an entry the grid does not contain.
     */
    fun buildClues(
        width: Int,
        height: Int,
        playable: (row: Int, col: Int) -> Boolean,
        text: (number: Int, direction: Direction) -> String?,
        answer: (number: Int, direction: Direction) -> String? = { _, _ -> null },
    ): List<Clue> = slots(width, height, playable).mapNotNull { slot ->
        val clueText = text(slot.number, slot.direction) ?: return@mapNotNull null
        Clue(
            number = slot.number,
            direction = slot.direction,
            text = clueText,
            answer = answer(slot.number, slot.direction).orEmpty(),
            row = slot.row,
            col = slot.col,
            length = slot.length,
        )
    }
}
