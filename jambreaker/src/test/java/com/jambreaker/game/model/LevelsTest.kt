package com.jambreaker.game.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LevelsTest {

    @Test
    fun everyLevelIsSolvableInExactlyItsPar() {
        for (pack in Levels.packs) for (level in pack.levels) {
            val p = level.puzzle
            val solution = Solver.solve(p, p.start)
            assertNotNull("${pack.name} ${level.number} unsolvable", solution)
            assertEquals("${pack.name} ${level.number} par", level.optimal, solution!!.size)
        }
    }

    @Test
    fun layoutsAreUnique() {
        val all = Levels.packs.flatMap { it.levels.map { l -> l.layout } }
        assertEquals(all.size, all.toSet().size)
    }

    @Test
    fun parseAndRange() {
        val p = Puzzle.parse(
            "......" +
            "..B..." +
            "AAB..." +
            "......" +
            "......" +
            "......"
        )
        assertEquals(2, p.vehicles.size)
        assertTrue(p.vehicles[0].horizontal)
        assertFalse(p.vehicles[1].horizontal)
        assertEquals(0..0, p.range(p.start, 0))
        assertEquals(0..4, p.range(p.start, 1))
        assertEquals(2, Solver.solve(p, p.start)!!.size)
    }

    @Test
    fun applyingSolutionSolves() {
        val level = Levels.packs.last().levels.last()
        val state = level.puzzle.start.copyOf()
        for (m in Solver.solve(level.puzzle, state)!!) state[m.index] = m.to
        assertTrue(level.puzzle.isSolved(state))
    }
}
