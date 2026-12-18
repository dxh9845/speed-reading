package com.jambreaker.game

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.jambreaker.game.model.Level
import com.jambreaker.game.model.Move
import com.jambreaker.game.model.Puzzle
import com.jambreaker.game.model.Solver

/** Mutable play state for one level: positions, move history, hint. */
class GameState(val level: Level) {
    val puzzle: Puzzle = level.puzzle

    var positions by mutableStateOf(puzzle.start.toList())
        private set
    var moves by mutableIntStateOf(0)
        private set
    var solved by mutableStateOf(false)
        private set
    var hint by mutableStateOf<Move?>(null)
        private set
    var hintsUsed by mutableIntStateOf(0)
        private set

    private val history = ArrayList<Move>()
    val canUndo: Boolean get() = history.isNotEmpty() && !solved

    fun stateArray(): IntArray = positions.toIntArray()

    fun range(index: Int): IntRange = puzzle.range(stateArray(), index)

    /** Applies a slide. Returns true if it changed the board. */
    fun move(index: Int, to: Int): Boolean {
        if (solved) return false
        val from = positions[index]
        if (from == to) return false
        positions = positions.toMutableList().also { it[index] = to }
        history += Move(index, from, to)
        moves++
        hint = null
        if (puzzle.isSolved(stateArray())) solved = true
        return true
    }

    fun undo() {
        if (!canUndo) return
        val m = history.removeAt(history.lastIndex)
        positions = positions.toMutableList().also { it[m.index] = m.from }
        moves--
        hint = null
    }

    fun restart() {
        positions = puzzle.start.toList()
        history.clear()
        moves = 0
        solved = false
        hint = null
    }

    /** Computes the next optimal move (call off the main thread). */
    fun computeHint(): Move? = Solver.solve(puzzle, stateArray())?.firstOrNull()

    fun showHint(move: Move?) {
        if (move != null && move.from == positions[move.index]) {
            hint = move
            hintsUsed++
        }
    }
}
