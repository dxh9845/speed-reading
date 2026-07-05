package com.speedreading.app.reader

/**
 * A single word of the document, with its position in the normalized
 * display text and the boundary flags used for smart pacing and chunking.
 */
data class Token(
    val text: String,
    val charStart: Int,
    val charEnd: Int,
    val isSentenceEnd: Boolean,
    val isClauseEnd: Boolean,
    val isParagraphEnd: Boolean,
)

/** A paragraph of the normalized display text, mapped back to its tokens. */
data class Paragraph(
    val text: String,
    val charStart: Int,
    val tokenRange: IntRange,
)

data class TokenizedDocument(
    val displayText: String,
    val tokens: List<Token>,
    val paragraphs: List<Paragraph>,
)

object Tokenizer {

    // Trailing punctuation may be wrapped in closing quotes/brackets, e.g. word.")
    private val SENTENCE_END = Regex("""[.!?…]["'）)\]»”’]*$""")
    private val CLAUSE_END = Regex("""[,;:—–]["'）)\]»”’]*$""")
    private val WHITESPACE = Regex("""\s+""")
    private val PARAGRAPH_BREAK = Regex("""\n\s*\n""")

    /**
     * Normalizes raw text (from a PDF, file, or the clipboard) into a clean
     * display string and a token stream whose char offsets index into it.
     * Paragraphs are separated by a blank line in the display text.
     */
    fun tokenize(raw: String): TokenizedDocument {
        val paragraphTexts = raw
            .replace("\r\n", "\n")
            .replace('\r', '\n')
            .split(PARAGRAPH_BREAK)
            .map { it.replace('\n', ' ').replace(WHITESPACE, " ").trim() }
            .filter { it.isNotEmpty() }

        val display = StringBuilder()
        val tokens = mutableListOf<Token>()
        val paragraphs = mutableListOf<Paragraph>()

        for (paragraphText in paragraphTexts) {
            if (display.isNotEmpty()) display.append("\n\n")
            val paragraphCharStart = display.length
            val firstToken = tokens.size
            val words = paragraphText.split(' ').filter { it.isNotEmpty() }

            words.forEachIndexed { index, word ->
                if (index > 0) display.append(' ')
                val start = display.length
                display.append(word)
                val isParagraphEnd = index == words.lastIndex
                tokens += Token(
                    text = word,
                    charStart = start,
                    charEnd = display.length,
                    isSentenceEnd = isParagraphEnd || SENTENCE_END.containsMatchIn(word),
                    isClauseEnd = CLAUSE_END.containsMatchIn(word),
                    isParagraphEnd = isParagraphEnd,
                )
            }

            if (tokens.size > firstToken) {
                paragraphs += Paragraph(
                    text = paragraphText,
                    charStart = paragraphCharStart,
                    tokenRange = firstToken until tokens.size,
                )
            }
        }

        return TokenizedDocument(display.toString(), tokens, paragraphs)
    }

    /**
     * Groups tokens into display chunks of at most [chunkSize] words.
     * Chunks never span a clause, sentence, or paragraph boundary, so pauses
     * always land where the punctuation is.
     */
    fun chunk(tokens: List<Token>, chunkSize: Int): List<IntRange> {
        if (tokens.isEmpty()) return emptyList()
        val size = chunkSize.coerceAtLeast(1)
        val ranges = mutableListOf<IntRange>()
        var start = 0
        for (i in tokens.indices) {
            val token = tokens[i]
            val boundary = token.isSentenceEnd || token.isClauseEnd || token.isParagraphEnd
            if (boundary || i - start + 1 >= size || i == tokens.lastIndex) {
                ranges += start..i
                start = i + 1
            }
        }
        return ranges
    }

    /** Index of the chunk containing [tokenIndex], for keeping position across re-chunks. */
    fun chunkIndexForToken(chunks: List<IntRange>, tokenIndex: Int): Int {
        if (chunks.isEmpty()) return 0
        val index = chunks.indexOfFirst { tokenIndex in it }
        return if (index >= 0) index else chunks.lastIndex
    }

    /** Binary search for the paragraph containing [tokenIndex]. */
    fun paragraphIndexForToken(paragraphs: List<Paragraph>, tokenIndex: Int): Int {
        var low = 0
        var high = paragraphs.lastIndex
        while (low <= high) {
            val mid = (low + high) / 2
            val range = paragraphs[mid].tokenRange
            when {
                tokenIndex < range.first -> high = mid - 1
                tokenIndex > range.last -> low = mid + 1
                else -> return mid
            }
        }
        return 0
    }
}
