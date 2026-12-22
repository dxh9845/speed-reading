package com.redpen.app.data

import java.net.URLEncoder
import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

data class DriveDoc(
    val id: String,
    val name: String,
    val modified: Instant?,
    /** Who owns it, when that is someone else. */
    val owner: String?,
    /** Whether edits or suggestions can be sent to it. */
    val writable: Boolean,
)

data class DrivePage(val docs: List<DriveDoc>, val next: String?)

fun interface DocFinder {
    /** Google Docs whose name matches, most recently used first. [page] continues an earlier result. */
    suspend fun find(name: String, page: String?): DrivePage
}

class DriveApi(private val http: GoogleHttp) : DocFinder {
    override suspend fun find(name: String, page: String?): DrivePage =
        parse(http.call(Access.FILE_NAMES, "GET", url(name, page)))

    companion object {
        fun url(name: String, page: String?): String {
            val escaped = name.trim().replace("\\", "\\\\").replace("'", "\\'")
            val q = "mimeType = 'application/vnd.google-apps.document' and trashed = false" +
                if (escaped.isEmpty()) "" else " and name contains '$escaped'"
            val params = listOfNotNull(
                "q" to q,
                "orderBy" to "recency desc",
                "pageSize" to "50",
                "supportsAllDrives" to "true",
                "includeItemsFromAllDrives" to "true",
                "fields" to "nextPageToken,files(id,name,modifiedTime,ownedByMe,owners(displayName)," +
                    "capabilities(canEdit,canComment))",
                page?.let { "pageToken" to it },
            )
            return "https://www.googleapis.com/drive/v3/files?" +
                params.joinToString("&") { (k, v) -> "$k=${URLEncoder.encode(v, "UTF-8")}" }
        }

        fun parse(json: String): DrivePage {
            val root = Json.parseToJsonElement(json).jsonObject
            fun JsonObject.str(key: String) = this[key]?.jsonPrimitive?.contentOrNull
            fun JsonObject.bool(key: String) = this[key]?.jsonPrimitive?.booleanOrNull
            val docs = root["files"]?.jsonArray.orEmpty().map { it.jsonObject }.mapNotNull { f ->
                val can = f["capabilities"]?.jsonObject
                DriveDoc(
                    id = f.str("id") ?: return@mapNotNull null,
                    name = f.str("name") ?: "Untitled document",
                    modified = f.str("modifiedTime")?.let { runCatching { Instant.parse(it) }.getOrNull() },
                    owner = if (f.bool("ownedByMe") == true) null
                    else f["owners"]?.jsonArray?.firstOrNull()?.jsonObject?.str("displayName"),
                    writable = can == null || can.bool("canEdit") == true || can.bool("canComment") == true,
                )
            }
            return DrivePage(docs, root.str("nextPageToken"))
        }
    }
}
