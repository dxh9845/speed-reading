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
)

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
