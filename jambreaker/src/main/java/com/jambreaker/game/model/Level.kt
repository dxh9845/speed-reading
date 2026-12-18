package com.jambreaker.game.model

data class Pack(val index: Int, val name: String, val levels: List<Level>)

data class Level(
    val pack: Int,
    val number: Int,
    val layout: String,
    /** Fewest moves that solve the level (computed by the generator, verified in tests). */
    val optimal: Int,
) {
    val puzzle: Puzzle by lazy { Puzzle.parse(layout) }

    /** 3 stars at par, 2 stars within a little slack, otherwise 1. */
    fun stars(moves: Int): Int = when {
        moves <= optimal -> 3
        moves <= optimal + maxOf(3, optimal / 2) -> 2
        else -> 1
    }

    fun previous(): Level? = Levels.packs[pack].levels.getOrNull(number - 2)
    fun next(): Level? = Levels.packs[pack].levels.getOrNull(number)
        ?: Levels.packs.getOrNull(pack + 1)?.levels?.firstOrNull()
}

object Levels {
    val packs: List<Pack> = LevelData.PACKS.mapIndexed { pi, (name, entries) ->
        Pack(pi, name, entries.mapIndexed { li, (optimal, layout) -> Level(pi, li + 1, layout, optimal) })
    }
}
