package com.jambreaker.game.model

/**
 * Breadth-first solver. A "move" slides one vehicle any distance, so the result is
 * the optimal solution in moves (the same metric shown as par in the game).
 */
object Solver {

    private const val BITS = 3

    private fun key(state: IntArray): Long {
        var k = 0L
        for (p in state) k = (k shl BITS) or p.toLong()
        return k
    }

    /** Returns the optimal move sequence from [state], or null if unsolvable. */
    fun solve(puzzle: Puzzle, state: IntArray, maxStates: Int = 500_000): List<Move>? {
        if (puzzle.isSolved(state)) return emptyList()
        val parent = HashMap<Long, Pair<Long, Move>>()
        val startKey = key(state)
        val seen = HashSet<Long>().apply { add(startKey) }
        val queue = ArrayDeque<IntArray>().apply { add(state.copyOf()) }
        while (queue.isNotEmpty()) {
            val cur = queue.removeFirst()
            val curKey = key(cur)
            for (m in puzzle.moves(cur)) {
                val next = cur.copyOf().also { it[m.index] = m.to }
                val nk = key(next)
                if (!seen.add(nk)) continue
                parent[nk] = curKey to m
                if (puzzle.isSolved(next)) {
                    val path = ArrayList<Move>()
                    var k = nk
                    while (k != startKey) {
                        val (pk, mv) = parent.getValue(k)
                        path += mv
                        k = pk
                    }
                    return path.asReversed()
                }
                if (seen.size > maxStates) return null
                queue.addLast(next)
            }
        }
        return null
    }
}
