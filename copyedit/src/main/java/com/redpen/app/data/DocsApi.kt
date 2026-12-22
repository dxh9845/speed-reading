package com.redpen.app.data

import com.redpen.app.core.DocParser
import com.redpen.app.core.LoadedDoc
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class DocsApi(private val http: GoogleHttp) {
    suspend fun load(id: String): LoadedDoc {
        // Indices are only valid for writing when suggestions are shown inline.
        val query = "includeTabsContent=true&suggestionsViewMode=SUGGESTIONS_INLINE"
        val json = call("GET", "$BASE/$id?$query")
        return withContext(Dispatchers.Default) { DocParser.parse(json) }
    }

    /** Applies the batch. Returns false if Docs reported that the comments could not be saved. */
    suspend fun update(id: String, body: JsonObject): Boolean {
        val reply = Json.parseToJsonElement(call("POST", "$BASE/$id:batchUpdate", body.toString())).jsonObject
        return reply["commentUpdateState"]?.jsonPrimitive?.contentOrNull != "ALL_FAILED_UNKNOWN_REASON"
    }

    private suspend fun call(method: String, url: String, body: String? = null): String =
        try {
            http.call(Access.DOCUMENTS, method, url, body)
        } catch (e: UserFacingException) {
            throw when (e.status) {
                403 -> UserFacingException("You need permission to edit or suggest in this document.\n\n${e.message}", 403)
                404 -> UserFacingException("Document not found. Check the link and that this Google account can open it.", 404)
                else -> e
            }
        }

    private companion object {
        const val BASE = "https://docs.googleapis.com/v1/documents"
    }
}
