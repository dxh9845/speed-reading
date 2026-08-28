package com.inkcross.app.net

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** A fetched file: its bytes and a name worth showing to the solver. */
data class FetchedFile(val bytes: ByteArray, val name: String) {
    // Data classes compare arrays by reference; the name and size are what callers care about.
    override fun equals(other: Any?): Boolean =
        other is FetchedFile && other.name == name && other.bytes.size == bytes.size

    override fun hashCode(): Int = 31 * name.hashCode() + bytes.size
}

/**
 * Reads puzzle files from wherever the solver got them: a file picked on the device, or a
 * link to a puzzle in an online dataset.
 */
class PuzzleFetcher(private val context: Context) {

    suspend fun readUri(uri: Uri): FetchedFile = withContext(Dispatchers.IO) {
        val bytes = context.contentResolver.openInputStream(uri)?.use { stream ->
            stream.readBoundedBytes()
        } ?: throw IOException("That file could not be opened")
        FetchedFile(bytes, displayName(uri))
    }

    suspend fun readUrl(url: String): FetchedFile = withContext(Dispatchers.IO) {
        val normalized = if (url.startsWith("http", ignoreCase = true)) url else "https://$url"
        val connection = (URL(normalized).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 20_000
            instanceFollowRedirects = true
            setRequestProperty("Accept", "*/*")
            setRequestProperty("User-Agent", USER_AGENT)
        }
        try {
            val status = connection.responseCode
            if (status !in 200..299) {
                throw IOException("The server answered $status ${connection.responseMessage}")
            }
            val bytes = connection.inputStream.use { it.readBoundedBytes() }
            FetchedFile(bytes, normalized.substringAfterLast('/').substringBefore('?'))
        } finally {
            connection.disconnect()
        }
    }

    suspend fun readAsset(path: String): FetchedFile = withContext(Dispatchers.IO) {
        val bytes = context.assets.open(path).use { it.readBoundedBytes() }
        FetchedFile(bytes, path.substringAfterLast('/'))
    }

    private fun displayName(uri: Uri): String {
        context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (column >= 0 && cursor.moveToFirst()) return cursor.getString(column)
        }
        return uri.lastPathSegment ?: "puzzle"
    }

    /** Puzzle files are tiny; anything much larger is not one, so stop rather than fill memory. */
    private fun java.io.InputStream.readBoundedBytes(): ByteArray {
        val buffer = java.io.ByteArrayOutputStream()
        val chunk = ByteArray(16 * 1024)
        while (true) {
            val read = read(chunk)
            if (read < 0) break
            buffer.write(chunk, 0, read)
            if (buffer.size() > MAX_BYTES) {
                throw IOException("That file is too large to be a crossword")
            }
        }
        return buffer.toByteArray()
    }

    private companion object {
        const val MAX_BYTES = 8 * 1024 * 1024
        const val USER_AGENT = "InkCross/1.0 (Android crossword app)"
    }
}
