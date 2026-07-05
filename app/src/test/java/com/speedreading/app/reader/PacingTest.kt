package com.speedreading.app.reader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PacingTest {

    private fun token(
        text: String,
        sentenceEnd: Boolean = false,
        clauseEnd: Boolean = false,
        paragraphEnd: Boolean = false,
    ) = Token(
        text = text,
        charStart = 0,
        charEnd = text.length,
        isSentenceEnd = sentenceEnd,
        isClauseEnd = clauseEnd,
        isParagraphEnd = paragraphEnd,
    )

    @Test
    fun `orp index follows word length`() {
        assertEquals(0, Pacing.orpIndex("a"))
        assertEquals(1, Pacing.orpIndex("the"))
        assertEquals(1, Pacing.orpIndex("world"))
        assertEquals(2, Pacing.orpIndex("reading"))
        assertEquals(3, Pacing.orpIndex("comprehension"))
        assertEquals(4, Pacing.orpIndex("incomprehensibilities"))
    }

    @Test
    fun `base delay matches wpm`() {
        val delay = Pacing.chunkDelayMs(listOf(token("word")), wpm = 300, smartPacing = false)
        assertEquals(200L, delay)
    }

    @Test
    fun `multi-word chunks scale with token count`() {
        val chunk = listOf(token("one"), token("two"))
        assertEquals(400L, Pacing.chunkDelayMs(chunk, wpm = 300, smartPacing = false))
    }

    @Test
    fun `smart pacing slows down at sentence ends`() {
        val plain = Pacing.chunkDelayMs(listOf(token("word")), 300, smartPacing = true)
        val sentence =
            Pacing.chunkDelayMs(listOf(token("word.", sentenceEnd = true)), 300, smartPacing = true)
        assertTrue(sentence > plain)
    }

    @Test
    fun `paragraph pause is longest`() {
        val sentence =
            Pacing.chunkDelayMs(listOf(token("end.", sentenceEnd = true)), 300, smartPacing = true)
        val paragraph = Pacing.chunkDelayMs(
            listOf(token("end.", sentenceEnd = true, paragraphEnd = true)),
            300,
            smartPacing = true,
        )
        assertTrue(paragraph > sentence)
    }

    @Test
    fun `long words and numbers get extra time`() {
        val short = Pacing.chunkDelayMs(listOf(token("cat")), 300, smartPacing = true)
        val long = Pacing.chunkDelayMs(listOf(token("extraordinarily")), 300, smartPacing = true)
        val numeric = Pacing.chunkDelayMs(listOf(token("1,234")), 300, smartPacing = true)
        assertTrue(long > short)
        assertTrue(numeric > short)
    }

    @Test
    fun `delay never drops below floor`() {
        val delay = Pacing.chunkDelayMs(listOf(token("a")), wpm = 100_000, smartPacing = false)
        assertTrue(delay >= 20L)
    }

    @Test
    fun `bionic prefix bolds roughly the first half`() {
        assertEquals(1, Pacing.bionicPrefixEnd("a"))
        assertEquals(1, Pacing.bionicPrefixEnd("the"))
        assertEquals(2, Pacing.bionicPrefixEnd("word.."))
        assertEquals(2, Pacing.bionicPrefixEnd("hello"))
        assertEquals(3, Pacing.bionicPrefixEnd("reading"))
        // Leading punctuation is skipped.
        assertEquals(2, Pacing.bionicPrefixEnd("(the"))
        // Pure punctuation has nothing to bold.
        assertEquals(0, Pacing.bionicPrefixEnd("—"))
    }

    @Test
    fun `minutes remaining rounds up`() {
        assertEquals(1, Pacing.minutesRemaining(totalTokens = 300, fromToken = 250, wpm = 300))
        assertEquals(2, Pacing.minutesRemaining(totalTokens = 700, fromToken = 100, wpm = 300))
        assertEquals(0, Pacing.minutesRemaining(totalTokens = 100, fromToken = 100, wpm = 300))
    }
}
