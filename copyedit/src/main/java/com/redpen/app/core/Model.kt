package com.redpen.app.core

import kotlinx.serialization.Serializable

/** Stands in for anything in a paragraph that is not text (image, footnote mark, chip). */
const val OBJECT_CHAR = '\uFFFC'

@Serializable
enum class SpanKind { BOLD, ITALIC, SUGGESTED_INSERT, SUGGESTED_DELETE }

@Serializable
data class Span(val start: Int, val end: Int, val kind: SpanKind)

/**
 * One paragraph of the document body. [text] lines up one-to-one with the Docs API's UTF-16
 * indices: character `i` of [text] is document index `docStart + i`.
 */
@Serializable
data class Para(
    val text: String,
    val docStart: Int,
    val style: String = "NORMAL_TEXT",
    val bullet: Boolean = false,
    val spans: List<Span> = emptyList(),
) {
    val isHeading: Boolean get() = style.startsWith("HEADING") || style == "TITLE"
}

@Serializable
data class DocTab(val id: String?, val title: String, val paras: List<Para>)

@Serializable
data class LoadedDoc(
    val id: String,
    val title: String,
    val revisionId: String?,
    val tabs: List<DocTab>,
)

@Serializable
enum class EditKind { DELETE, INSERT, REPLACE, COMMENT }

/**
 * A pending edit, held on the device until it is sent. It carries the text of the paragraph it was
 * made in so that it can be found again if the document changes in the meantime.
 */
@Serializable
data class Edit(
    val id: Long,
    val kind: EditKind,
    val tabId: String?,
    val para: Int,
    val start: Int,
    val end: Int,
    /** New text, or the comment. Empty for deletions. */
    val text: String = "",
    val paraText: String,
    /** Which of the identical paragraphs in the tab this is, and how many there were. */
    val occurrence: Int,
    val occurrences: Int,
    /** The paragraph changed in Google Docs, so this edit no longer has a safe position. */
    val conflict: Boolean = false,
) {
    val quoted: String get() = paraText.substring(start, end)

    /** A whole new paragraph after this one. */
    val addsBelow: Boolean
        get() = kind == EditKind.INSERT && start == paraText.length && text.startsWith("\n") && text.isNotBlank()

    /** A whole new paragraph before this one. */
    val addsAbove: Boolean
        get() = kind == EditKind.INSERT && !addsBelow && start == 0 && text.endsWith("\n") && text.isNotBlank()

    val addsParagraph: Boolean get() = addsBelow || addsAbove

    /** [text] without the line break that makes it a new paragraph. */
    val body: String
        get() = if (addsBelow) text.drop(1) else if (addsAbove) text.dropLast(1) else text

    /** This edit with different words, still a new paragraph if it was one. */
    fun withBody(body: String): Edit =
        copy(text = if (addsBelow) "\n$body" else if (addsAbove) "$body\n" else body)
}

@Serializable
enum class WriteMode { SUGGEST, EDIT }

fun DocTab.newEdit(
    id: Long,
    kind: EditKind,
    para: Int,
    start: Int,
    end: Int,
    text: String = "",
): Edit {
    val paraText = paras[para].text
    val same = paras.indices.filter { paras[it].text == paraText }
    return Edit(id, kind, this.id, para, start, end, text, paraText, same.indexOf(para), same.size)
}

/** Adds [text] as a paragraph of its own after paragraph [para], or before it. */
fun DocTab.newParagraph(id: Long, para: Int, before: Boolean, text: String): Edit {
    val here = paras[para]
    val next = paras.getOrNull(para + 1)
    // A new paragraph copies the style of the one it is split from. Under a heading, split from the
    // body text that follows instead. Paragraphs in different table cells are not adjacent.
    val adjacent = next != null && next.docStart == here.docStart + here.text.length + 1
    return when {
        before -> newEdit(id, EditKind.INSERT, para, 0, 0, "$text\n")
        here.isHeading && adjacent && next?.isHeading == false && next.text.isNotEmpty() ->
            newEdit(id, EditKind.INSERT, para + 1, 0, 0, "$text\n")
        else -> newEdit(id, EditKind.INSERT, para, here.text.length, here.text.length, "\n$text")
    }
}
