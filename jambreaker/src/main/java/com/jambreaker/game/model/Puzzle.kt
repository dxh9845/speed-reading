package com.jambreaker.game.model

const val GRID = 6

/** The row the target car sits in; the exit is on the right edge of this row. */
const val EXIT_ROW = 2

/**
 * A vehicle on the board. [fixed] is the row (horizontal) or column (vertical) the
 * vehicle is locked to; its variable coordinate lives in the board state.
 */
data class Vehicle(
    val id: Char,
    val horizontal: Boolean,
    val fixed: Int,
    val length: Int,
)

/** A single move: vehicle [index] slides to position [to]. */
data class Move(val index: Int, val from: Int, val to: Int)

/**
 * An immutable puzzle layout. Vehicle 0 is always the target car ('A'), horizontal in
 * [EXIT_ROW]. Board state is an [IntArray] of each vehicle's variable coordinate.
 */
class Puzzle(val vehicles: List<Vehicle>, val start: IntArray) {

    val targetGoal: Int get() = GRID - vehicles[0].length

    fun isSolved(state: IntArray): Boolean = state[0] >= targetGoal

    /** Occupancy grid; each cell holds the vehicle index or -1. */
    fun occupancy(state: IntArray): Array<IntArray> {
        val grid = Array(GRID) { IntArray(GRID) { -1 } }
        vehicles.forEachIndexed { i, v ->
            for (k in 0 until v.length) {
                val p = state[i] + k
                if (v.horizontal) grid[v.fixed][p] = i else grid[p][v.fixed] = i
            }
        }
        return grid
    }

    /** The positions vehicle [index] can reach by sliding, as an inclusive range. */
    fun range(state: IntArray, index: Int, grid: Array<IntArray> = occupancy(state)): IntRange {
        val v = vehicles[index]
        fun free(p: Int) = if (v.horizontal) grid[v.fixed][p] == -1 else grid[p][v.fixed] == -1
        var lo = state[index]
        while (lo - 1 >= 0 && free(lo - 1)) lo--
        var hi = state[index]
        while (hi + v.length < GRID && free(hi + v.length)) hi++
        return lo..hi
    }

    fun moves(state: IntArray): List<Move> {
        val grid = occupancy(state)
        val out = ArrayList<Move>()
        for (i in vehicles.indices) {
            val r = range(state, i, grid)
            for (p in r) if (p != state[i]) out += Move(i, state[i], p)
        }
        return out
    }

    companion object {
        /**
         * Parses a 36-char row-major layout: '.' is empty, letters are vehicles, 'A' is
         * the target car.
         */
        fun parse(layout: String): Puzzle {
            require(layout.length == GRID * GRID) { "Layout must be ${GRID * GRID} chars" }
            val cells = HashMap<Char, MutableList<Pair<Int, Int>>>()
            layout.forEachIndexed { idx, c ->
                if (c != '.') cells.getOrPut(c) { mutableListOf() } += (idx / GRID) to (idx % GRID)
            }
            require('A' in cells) { "Layout needs a target car 'A'" }
            val ids = cells.keys.sorted()
            val vehicles = ArrayList<Vehicle>()
            val start = IntArray(ids.size)
            ids.forEachIndexed { i, id ->
                val cs = cells.getValue(id).sortedWith(compareBy({ it.first }, { it.second }))
                val horizontal = cs.size == 1 || cs[0].first == cs[1].first
                vehicles += Vehicle(
                    id = id,
                    horizontal = horizontal,
                    fixed = if (horizontal) cs[0].first else cs[0].second,
                    length = cs.size,
                )
                start[i] = if (horizontal) cs[0].second else cs[0].first
            }
            require(vehicles[0].horizontal && vehicles[0].fixed == EXIT_ROW) {
                "Target car must be horizontal in row $EXIT_ROW"
            }
            return Puzzle(vehicles, start)
        }
    }
}
