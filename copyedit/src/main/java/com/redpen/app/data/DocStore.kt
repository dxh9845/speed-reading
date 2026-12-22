package com.redpen.app.data

import com.redpen.app.core.Edit
import com.redpen.app.core.LoadedDoc
import com.redpen.app.core.WriteMode
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** A document kept on the device with its unsent edits, so work survives a restart or no signal. */
@Serializable
data class SavedDoc(
    val doc: LoadedDoc,
    val edits: List<Edit> = emptyList(),
    val mode: WriteMode = WriteMode.SUGGEST,
    val openedAt: Long = 0,
)

class DocStore(private val dir: File) {
    // One at a time, so that an older save can never overwrite a newer one.
    @OptIn(ExperimentalCoroutinesApi::class)
    private val io = Dispatchers.IO.limitedParallelism(1)
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun save(saved: SavedDoc) = withContext(io) {
        dir.mkdirs()
        val temp = File(dir, "${saved.doc.id}.tmp")
        temp.writeText(json.encodeToString(saved))
        temp.renameTo(file(saved.doc.id))
        Unit
    }

    suspend fun load(id: String): SavedDoc? = withContext(io) { read(file(id)) }

    suspend fun all(): List<SavedDoc> = withContext(io) {
        dir.listFiles { f -> f.extension == "json" }.orEmpty().mapNotNull(::read).sortedByDescending { it.openedAt }
    }

    suspend fun delete(id: String) = withContext(io) {
        file(id).delete()
        Unit
    }

    private fun file(id: String) = File(dir, "$id.json")
    private fun read(f: File): SavedDoc? = runCatching { json.decodeFromString<SavedDoc>(f.readText()) }.getOrNull()
}
