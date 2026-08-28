package com.inkcross.app.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.inkcross.app.data.PuzzleStore
import com.inkcross.app.data.PuzzleSummary
import com.inkcross.app.format.PuzzleFormatException
import com.inkcross.app.net.DatasetBrowser
import com.inkcross.app.net.DatasetCatalog
import com.inkcross.app.net.DatasetEntry
import com.inkcross.app.net.DatasetSource
import com.inkcross.app.net.PuzzleFetcher
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Where the dataset browser currently is, and what it found there. */
data class BrowserState(
    val source: DatasetSource? = null,
    val path: String = "",
    val entries: List<DatasetEntry> = emptyList(),
    val loading: Boolean = false,
    val error: String? = null,
)

/** The puzzle library: what is saved, and every way of adding to it. */
class LibraryViewModel(application: Application) : AndroidViewModel(application) {

    private val store = PuzzleStore(application)
    private val fetcher = PuzzleFetcher(application)
    private val browser = DatasetBrowser()

    private val _puzzles = MutableStateFlow<List<PuzzleSummary>>(emptyList())
    val puzzles: StateFlow<List<PuzzleSummary>> = _puzzles.asStateFlow()

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    /** Set when an import finishes, so the app can open the puzzle straight away. */
    private val _openPuzzleId = MutableStateFlow<String?>(null)
    val openPuzzleId: StateFlow<String?> = _openPuzzleId.asStateFlow()

    private val _browser = MutableStateFlow(BrowserState())
    val browserState: StateFlow<BrowserState> = _browser.asStateFlow()

    val datasets: List<DatasetSource> = DatasetCatalog.sources

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch { _puzzles.value = store.list() }
    }

    fun importFromFile(uri: Uri) = importing {
        val file = fetcher.readUri(uri)
        store.import(file.bytes, file.name)
    }

    fun importFromUrl(url: String) = importing {
        if (url.isBlank()) throw PuzzleFormatException("Enter a link to a puzzle file")
        val file = fetcher.readUrl(url)
        store.import(file.bytes, file.name)
    }

    fun importSample(assetPath: String) = importing {
        val file = fetcher.readAsset(assetPath)
        store.import(file.bytes, file.name)
    }

    fun importDatasetEntry(entry: DatasetEntry) = importing {
        val url = entry.downloadUrl
            ?: throw PuzzleFormatException("That dataset file has no download link")
        val file = fetcher.readUrl(url)
        store.import(file.bytes, entry.name.ifBlank { file.name })
    }

    fun delete(id: String) {
        viewModelScope.launch {
            store.delete(id)
            refresh()
        }
    }

    fun dismissMessage() {
        _message.value = null
    }

    fun consumeOpenRequest() {
        _openPuzzleId.value = null
    }

    // ------------------------------------------------------------------- dataset browsing

    fun openDataset(source: DatasetSource) {
        _browser.value = BrowserState(source = source, path = source.path, loading = true)
        loadBrowserPath(source, source.path)
    }

    fun openDatasetPath(path: String) {
        val source = _browser.value.source ?: return
        _browser.value = _browser.value.copy(path = path, loading = true, error = null)
        loadBrowserPath(source, path)
    }

    /** Steps back up one folder; returns false when already at the top of the dataset. */
    fun browserUp(): Boolean {
        val current = _browser.value
        val source = current.source ?: return false
        if (current.path.isEmpty() || current.path == source.path) return false
        openDatasetPath(current.path.substringBeforeLast('/', ""))
        return true
    }

    fun closeDataset() {
        _browser.value = BrowserState()
    }

    fun openCustomDataset(input: String) {
        val source = DatasetCatalog.parseSource(input)
        if (source == null) {
            _message.value = "Enter a dataset as owner/repo, or paste a GitHub folder link"
            return
        }
        openDataset(source)
    }

    private fun loadBrowserPath(source: DatasetSource, path: String) {
        viewModelScope.launch {
            try {
                val entries = browser.list(source, path)
                _browser.value = _browser.value.copy(
                    entries = entries,
                    loading = false,
                    error = if (entries.isEmpty()) "No puzzle files in this folder" else null,
                )
            } catch (error: Exception) {
                _browser.value = _browser.value.copy(
                    entries = emptyList(),
                    loading = false,
                    error = error.message ?: "That dataset could not be read",
                )
            }
        }
    }

    private fun importing(block: suspend () -> String) {
        viewModelScope.launch {
            _busy.value = true
            try {
                val id = block()
                _openPuzzleId.value = id
                refresh()
            } catch (error: PuzzleFormatException) {
                _message.value = error.message
            } catch (error: Exception) {
                _message.value = error.message ?: "That puzzle could not be imported"
            } finally {
                _busy.value = false
            }
        }
    }
}
