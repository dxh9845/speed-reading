package com.inkcross.app.net

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** An open dataset of crosswords, addressed as a folder in a public GitHub repository. */
data class DatasetSource(
    val name: String,
    val description: String,
    val license: String,
    val owner: String,
    val repo: String,
    val path: String = "",
    val branch: String = "",
) {
    val label: String get() = "$owner/$repo"
}

/** One row in a dataset listing: either a folder to open or a puzzle to import. */
data class DatasetEntry(
    val name: String,
    val path: String,
    val isDirectory: Boolean,
    val downloadUrl: String?,
    val sizeBytes: Long = 0,
)

/**
 * Browses crossword datasets published on GitHub.
 *
 * Corpora are usually laid out as folders of puzzle files — by year, by publication — so
 * the app walks the repository through GitHub's contents API and imports the file the
 * solver picks. Any public repository of `.puz`, `.xd`, `.ipuz` or crossword `.json` files
 * can be used this way, not just the ones listed in [DatasetCatalog].
 */
class DatasetBrowser {

    suspend fun list(source: DatasetSource, path: String = source.path): List<DatasetEntry> =
        withContext(Dispatchers.IO) {
            val encodedPath = path.split('/')
                .filter { it.isNotEmpty() }
                .joinToString("/") { URLEncoder.encode(it, "UTF-8").replace("+", "%20") }
            val branch = if (source.branch.isBlank()) "" else "?ref=${source.branch}"
            val url = "https://api.github.com/repos/${source.owner}/${source.repo}" +
                "/contents/$encodedPath$branch"

            val body = get(url)
            val entries = when {
                body.startsWith("[") -> readListing(JSONArray(body))
                // A path that points straight at a file comes back as a single object.
                body.startsWith("{") -> readListing(JSONArray().put(JSONObject(body)))
                else -> emptyList()
            }
            entries
                .filter { it.isDirectory || isPuzzleFile(it.name) }
                .sortedWith(compareBy({ !it.isDirectory }, { it.name }))
        }

    private fun readListing(array: JSONArray): List<DatasetEntry> =
        (0 until array.length()).mapNotNull { index ->
            val item = array.optJSONObject(index) ?: return@mapNotNull null
            DatasetEntry(
                name = item.optString("name"),
                path = item.optString("path"),
                isDirectory = item.optString("type") == "dir",
                downloadUrl = item.optString("download_url").takeIf { it.isNotBlank() },
                sizeBytes = item.optLong("size"),
            )
        }

    private fun get(url: String): String {
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 20_000
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("User-Agent", "InkCross/1.0 (Android crossword app)")
        }
        try {
            val status = connection.responseCode
            if (status == 403 || status == 429) {
                throw IOException(
                    "GitHub is rate-limiting anonymous requests right now. Try again shortly, " +
                        "or import the puzzle file directly with a link."
                )
            }
            if (status == 404) throw IOException("That dataset folder does not exist")
            if (status !in 200..299) throw IOException("GitHub answered $status")
            return connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
        } finally {
            connection.disconnect()
        }
    }

    private fun isPuzzleFile(name: String): Boolean {
        val extension = name.substringAfterLast('.', "").lowercase()
        return extension in setOf("puz", "xd", "ipuz", "json")
    }
}

/**
 * Datasets offered as starting points.
 *
 * The xd project publishes both the text format this app reads and a large corpus of
 * puzzles converted into it; its repository is where the format and its tooling live.
 * Solvers can point the browser at any other public repository from the same screen.
 */
object DatasetCatalog {

    val sources = listOf(
        DatasetSource(
            name = "xd crossword corpus",
            description = "The xd project: the open .xd puzzle format, its tools and data.",
            license = "Corpus published under CC BY-SA · see the repository",
            owner = "century-arcade",
            repo = "xd",
        ),
    )

    /** Accepts `owner/repo`, `owner/repo/path`, or a full github.com URL. */
    fun parseSource(input: String): DatasetSource? {
        val trimmed = input.trim()
            .removePrefix("https://")
            .removePrefix("http://")
            .removePrefix("www.")
            .removePrefix("github.com/")
            .trim('/')
        if (trimmed.isEmpty()) return null

        val parts = trimmed.split('/').filter { it.isNotEmpty() }
        if (parts.size < 2) return null

        // github.com URLs for a folder read owner/repo/tree/<branch>/<path>.
        val isTreeUrl = parts.size > 3 && (parts[2] == "tree" || parts[2] == "blob")
        val branch = if (isTreeUrl) parts[3] else ""
        val path = when {
            isTreeUrl -> parts.drop(4).joinToString("/")
            parts.size > 2 -> parts.drop(2).joinToString("/")
            else -> ""
        }
        return DatasetSource(
            name = "${parts[0]}/${parts[1]}",
            description = "Custom dataset",
            license = "",
            owner = parts[0],
            repo = parts[1],
            path = path,
            branch = branch,
        )
    }
}
