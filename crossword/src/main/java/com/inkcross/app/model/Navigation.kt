package com.inkcross.app.model

/** Which square is selected and which way the solver is currently working. */
data class Cursor(val index: Int, val direction: Direction)

/**
 * Cursor movement rules, kept apart from the UI so they can be reasoned about on their own.
 *
 * The behaviour follows what solvers expect from a crossword app: typing walks along the
 * current entry and stops at its end, backspace walks back, and moving to the next entry
 * lands on its first empty square rather than its first square.
 */
object Navigation {

    /** The square to select when the solver taps [index]; tapping the current square turns. */
    fun onTap(puzzle: Puzzle, cursor: Cursor, index: Int): Cursor {
        val cell = puzzle.cells.getOrNull(index) ?: return cursor
        if (!cell.isPlayable) return cursor
        if (index == cursor.index) {
            val turned = cursor.direction.opposite
            // Only turn if there is actually an entry running the other way.
            return if (puzzle.clueAt(index, turned) != null) Cursor(index, turned) else cursor
        }
        val direction =
            if (puzzle.clueAt(index, cursor.direction) != null) cursor.direction
            else cursor.direction.opposite
        return Cursor(index, direction)
    }

    /** Step one square along the current entry, staying put at its ends. */
    fun step(puzzle: Puzzle, cursor: Cursor, forward: Boolean): Cursor {
        val clue = puzzle.clueAt(cursor.index, cursor.direction) ?: return cursor
        val indices = puzzle.cellIndices(clue)
        val at = indices.indexOf(cursor.index)
        if (at < 0) return cursor
        val next = at + if (forward) 1 else -1
        return if (next in indices.indices) cursor.copy(index = indices[next]) else cursor
    }

    /**
     * Where the cursor goes after a letter is written: the next empty square in the entry,
     * or if the entry is now full, the square right after the one just filled.
     */
    fun afterEntry(puzzle: Puzzle, cursor: Cursor, state: SolveState): Cursor {
        val clue = puzzle.clueAt(cursor.index, cursor.direction) ?: return cursor
        val indices = puzzle.cellIndices(clue)
        val at = indices.indexOf(cursor.index)
        if (at < 0) return cursor
        val nextEmpty = indices.drop(at + 1).firstOrNull { state.entryAt(it).isEmpty() }
        if (nextEmpty != null) return cursor.copy(index = nextEmpty)
        return step(puzzle, cursor, forward = true)
    }

    /** Move by one square in a screen direction, skipping over black squares. */
    fun move(puzzle: Puzzle, cursor: Cursor, rowDelta: Int, colDelta: Int): Cursor {
        var row = cursor.index / puzzle.width
        var col = cursor.index % puzzle.width
        while (true) {
            row += rowDelta
            col += colDelta
            val cell = puzzle.cellAt(row, col) ?: return cursor
            if (cell.isPlayable) {
                val direction = if (rowDelta != 0) Direction.DOWN else Direction.ACROSS
                val index = puzzle.index(row, col)
                return if (puzzle.clueAt(index, direction) != null) Cursor(index, direction)
                else Cursor(index, direction.opposite)
            }
        }
    }

    /** Jump to a clue, landing on its first empty square. */
    fun toClue(puzzle: Puzzle, clue: Clue, state: SolveState): Cursor {
        val indices = puzzle.cellIndices(clue)
        val target = indices.firstOrNull { state.entryAt(it).isEmpty() } ?: indices.firstOrNull()
        return Cursor(target ?: 0, clue.direction)
    }

    /** The next or previous clue in reading order, skipping ones that are already complete. */
    fun adjacentClue(
        puzzle: Puzzle,
        cursor: Cursor,
        state: SolveState,
        forward: Boolean,
        skipFilled: Boolean = false,
    ): Cursor {
        val current = puzzle.clueAt(cursor.index, cursor.direction) ?: return cursor
        var clue = puzzle.adjacentClue(current, forward)
        if (skipFilled) {
            repeat(puzzle.clues.size) {
                val incomplete = puzzle.cellIndices(clue).any { state.entryAt(it).isEmpty() }
                if (incomplete) return toClue(puzzle, clue, state)
                clue = puzzle.adjacentClue(clue, forward)
            }
        }
        return toClue(puzzle, clue, state)
    }

    /** The first playable square, used when a puzzle is opened fresh. */
    fun start(puzzle: Puzzle): Cursor {
        val first = puzzle.playableIndices.firstOrNull() ?: 0
        val direction =
            if (puzzle.clueAt(first, Direction.ACROSS) != null) Direction.ACROSS else Direction.DOWN
        return Cursor(first, direction)
    }
}
