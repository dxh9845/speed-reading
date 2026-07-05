package com.speedreading.app.reader

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.speedreading.app.data.ReaderSettings
import com.speedreading.app.data.SettingsRepository
import com.speedreading.app.pdf.DocumentLoader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class DocumentState(
    val id: Long,
    val title: String,
    val displayText: String,
    val tokens: List<Token>,
    val paragraphs: List<Paragraph>,
    val chunks: List<IntRange>,
)

class ReaderViewModel(application: Application) : AndroidViewModel(application) {

    private val settingsRepository = SettingsRepository(application)

    private val _settings = MutableStateFlow(ReaderSettings())
    val settings: StateFlow<ReaderSettings> = _settings.asStateFlow()

    private val _document = MutableStateFlow<DocumentState?>(null)
    val document: StateFlow<DocumentState?> = _document.asStateFlow()

    private val _chunkIndex = MutableStateFlow(0)
    val chunkIndex: StateFlow<Int> = _chunkIndex.asStateFlow()

    private val _isPlaying = MutableStateFlow(false)
    val isPlaying: StateFlow<Boolean> = _isPlaying.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    private var playbackJob: Job? = null

    init {
        viewModelScope.launch {
            settingsRepository.settings.collect { loaded ->
                val previous = _settings.value
                _settings.value = loaded
                if (loaded.chunkSize != previous.chunkSize) {
                    rechunk(loaded.chunkSize)
                }
            }
        }
    }

    // --- Document loading ---

    fun loadPdf(uri: Uri) = loadDocument {
        val context = getApplication<Application>()
        val title = DocumentLoader.displayName(context, uri) ?: "PDF document"
        title to DocumentLoader.extractPdfText(context, uri)
    }

    fun loadTextFile(uri: Uri) = loadDocument {
        val context = getApplication<Application>()
        val title = DocumentLoader.displayName(context, uri) ?: "Text document"
        title to DocumentLoader.readTextFile(context, uri)
    }

    fun loadPastedText(title: String, text: String) = loadDocument {
        val cleanTitle = title.trim().ifEmpty {
            text.trim().take(40).substringBefore('\n').ifEmpty { "Pasted text" }
        }
        cleanTitle to text
    }

    private fun loadDocument(read: suspend () -> Pair<String, String>) {
        pause()
        viewModelScope.launch {
            _isLoading.value = true
            _error.value = null
            try {
                val (title, raw) = withContext(Dispatchers.IO) { read() }
                val tokenized = withContext(Dispatchers.Default) { Tokenizer.tokenize(raw) }
                if (tokenized.tokens.isEmpty()) {
                    _error.value =
                        "No readable text found. Scanned/image-only PDFs need OCR first."
                    return@launch
                }
                _document.value = DocumentState(
                    id = System.nanoTime(),
                    title = title,
                    displayText = tokenized.displayText,
                    tokens = tokenized.tokens,
                    paragraphs = tokenized.paragraphs,
                    chunks = Tokenizer.chunk(tokenized.tokens, _settings.value.chunkSize),
                )
                _chunkIndex.value = 0
            } catch (e: Exception) {
                _error.value = e.message ?: "Could not read the document."
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun dismissError() {
        _error.value = null
    }

    // --- Playback ---

    fun togglePlay() {
        if (_isPlaying.value) pause() else play()
    }

    fun pause() {
        playbackJob?.cancel()
        playbackJob = null
        _isPlaying.value = false
    }

    private fun play() {
        val doc = _document.value ?: return
        if (doc.chunks.isEmpty()) return
        if (_chunkIndex.value >= doc.chunks.lastIndex) {
            // Finished: play again from the top.
            _chunkIndex.value = 0
        }
        playbackJob?.cancel()
        playbackJob = viewModelScope.launch {
            _isPlaying.value = true
            try {
                while (isActive) {
                    val current = _document.value ?: break
                    val range = current.chunks.getOrNull(_chunkIndex.value) ?: break
                    val chunkTokens = current.tokens.subList(range.first, range.last + 1)
                    val currentSettings = _settings.value
                    delay(
                        Pacing.chunkDelayMs(
                            chunkTokens,
                            currentSettings.wpm,
                            currentSettings.smartPacing,
                        )
                    )
                    if (_chunkIndex.value >= current.chunks.lastIndex) break
                    _chunkIndex.value += 1
                }
            } finally {
                _isPlaying.value = false
            }
        }
    }

    fun seekToChunk(index: Int) {
        val doc = _document.value ?: return
        _chunkIndex.value = index.coerceIn(0, (doc.chunks.size - 1).coerceAtLeast(0))
    }

    fun seekToToken(tokenIndex: Int) {
        val doc = _document.value ?: return
        _chunkIndex.value = Tokenizer.chunkIndexForToken(doc.chunks, tokenIndex)
    }

    fun restart() = seekToChunk(0)

    /** Jump to the start of the previous/next sentence. */
    fun skipSentence(forward: Boolean) {
        val doc = _document.value ?: return
        val chunks = doc.chunks
        if (chunks.isEmpty()) return
        val current = _chunkIndex.value
        if (forward) {
            for (i in current until chunks.size) {
                if (doc.tokens[chunks[i].last].isSentenceEnd && i + 1 < chunks.size) {
                    _chunkIndex.value = i + 1
                    return
                }
            }
            _chunkIndex.value = chunks.lastIndex
        } else {
            // Walk back past the current sentence start, then to the one before it.
            var sentenceStarts = 0
            for (i in current - 1 downTo 0) {
                if (doc.tokens[chunks[i].last].isSentenceEnd) {
                    sentenceStarts++
                    if (sentenceStarts == 2) {
                        _chunkIndex.value = i + 1
                        return
                    }
                }
            }
            _chunkIndex.value = 0
        }
    }

    // --- Settings ---

    fun updateSettings(transform: (ReaderSettings) -> ReaderSettings) {
        val updated = transform(_settings.value).let {
            it.copy(
                wpm = it.wpm.coerceIn(ReaderSettings.MIN_WPM, ReaderSettings.MAX_WPM),
                chunkSize = it.chunkSize.coerceIn(1, ReaderSettings.MAX_CHUNK),
                fontScale = it.fontScale.coerceIn(
                    ReaderSettings.MIN_FONT_SCALE,
                    ReaderSettings.MAX_FONT_SCALE,
                ),
            )
        }
        val previous = _settings.value
        _settings.value = updated
        if (updated.chunkSize != previous.chunkSize) {
            rechunk(updated.chunkSize)
        }
        viewModelScope.launch { settingsRepository.save(updated) }
    }

    private fun rechunk(chunkSize: Int) {
        val doc = _document.value ?: return
        val anchorToken = doc.chunks.getOrNull(_chunkIndex.value)?.first ?: 0
        val chunks = Tokenizer.chunk(doc.tokens, chunkSize)
        _document.value = doc.copy(chunks = chunks)
        _chunkIndex.value = Tokenizer.chunkIndexForToken(chunks, anchorToken)
    }
}
