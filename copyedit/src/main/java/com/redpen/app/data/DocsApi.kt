package com.redpen.app.data

import com.redpen.app.core.DocParser
import com.redpen.app.core.LoadedDoc
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** The connection dropped after a write was sent, so it may or may not have been applied. */
class UncertainWriteException : Exception()

class DocsApi(private val auth: GoogleAuth) {
    suspend fun load(id: String): LoadedDoc {
        // Indices are only valid for writing when suggestions are shown inline.
        val query = "includeTabsContent=true&suggestionsViewMode=SUGGESTIONS_INLINE"
        val json = call("GET", "$BASE/$id?$query", null)
        return withContext(Dispatchers.Default) { DocParser.parse(json) }
    }

    /** Applies the batch. Returns false if Docs reported that the comments could not be saved. */
    suspend fun update(id: String, body: JsonObject): Boolean {
        val reply = Json.parseToJsonElement(call("POST", "$BASE/$id:batchUpdate", body.toString())).jsonObject
        return reply["commentUpdateState"]?.jsonPrimitive?.contentOrNull != "ALL_FAILED_UNKNOWN_REASON"
    }

    private suspend fun call(method: String, url: String, body: String?): String {
        val token = auth.token()
        return try {
            request(method, url, body, token)
        } catch (e: UserFacingException) {
            if (e.status != 401) throw e
            // Play services can hand out a cached token that has since expired.
            auth.invalidate(token)
            request(method, url, body, auth.token())
        }
    }

    private suspend fun request(method: String, url: String, body: String?, token: String): String =
        withContext(Dispatchers.IO) {
            val connection = URL(url).openConnection() as HttpURLConnection
            try {
                connection.requestMethod = method
                connection.connectTimeout = 15_000
                connection.readTimeout = 60_000
                connection.setRequestProperty("Authorization", "Bearer $token")
                if (body != null) {
                    connection.doOutput = true
                    connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
                connection.connect()
                try {
                    if (body != null) connection.outputStream.use { it.write(body.toByteArray()) }
                    val status = connection.responseCode
                    if (status in 200..299) return@withContext connection.inputStream.bufferedReader().readText()
                    val error = connection.errorStream?.bufferedReader()?.readText().orEmpty()
                    throw UserFacingException(explain(status, error), status)
                } catch (e: IOException) {
                    throw if (body != null) UncertainWriteException() else e
                }
            } finally {
                connection.disconnect()
            }
        }

    private fun explain(status: Int, body: String): String {
        val detail = runCatching {
            Json.parseToJsonElement(body).jsonObject["error"]!!.jsonObject["message"]!!.jsonPrimitive.content
        }.getOrNull()
        return when (status) {
            403 -> "Google refused access. You need permission to edit or suggest in this document." +
                detail?.let { "\n\n$it" }.orEmpty()
            404 -> "Document not found. Check the link and that this Google account can open it."
            429 -> "Google is limiting requests. Wait a minute and try again."
            else -> "Google Docs error $status." + detail?.let { "\n\n$it" }.orEmpty()
        }
    }

    private companion object {
        const val BASE = "https://docs.googleapis.com/v1/documents"
    }
}
