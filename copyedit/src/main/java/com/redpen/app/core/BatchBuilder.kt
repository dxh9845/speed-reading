package com.redpen.app.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** Builds the `documents.batchUpdate` body for a set of pending edits. */
object BatchBuilder {
    /**
     * Requests in a batch run in order, each seeing the result of the one before. Comments go first
     * because they move nothing; text edits then run from the end of the document to the start, so
     * no edit shifts the position of one still to come.
     */
    fun build(doc: LoadedDoc, edits: List<Edit>, mode: WriteMode): JsonObject {
        require(edits.none { it.conflict }) { "Conflicting edits cannot be sent" }
        val (comments, changes) = edits.partition { it.kind == EditKind.COMMENT }
        val ordered = changes.sortedWith(
            compareByDescending<Edit> { doc.docStart(it) }
                // At the same position, an insertion belongs before the edited range, so it runs last.
                .thenBy { it.kind == EditKind.INSERT }
                .thenByDescending { it.id }
        )
        return buildJsonObject {
            put("requests", requests(doc, comments, ordered))
            putJsonObject("writeControl") {
                doc.revisionId?.let { put("requiredRevisionId", it) }
                put("writeMode", mode.name)
            }
        }
    }

    private fun requests(doc: LoadedDoc, comments: List<Edit>, changes: List<Edit>): JsonArray =
        buildJsonArray {
            for (c in comments) add(buildJsonObject {
                putJsonObject("insertComment") {
                    put("content", c.text)
                    range(doc, c)
                }
            })
            for (e in changes) {
                val start = doc.docStart(e)
                val end = start + (e.end - e.start)
                if (e.kind != EditKind.DELETE) add(buildJsonObject {
                    putJsonObject("insertText") {
                        // A replacement goes in after the old text and so takes on its style.
                        putJsonObject("location") {
                            put("index", end)
                            e.tabId?.let { put("tabId", it) }
                        }
                        put("text", e.text)
                    }
                })
                if (e.kind != EditKind.INSERT) add(buildJsonObject {
                    putJsonObject("deleteContentRange") { range(doc, e) }
                })
            }
        }

    private fun JsonObjectBuilder.range(doc: LoadedDoc, e: Edit) {
        val start = doc.docStart(e)
        putJsonObject("range") {
            put("startIndex", start)
            put("endIndex", start + (e.end - e.start))
            e.tabId?.let { put("tabId", it) }
        }
    }

    private fun LoadedDoc.docStart(e: Edit): Int =
        tabs.first { it.id == e.tabId }.paras[e.para].docStart + e.start
}
