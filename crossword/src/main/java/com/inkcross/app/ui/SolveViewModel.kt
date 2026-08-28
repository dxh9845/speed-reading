package com.inkcross.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.inkcross.app.data.PuzzleStore
import com.inkcross.app.data.Settings
import com.inkcross.app.data.SettingsRepository
import com.inkcross.app.ink.CellInk
import com.inkcross.app.ink.HandwritingRecognizer
import com.inkcross.app.ink.PenMode
import com.inkcross.app.ink.RecognizerStatus
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Cursor
import com.inkcross.app.model.Direction
import com.inkcross.app.model.Navigation
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.SolveState
import com.inkcross.app.model.Solving
import java.util.Locale
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** What a check or reveal applies to. */
enum class Scope { SQUARE, ENTRY, PUZZLE }

/** Drives one puzzle being solved: the grid, the pen, the clock, and saving. */
class SolveViewModel(application: Application) : AndroidViewModel(application) {

    private val store = PuzzleStore(application)
    private val settingsRepository = SettingsRepository(application)
    private val recognizer = HandwritingRecognizer()

    val recognizerStatus: StateFlow<RecognizerStatus> = recognizer.status

    val settings: StateFlow<Settings> = settingsRepository.settings
        .stateIn(viewModelScope, SharingStarted.Eagerly, Settings())

    private val _puzzle = MutableStateFlow<Puzzle?>(null)
    val puzzle: StateFlow<Puzzle?> = _puzzle.asStateFlow()

    private val _state = MutableStateFlow(SolveState.empty(0))
    val state: StateFlow<SolveState> = _state.asStateFlow()

    private val _cursor = MutableStateFlow(Cursor(0, Direction.ACROSS))
    val cursor: StateFlow<Cursor> = _cursor.asStateFlow()

    private val _penMode = MutableStateFlow(PenMode.WRITE)
    val penMode: StateFlow<PenMode> = _penMode.asStateFlow()

    /** The clue under the hovering pen, shown before the pen touches down. */
    private val _hoveredClue = MutableStateFlow<Clue?>(null)
    val hoveredClue: StateFlow<Clue?> = _hoveredClue.asStateFlow()

    private val _recognizing = MutableStateFlow(0)
    val recognizing: StateFlow<Int> = _recognizing.asStateFlow()

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    private var puzzleId: String? = null
    private var saveJob: Job? = null
    private var timerJob: Job? = null
    private var hoverJob: Job? = null

    init {
        viewModelScope.launch { recognizer.prepare() }
    }

    /** The clue the cursor is currently inside. */
    val currentClue: Clue?
        get() = _puzzle.value?.clueAt(_cursor.value.index, _cursor.value.direction)

    fun open(id: String) {
        if (puzzleId == id) return
        viewModelScope.launch {
            val saved = store.load(id)
            if (saved == null) {
                _message.value = "That puzzle is no longer in your library"
                return@launch
            }
            puzzleId = id
            _puzzle.value = saved.puzzle
            _state.value = saved.state
            _cursor.value = Navigation.start(saved.puzzle)
            startTimer()
        }
    }

    fun close() {
        stopTimer()
        hoverJob?.cancel()
        saveNow()
        puzzleId = null
        _puzzle.value = null
        _state.value = SolveState.empty(0)
        _hoveredClue.value = null
    }

    // -------------------------------------------------------------------------- solving

    fun onCellTapped(index: Int) {
        val puzzle = _puzzle.value ?: return
        _cursor.value = Navigation.onTap(puzzle, _cursor.value, index)
    }

    /**
     * Previews the clue under the hovering pen.
     *
     * The pen reports a position for every square it passes over, and swapping the clue on
     * each one turns the bar into a flicker book. The preview therefore waits for the pen to
     * settle over one entry, while clearing straight away when it leaves or comes back to
     * the entry being solved — appearing late is fine, lingering is not.
     */
    fun onHover(index: Int?) {
        hoverJob?.cancel()
        val puzzle = _puzzle.value ?: return
        val clue = index?.let { puzzle.clueAt(it, _cursor.value.direction) }
        if (clue == null || clue == currentClue) {
            _hoveredClue.value = null
            return
        }
        if (_hoveredClue.value == clue) return
        hoverJob = viewModelScope.launch {
            delay(HOVER_SETTLE_MILLIS)
            _hoveredClue.value = clue
        }
    }

    fun toggleDirection() {
        val puzzle = _puzzle.value ?: return
        val turned = _cursor.value.direction.opposite
        if (puzzle.clueAt(_cursor.value.index, turned) != null) {
            _cursor.value = _cursor.value.copy(direction = turned)
        }
    }

    fun onLetter(letter: Char) {
        write(_cursor.value.index, letter.uppercaseChar().toString(), advance = true)
    }

    /** Writes a rebus square, where one square holds a whole word. */
    fun onRebus(text: String) {
        write(_cursor.value.index, text.uppercase().trim(), advance = true)
    }

    fun onBackspace() {
        val puzzle = _puzzle.value ?: return
        val cursor = _cursor.value
        if (_state.value.entryAt(cursor.index).isNotEmpty()) {
            update(_state.value.withEntry(cursor.index, ""))
        } else {
            val previous = Navigation.step(puzzle, cursor, forward = false)
            _cursor.value = previous
            update(_state.value.withEntry(previous.index, ""))
        }
    }

    fun onArrow(rowDelta: Int, colDelta: Int) {
        val puzzle = _puzzle.value ?: return
        _cursor.value = Navigation.move(puzzle, _cursor.value, rowDelta, colDelta)
    }

    fun onEraseCell(index: Int) {
        val puzzle = _puzzle.value ?: return
        if (puzzle.cells.getOrNull(index)?.isPlayable != true) return
        if (_state.value.entryAt(index).isEmpty()) return
        update(_state.value.withEntry(index, ""))
    }

    fun goToClue(clue: Clue) {
        val puzzle = _puzzle.value ?: return
        _cursor.value = Navigation.toClue(puzzle, clue, _state.value)
    }

    fun adjacentClue(forward: Boolean) {
        val puzzle = _puzzle.value ?: return
        _cursor.value = Navigation.adjacentClue(
            puzzle = puzzle,
            cursor = _cursor.value,
            state = _state.value,
            forward = forward,
            skipFilled = settings.value.skipFilledSquares,
        )
    }

    fun setPenMode(mode: PenMode) {
        _penMode.value = mode
    }

    // ---------------------------------------------------------------------- preferences

    fun setStylusOnlyWriting(value: Boolean) = updateSettings {
        settingsRepository.setStylusOnlyWriting(value)
    }

    fun setCheckAsYouGo(value: Boolean) = updateSettings {
        settingsRepository.setCheckAsYouGo(value)
    }

    fun setSkipFilledSquares(value: Boolean) = updateSettings {
        settingsRepository.setSkipFilledSquares(value)
    }

    fun setInkSettleMillis(value: Long) = updateSettings {
        settingsRepository.setInkSettleMillis(value)
    }

    private fun updateSettings(block: suspend () -> Unit) {
        viewModelScope.launch { block() }
    }

    // ------------------------------------------------------------------ pen recognition

    /**
     * Reads the letters written on the grid.
     *
     * Squares are handled in grid order so writing a whole word in one pass fills it left to
     * right, and the cursor finishes just past the last square that was read.
     */
    fun onInk(batches: List<CellInk>) {
        if (batches.isEmpty()) return
        viewModelScope.launch {
            _recognizing.value += batches.size
            var lastWritten: Int? = null
            var unreadable = 0
            for (batch in batches) {
                val letter = recognizer.recognizeLetter(
                    strokes = batch.strokes,
                    originX = batch.left,
                    originY = batch.top,
                    cellSize = batch.size,
                )
                _recognizing.value -= 1
                if (letter == null) {
                    unreadable++
                    continue
                }
                write(batch.cellIndex, letter.toString(), advance = false)
                lastWritten = batch.cellIndex
            }
            _recognizing.value = maxOf(0, _recognizing.value)

            lastWritten?.let { index ->
                val puzzle = _puzzle.value ?: return@let
                val direction =
                    if (puzzle.clueAt(index, _cursor.value.direction) != null) {
                        _cursor.value.direction
                    } else {
                        _cursor.value.direction.opposite
                    }
                _cursor.value = Navigation.afterEntry(
                    puzzle,
                    Cursor(index, direction),
                    _state.value,
                )
            }
            if (unreadable > 0 && lastWritten == null) {
                _message.value = when (recognizerStatus.value) {
                    is RecognizerStatus.Ready ->
                        "That did not come out as a letter — try writing it larger"
                    is RecognizerStatus.Downloading ->
                        "Still downloading the handwriting model…"
                    else ->
                        "Handwriting recognition is unavailable; use the letter pad"
                }
            }
        }
    }

    fun retryRecognizerSetup() {
        viewModelScope.launch { recognizer.prepare() }
    }

    // ------------------------------------------------------------- checking and revealing

    fun check(scope: Scope) {
        val puzzle = _puzzle.value ?: return
        if (!puzzle.hasSolution) {
            _message.value = "This puzzle file did not come with its answers"
            return
        }
        val indices = indicesFor(scope)
        val next = Solving.check(puzzle, _state.value, indices)
        val found = next.wrong.intersect(indices.toSet()).size
        update(next)
        _message.value = if (found == 0) "Everything checked is correct" else
            "$found square${if (found == 1) "" else "s"} to fix"
    }

    fun reveal(scope: Scope) {
        val puzzle = _puzzle.value ?: return
        if (!puzzle.hasSolution) {
            _message.value = "This puzzle file did not come with its answers"
            return
        }
        update(Solving.reveal(puzzle, _state.value, indicesFor(scope)))
    }

    fun clear(scope: Scope) {
        update(Solving.clear(_state.value, indicesFor(scope)))
    }

    private fun indicesFor(scope: Scope): List<Int> {
        val puzzle = _puzzle.value ?: return emptyList()
        return when (scope) {
            Scope.SQUARE -> listOf(_cursor.value.index)
            Scope.ENTRY -> currentClue?.let { puzzle.cellIndices(it) } ?: emptyList()
            Scope.PUZZLE -> puzzle.playableIndices
        }
    }

    fun dismissMessage() {
        _message.value = null
    }

    // ------------------------------------------------------------------ state plumbing

    private fun write(index: Int, text: String, advance: Boolean) {
        val puzzle = _puzzle.value ?: return
        if (puzzle.cells.getOrNull(index)?.isPlayable != true) return

        var next = _state.value.withEntry(index, text)
        if (settings.value.checkAsYouGo && text.isNotEmpty() &&
            !Solving.isCorrect(puzzle, next, index)
        ) {
            next = next.copy(wrong = next.wrong + index)
        }
        update(next)

        if (advance) {
            _cursor.value = Navigation.afterEntry(puzzle, _cursor.value.copy(index = index), _state.value)
        }
    }

    private fun update(next: SolveState) {
        val puzzle = _puzzle.value ?: return
        val solved = Solving.isSolved(puzzle, next)
        val wasSolved = _state.value.completed
        _state.value = next.copy(completed = solved)
        if (solved && !wasSolved) {
            stopTimer()
            _message.value = "Solved in ${formatDuration(_state.value.elapsedMillis)}"
        }
        scheduleSave()
    }

    private fun scheduleSave() {
        saveJob?.cancel()
        saveJob = viewModelScope.launch {
            delay(SAVE_DELAY_MILLIS)
            persist()
        }
    }

    private fun saveNow() {
        saveJob?.cancel()
        viewModelScope.launch { persist() }
    }

    private suspend fun persist() {
        val id = puzzleId ?: return
        val puzzle = _puzzle.value ?: return
        store.saveProgress(id, puzzle, _state.value)
    }

    private fun startTimer() {
        stopTimer()
        if (_state.value.completed) return
        timerJob = viewModelScope.launch {
            while (true) {
                delay(1_000)
                val current = _state.value
                if (current.completed) break
                _state.value = current.copy(elapsedMillis = current.elapsedMillis + 1_000)
            }
        }
    }

    private fun stopTimer() {
        timerJob?.cancel()
        timerJob = null
    }

    fun onPaused() {
        stopTimer()
        saveNow()
    }

    fun onResumed() {
        if (_puzzle.value != null) startTimer()
    }

    override fun onCleared() {
        stopTimer()
        recognizer.close()
        super.onCleared()
    }

    private companion object {
        const val SAVE_DELAY_MILLIS = 800L
        const val HOVER_SETTLE_MILLIS = 220L
    }
}

/** Formats the solving clock as m:ss, or h:mm:ss once it has been a while. */
fun formatDuration(millis: Long): String {
    val totalSeconds = millis / 1000
    val hours = totalSeconds / 3600
    val minutes = (totalSeconds % 3600) / 60
    val seconds = totalSeconds % 60
    return if (hours > 0) String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
    else String.format(Locale.US, "%d:%02d", minutes, seconds)
}
