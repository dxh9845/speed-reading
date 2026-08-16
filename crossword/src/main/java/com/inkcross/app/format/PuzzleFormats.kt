package com.inkcross.app.format

import com.inkcross.app.model.Puzzle
import org.json.JSONException
import org.json.JSONObject

/** Raised when a file cannot be read as a crossword, with a message meant for the solver. */
class PuzzleFormatException(message: String, cause: Throwable? = null) :
    Exception(message, cause)

/**
 * Works out which crossword format a file is in and hands it to the right reader.
 *
 * The formats are told apart by content rather than by file extension, because puzzles
 * downloaded from a dataset often arrive with a generic or missing name.
 */
object PuzzleFormats {

    /** Formats offered in file pickers, as extensions. */
    val extensions = listOf("puz", "xd", "ipuz", "json", "txt")

    fun parse(bytes: ByteArray, name: String = ""): Puzzle {
        if (bytes.isEmpty()) throw PuzzleFormatException("The file is empty")

        if (PuzParser.looksLikePuz(bytes)) return PuzParser.parse(bytes, name)

        val text = decodeText(bytes)
        if (text.isBlank()) throw PuzzleFormatException("The file has no readable text")

        jsonRoot(text)?.let { root ->
            return when {
                IpuzParser.looksLikeIpuz(root) -> IpuzParser.parse(root, name)
                GridJsonParser.looksLikeGridJson(root) -> GridJsonParser.parse(root, name)
                else -> throw PuzzleFormatException(
                    "This JSON file is not a crossword this app recognises"
                )
            }
        }

        if (XdParser.looksLikeXd(text)) return XdParser.parse(text, name)

        throw PuzzleFormatException(
            "Unrecognised file. Import a .puz, .xd, .ipuz, or crossword .json file."
        )
    }

    /** Files are UTF-8 in practice; anything else is read as Latin-1 so it still opens. */
    private fun decodeText(bytes: ByteArray): String {
        val text = String(bytes, Charsets.UTF_8)
        val hasReplacementChars = text.contains('�')
        val decoded = if (hasReplacementChars) String(bytes, Charsets.ISO_8859_1) else text
        return decoded.removePrefix("﻿").trim()
    }

    /** Accepts plain JSON and the `ipuz(...)` callback wrapper some sites serve. */
    private fun jsonRoot(text: String): JSONObject? {
        val unwrapped = when {
            text.startsWith("{") -> text
            text.startsWith("ipuz(") && text.endsWith(")") ->
                text.removePrefix("ipuz(").removeSuffix(")")
            else -> return null
        }
        return try {
            JSONObject(unwrapped)
        } catch (error: JSONException) {
            throw PuzzleFormatException("The JSON file could not be read: ${error.message}", error)
        }
    }
}

/** Small helpers shared by the JSON readers. */
object JsonText {

    fun asString(value: Any?): String? = when {
        value == null || value === JSONObject.NULL -> null
        value is String -> value
        else -> value.toString()
    }

    /** Corpus clue text carries HTML entities and the odd tag; solvers want neither. */
    fun clean(text: String?): String {
        if (text.isNullOrEmpty()) return ""
        var result = text.replace(TAG, "")
        result = ENTITY.replace(result) { match ->
            val body = match.groupValues[1]
            when {
                body.startsWith("#x", ignoreCase = true) ->
                    body.drop(2).toIntOrNull(16)?.let { String(Character.toChars(it)) }
                        ?: match.value
                body.startsWith("#") ->
                    body.drop(1).toIntOrNull()?.let { String(Character.toChars(it)) } ?: match.value
                else -> NAMED_ENTITIES[body.lowercase()] ?: match.value
            }
        }
        return result.trim()
    }

    private val TAG = Regex("""</?(?:i|b|em|strong|span|br|p)\b[^>]*>""", RegexOption.IGNORE_CASE)
    private val ENTITY = Regex("""&([a-zA-Z]+|#\d+|#[xX][0-9a-fA-F]+);""")
    private val NAMED_ENTITIES = mapOf(
        "amp" to "&",
        "lt" to "<",
        "gt" to ">",
        "quot" to "\"",
        "apos" to "'",
        "nbsp" to " ",
        "mdash" to "—",
        "ndash" to "–",
        "hellip" to "…",
        "rsquo" to "’",
        "lsquo" to "‘",
        "ldquo" to "“",
        "rdquo" to "”",
    )
}
