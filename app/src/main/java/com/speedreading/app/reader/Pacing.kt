package com.speedreading.app.reader

object Pacing {

    /**
     * The Optimal Recognition Point: the letter the eye should fixate on.
     * Slightly left of center, matching how skilled readers land saccades.
     */
    fun orpIndex(word: String): Int = when {
        word.length <= 1 -> 0
        word.length <= 5 -> 1
        word.length <= 9 -> 2
        word.length <= 13 -> 3
        else -> 4
    }

    /**
     * How long a chunk should stay on screen. The base interval comes from
     * the WPM setting; smart pacing adds breathing room at punctuation,
     * long words, and numbers, which is where comprehension suffers most
     * at high speeds.
     */
    fun chunkDelayMs(tokens: List<Token>, wpm: Int, smartPacing: Boolean): Long {
        if (tokens.isEmpty()) return 0L
        val base = 60_000.0 / wpm.coerceAtLeast(1)
        var ms = base * tokens.size

        if (smartPacing) {
            val last = tokens.last()
            when {
                last.isParagraphEnd -> ms += base * 2.0
                last.isSentenceEnd -> ms += base * 1.4
                last.isClauseEnd -> ms += base * 0.7
            }

            val longest = tokens.maxOf { it.text.length }
            when {
                longest >= 12 -> ms += base * 0.5
                longest >= 8 -> ms += base * 0.25
            }

            if (tokens.any { token -> token.text.any(Char::isDigit) }) {
                ms += base * 0.4
            }
        }

        return ms.toLong().coerceAtLeast(20L)
    }

    /**
     * Exclusive end index of the bolded onset for bionic reading:
     * roughly the first 45% of the word's letters, skipping leading punctuation.
     * Returns 0 when the token has no letters or digits (pure punctuation).
     */
    fun bionicPrefixEnd(word: String): Int {
        val first = word.indexOfFirst { it.isLetterOrDigit() }
        if (first == -1) return 0
        var last = word.length - 1
        while (last > first && !word[last].isLetterOrDigit()) last--
        val core = last - first + 1
        val bold = when {
            core <= 3 -> 1
            else -> (core * 0.45 + 0.5).toInt().coerceAtMost(core - 1)
        }
        return first + bold
    }

    /** Estimated minutes left from [fromToken] at the given speed. */
    fun minutesRemaining(totalTokens: Int, fromToken: Int, wpm: Int): Int {
        val remaining = (totalTokens - fromToken).coerceAtLeast(0)
        return (remaining + wpm - 1) / wpm.coerceAtLeast(1)
    }
}
