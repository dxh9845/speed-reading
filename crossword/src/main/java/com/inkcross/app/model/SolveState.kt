package com.inkcross.app.model

/**
 * Everything the solver has done to a puzzle: what is written in each square, which squares
 * a check marked wrong, which were revealed, and how long they have been at it.
 *
 * Immutable so the UI can diff it; grids are small enough that copying is free.
 */
data class SolveState(
    val entries: List<String>,
    val wrong: Set<Int> = emptySet(),
    val revealed: Set<Int> = emptySet(),
    val elapsedMillis: Long = 0L,
    val completed: Boolean = false,
) {
    companion object {
        fun empty(size: Int): SolveState = SolveState(entries = List(size) { "" })
    }

    fun entryAt(index: Int): String = entries.getOrElse(index) { "" }

    fun withEntry(index: Int, value: String): SolveState {
        if (index !in entries.indices) return this
        val updated = entries.toMutableList()
        updated[index] = value
        // Typing over a square clears the "you got this wrong" mark; it is stale now.
        return copy(entries = updated, wrong = if (index in wrong) wrong - index else wrong)
    }

    val filledCount: Int get() = entries.count { it.isNotEmpty() }
}

/** Checking and revealing, plus the "is it done" test the timer stops on. */
object Solving {

    /** True when the square's entry matches the answer. Unknown answers never count as wrong. */
    fun isCorrect(puzzle: Puzzle, state: SolveState, index: Int): Boolean {
        val solution = puzzle.cells[index].solution ?: return true
        if (solution.isEmpty()) return true
        return state.entryAt(index).equals(solution, ignoreCase = true)
    }

    /** Indices among [scope] that are filled in but wrong. */
    fun wrongIn(puzzle: Puzzle, state: SolveState, scope: List<Int>): Set<Int> =
        scope.filter { state.entryAt(it).isNotEmpty() && !isCorrect(puzzle, state, it) }.toSet()

    fun check(puzzle: Puzzle, state: SolveState, scope: List<Int>): SolveState {
        val found = wrongIn(puzzle, state, scope)
        val cleared = state.wrong - scope.toSet()
        return state.copy(wrong = cleared + found)
    }

    fun reveal(puzzle: Puzzle, state: SolveState, scope: List<Int>): SolveState {
        val entries = state.entries.toMutableList()
        val revealed = state.revealed.toMutableSet()
        for (index in scope) {
            val solution = puzzle.cells.getOrNull(index)?.solution ?: continue
            if (solution.isEmpty()) continue
            if (!entries[index].equals(solution, ignoreCase = true)) revealed.add(index)
            entries[index] = solution
        }
        val next = state.copy(
            entries = entries,
            revealed = revealed,
            wrong = state.wrong - scope.toSet(),
        )
        return next.copy(completed = isSolved(puzzle, next))
    }

    fun clear(state: SolveState, scope: List<Int>): SolveState {
        val entries = state.entries.toMutableList()
        for (index in scope) if (index in entries.indices) entries[index] = ""
        return state.copy(
            entries = entries,
            wrong = state.wrong - scope.toSet(),
            revealed = state.revealed - scope.toSet(),
            completed = false,
        )
    }

    /** A puzzle is solved when every playable square is filled and matches its answer. */
    fun isSolved(puzzle: Puzzle, state: SolveState): Boolean {
        if (!puzzle.hasSolution) return false
        for (index in puzzle.playableIndices) {
            if (state.entryAt(index).isEmpty()) return false
            if (!isCorrect(puzzle, state, index)) return false
        }
        return true
    }
}
