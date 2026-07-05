package com.speedreading.app.reader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TokenizerTest {

    @Test
    fun `tokenizes words with correct offsets into display text`() {
        val doc = Tokenizer.tokenize("Hello brave world.")
        assertEquals(listOf("Hello", "brave", "world."), doc.tokens.map { it.text })
        for (token in doc.tokens) {
            assertEquals(token.text, doc.displayText.substring(token.charStart, token.charEnd))
        }
    }

    @Test
    fun `collapses whitespace and hard-wrapped lines within a paragraph`() {
        val doc = Tokenizer.tokenize("one  two\tthree\nfour")
        assertEquals(listOf("one", "two", "three", "four"), doc.tokens.map { it.text })
        assertEquals(1, doc.paragraphs.size)
    }

    @Test
    fun `blank lines split paragraphs`() {
        val doc = Tokenizer.tokenize("First para here.\n\nSecond para.\n\n\nThird.")
        assertEquals(3, doc.paragraphs.size)
        assertTrue(doc.tokens[2].isParagraphEnd)
        assertFalse(doc.tokens[1].isParagraphEnd)
        // Display text separates paragraphs with a blank line.
        assertTrue(doc.displayText.contains("here.\n\nSecond"))
    }

    @Test
    fun `paragraph char offsets map into display text`() {
        val doc = Tokenizer.tokenize("Alpha beta.\n\nGamma delta epsilon.")
        for (paragraph in doc.paragraphs) {
            assertEquals(
                paragraph.text,
                doc.displayText.substring(
                    paragraph.charStart,
                    paragraph.charStart + paragraph.text.length,
                ),
            )
        }
    }

    @Test
    fun `sentence and clause boundaries are flagged`() {
        val doc = Tokenizer.tokenize("Wait, what? Yes! Sure: fine.")
        val byText = doc.tokens.associateBy { it.text }
        assertTrue(byText.getValue("Wait,").isClauseEnd)
        assertTrue(byText.getValue("what?").isSentenceEnd)
        assertTrue(byText.getValue("Yes!").isSentenceEnd)
        assertTrue(byText.getValue("Sure:").isClauseEnd)
        assertTrue(byText.getValue("fine.").isSentenceEnd)
        assertFalse(byText.getValue("Wait,").isSentenceEnd)
    }

    @Test
    fun `sentence end detected through closing quote`() {
        val doc = Tokenizer.tokenize("""He said "stop." Then left.""")
        val token = doc.tokens.first { it.text == "\"stop.\"" }
        assertTrue(token.isSentenceEnd)
    }

    @Test
    fun `empty and whitespace input produce no tokens`() {
        assertEquals(0, Tokenizer.tokenize("").tokens.size)
        assertEquals(0, Tokenizer.tokenize("  \n\n \t ").tokens.size)
    }

    @Test
    fun `chunking respects max size`() {
        val doc = Tokenizer.tokenize("one two three four five six")
        val chunks = Tokenizer.chunk(doc.tokens, 2)
        assertEquals(listOf(0..1, 2..3, 4..5), chunks)
    }

    @Test
    fun `chunking breaks at punctuation`() {
        val doc = Tokenizer.tokenize("one two, three four five. six")
        val chunks = Tokenizer.chunk(doc.tokens, 3)
        // "two," ends a clause, "five." ends a sentence.
        assertEquals(listOf(0..1, 2..4, 5..5), chunks)
    }

    @Test
    fun `chunk size one gives one token per chunk`() {
        val doc = Tokenizer.tokenize("a b c")
        assertEquals(3, Tokenizer.chunk(doc.tokens, 1).size)
    }

    @Test
    fun `chunkIndexForToken finds containing chunk`() {
        val chunks = listOf(0..1, 2..3, 4..5)
        assertEquals(0, Tokenizer.chunkIndexForToken(chunks, 0))
        assertEquals(1, Tokenizer.chunkIndexForToken(chunks, 3))
        assertEquals(2, Tokenizer.chunkIndexForToken(chunks, 5))
        assertEquals(2, Tokenizer.chunkIndexForToken(chunks, 99))
    }

    @Test
    fun `paragraphIndexForToken binary search`() {
        val doc = Tokenizer.tokenize("One two.\n\nThree four five.\n\nSix.")
        assertEquals(0, Tokenizer.paragraphIndexForToken(doc.paragraphs, 0))
        assertEquals(0, Tokenizer.paragraphIndexForToken(doc.paragraphs, 1))
        assertEquals(1, Tokenizer.paragraphIndexForToken(doc.paragraphs, 3))
        assertEquals(2, Tokenizer.paragraphIndexForToken(doc.paragraphs, 5))
    }
}
