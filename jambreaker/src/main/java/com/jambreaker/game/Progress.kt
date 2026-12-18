package com.jambreaker.game

import android.content.Context
import androidx.compose.runtime.mutableIntStateOf
import com.jambreaker.game.model.Level

/** Best move counts per level, persisted in SharedPreferences. */
class Progress(context: Context) {
    private val prefs = context.getSharedPreferences("progress", Context.MODE_PRIVATE)

    /** Bumped on every write so Compose readers recompose. */
    val version = mutableIntStateOf(0)

    private fun key(level: Level) = "best_${level.pack}_${level.number}"

    fun best(level: Level): Int? {
        version.intValue // read for recomposition
        val v = prefs.getInt(key(level), 0)
        return if (v > 0) v else null
    }

    fun stars(level: Level): Int = best(level)?.let { level.stars(it) } ?: 0

    fun isUnlocked(level: Level): Boolean {
        if (level.number == 1) return true
        val prev = level.previous() ?: return true
        return best(prev) != null
    }

    fun record(level: Level, moves: Int) {
        val old = best(level)
        if (old == null || moves < old) {
            prefs.edit().putInt(key(level), moves).apply()
            version.intValue++
        }
    }
}
