package com.redpen.app

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.redpen.app.core.BatchBuilder
import com.redpen.app.core.DocLink
import com.redpen.app.core.DocTab
import com.redpen.app.core.Edit
import com.redpen.app.core.EditKind
import com.redpen.app.core.Edits
import com.redpen.app.core.LoadedDoc
import com.redpen.app.core.Mark
import com.redpen.app.core.Place
import com.redpen.app.core.WriteMode
import com.redpen.app.core.newEdit
import com.redpen.app.core.newParagraph
import com.redpen.app.data.DocFinder
import com.redpen.app.data.DocStore
import com.redpen.app.data.DocsApi
import com.redpen.app.data.DriveApi
import com.redpen.app.data.DriveDoc
import com.redpen.app.data.GoogleAuth
import com.redpen.app.data.GoogleHttp
import com.redpen.app.data.HandwritingReader
import com.redpen.app.data.MlKitHandwriting
import com.redpen.app.data.SavedDoc
import com.redpen.app.data.UncertainWriteException
import com.redpen.app.data.UserFacingException
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** What the entry dialog is asking for. */
sealed interface Entry {
    data class Insert(
        val para: Int,
        val at: Int,
        /** Handwriting from the page, already converted. */
        val text: String = "",
        val newParagraph: Boolean = false,
        /** Whether a new paragraph goes before [para] rather than after it. */
        val before: Boolean = false,
    ) : Entry
    data class Change(val para: Int, val start: Int, val end: Int) : Entry
    data class Existing(val edit: Edit) : Entry
}

data class OpenDoc(
    val doc: LoadedDoc,
    val edits: List<Edit> = emptyList(),
    val mode: WriteMode = WriteMode.SUGGEST,
    val tab: Int = 0,
    /** Showing the saved copy because Google Docs could not be reached. */
    val offline: Boolean = false,
    val undo: List<List<Edit>> = emptyList(),
) {
    val isPractice get() = doc.id == Practice.ID
    val current: DocTab get() = doc.tabs[tab]
}

/** The list of documents in Google Drive. */
data class Picker(
    val query: String = "",
    val docs: List<DriveDoc> = emptyList(),
    val next: String? = null,
    val loading: Boolean = true,
    val error: String? = null,
)

data class UiState(
    val recents: List<SavedDoc> = emptyList(),
    val open: OpenDoc? = null,
    val picker: Picker? = null,
    val entry: Entry? = null,
    /** A blocking task in progress, described for the user. */
    val busy: String? = null,
    val error: String? = null,
    /** A brief, non-blocking note. */
    val hint: String? = null,
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    val auth = GoogleAuth(app)
    private val mlKit = MlKitHandwriting()
    var handwriting: HandwritingReader = mlKit
    private val http = GoogleHttp(auth)
    private val api = DocsApi(http)
    var finder: DocFinder = DriveApi(http)
    private var search: Job? = null
    private val store = DocStore(File(app.filesDir, "docs"))
    private var task: Job? = null

    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state.asStateFlow()

    init {
        refreshRecents()
    }

    fun openLink(input: String) {
        val id = DocLink.parse(input)
        if (id == null) _state.update { it.copy(error = "That doesn't look like a Google Docs link.") } else open(id)
    }

    fun open(id: String) = run("Opening document…") {
        val saved = store.load(id)
        val fresh = try {
            api.load(id)
        } catch (e: IOException) {
            if (saved == null) throw e
            null
        }
        val doc = fresh ?: saved!!.doc
        if (doc.tabs.isEmpty()) throw UserFacingException("This document has no text to edit.")
        val edits = Edits.rebase(saved?.edits.orEmpty(), doc)
        show(OpenDoc(doc, edits, saved?.mode ?: WriteMode.SUGGEST, offline = fresh == null))
    }

    fun showPicker() = find("", wait = 0)

    fun closePicker() {
        search?.cancel()
        _state.update { it.copy(picker = null) }
    }

    /** Searches Drive once typing pauses. The previous results stay up until new ones arrive. */
    fun find(query: String, wait: Long = 350) {
        search?.cancel()
        _state.update { it.copy(picker = (it.picker ?: Picker()).copy(query = query, loading = true, error = null)) }
        search = viewModelScope.launch {
            delay(wait)
            loadDocs(query, null)
        }
    }

    fun findMore() {
        val picker = _state.value.picker ?: return
        if (picker.loading || picker.next == null || picker.error != null) return
        updatePicker { it.copy(loading = true) }
        search = viewModelScope.launch { loadDocs(picker.query, picker.next) }
    }

    private suspend fun loadDocs(query: String, page: String?) {
        try {
            val found = finder.find(query, page)
            updatePicker {
                val docs = if (page == null) found.docs else (it.docs + found.docs).distinctBy(DriveDoc::id)
                it.copy(docs = docs, next = found.next, loading = false)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val message = when (e) {
                is UserFacingException -> e.message
                is IOException -> "Couldn't reach Google Drive. Check your connection and try again."
                else -> "Something went wrong: ${e.message ?: e.javaClass.simpleName}"
            }
            updatePicker { it.copy(loading = false, error = message) }
        }
    }

    private fun updatePicker(transform: (Picker) -> Picker) =
        _state.update { s -> s.copy(picker = s.picker?.let(transform)) }

    fun openPractice() = show(OpenDoc(Practice.doc))

    private fun show(open: OpenDoc) {
        search?.cancel()
        _state.update { it.copy(open = open, entry = null, picker = null) }
        persist()
    }

    fun close() {
        if (_state.value.busy != null) return
        _state.update { it.copy(open = null, entry = null, hint = null) }
        refreshRecents()
    }

    fun forget(id: String) {
        viewModelScope.launch {
            store.delete(id)
            _state.update { it.copy(recents = store.all()) }
        }
    }

    fun onMark(mark: Mark) {
        val open = _state.value.open ?: return
        when (mark) {
            is Mark.Delete -> add(open.current.newEdit(nextId(open), EditKind.DELETE, mark.para, mark.start, mark.end))
            is Mark.Insert -> _state.update { it.copy(entry = Entry.Insert(mark.para, mark.at)) }
            is Mark.Select -> _state.update { it.copy(entry = Entry.Change(mark.para, mark.start, mark.end)) }
            is Mark.Unknown -> hint(mark.hint)
            is Mark.Tap -> Unit
        }
    }

    /** Handwriting on the page has been converted and needs checking. */
    fun onWritten(text: String, place: Place) {
        val entry = when (place) {
            is Place.InLine -> Entry.Insert(place.para, place.at, text)
            is Place.Paragraph -> Entry.Insert(place.para, edge(place), text, newParagraph = true, before = place.before)
        }
        _state.update { it.copy(entry = entry) }
    }

    /** Where the text goes if the user decides against a new paragraph. */
    private fun edge(place: Place.Paragraph): Int =
        if (place.before) 0 else _state.value.open?.current?.paras?.get(place.para)?.text?.length ?: 0

    fun editExisting(edit: Edit) = _state.update { it.copy(entry = Entry.Existing(edit)) }

    /** Saves what was entered in the dialog. */
    fun submit(kind: EditKind, text: String, newParagraph: Boolean = false) {
        val open = _state.value.open ?: return
        val entry = _state.value.entry ?: return
        _state.update { it.copy(entry = null) }
        when (entry) {
            is Entry.Insert -> add(
                if (newParagraph) open.current.newParagraph(nextId(open), entry.para, entry.before, text)
                else open.current.newEdit(nextId(open), kind, entry.para, entry.at, entry.at, text)
            )
            is Entry.Change -> {
                val paraText = open.current.paras[entry.para].text
                val range = if (kind == EditKind.DELETE) Edits.expandDeletion(paraText, entry.start, entry.end)
                else entry.start until entry.end
                add(open.current.newEdit(nextId(open), kind, entry.para, range.first, range.last + 1, text))
            }
            is Entry.Existing -> change { edits -> edits.map { if (it.id == entry.edit.id) it.withBody(text) else it } }
        }
    }

    fun dismissEntry() = _state.update { it.copy(entry = null) }

    fun remove(edits: Collection<Edit>) {
        if (edits.isEmpty()) return
        val ids = edits.map { it.id }.toSet()
        _state.update { it.copy(entry = null) }
        change { all -> all.filter { it.id !in ids } }
    }

    fun undo() {
        if (_state.value.open?.undo.isNullOrEmpty()) return
        updateOpen { it.copy(edits = it.undo.last(), undo = it.undo.dropLast(1)) }
        persist()
    }

    fun setMode(mode: WriteMode) {
        updateOpen { it.copy(mode = mode) }
        persist()
    }

    fun selectTab(index: Int) = updateOpen { it.copy(tab = index) }
    fun dismissError() = _state.update { it.copy(error = null) }
    fun hint(text: String) = _state.update { it.copy(hint = text) }
    fun hintShown() = _state.update { it.copy(hint = null) }

    fun send() {
        val before = _state.value.open ?: return
        if (before.isPractice || before.edits.isEmpty()) return
        run("Sending to Google Docs…") {
            // Check positions against the document as it is now, not as it was when it was opened.
            val fresh = api.load(before.doc.id)
            val rebased = Edits.rebase(before.edits, fresh)
            refresh(before, fresh, rebased)
            val conflicts = rebased.count { it.conflict }
            if (conflicts > before.edits.count { it.conflict }) {
                throw UserFacingException(
                    "The document changed since you marked it up, and $conflicts of your edits no longer " +
                        "match its text. Nothing was sent. Those edits are flagged in the review list."
                )
            }
            val (held, ready) = rebased.partition { it.conflict }
            if (ready.isEmpty()) return@run
            val commentsSaved = try {
                api.update(fresh.id, BatchBuilder.build(fresh, ready, before.mode))
            } catch (e: UncertainWriteException) {
                throw UserFacingException(
                    "The connection dropped while sending. Your edits are still here, but check the document " +
                        "before sending again: they may already have arrived."
                )
            }
            val unsent = if (commentsSaved) held else held + ready.filter { it.kind == EditKind.COMMENT }
            // Record the outcome before anything else can fail, so that nothing is sent twice.
            refresh(before, fresh, unsent)
            val updated = try {
                api.load(fresh.id)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                throw UserFacingException("Your edits were sent, but the document couldn't be reloaded. Reopen it to see them.")
            }
            refresh(before, updated, Edits.rebase(unsent, updated))
            if (!commentsSaved) throw UserFacingException("Google Docs couldn't save your comments. They're still here to send again.")
            val count = ready.size
            hint(if (count == 1) "1 edit sent" else "$count edits sent")
        }
    }

    private suspend fun refresh(from: OpenDoc, doc: LoadedDoc, edits: List<Edit>) {
        val open = from.copy(
            doc = doc,
            edits = edits,
            tab = from.tab.coerceAtMost(doc.tabs.lastIndex),
            offline = false,
            undo = emptyList(),
        )
        _state.update { it.copy(open = open) }
        store.save(open.saved())
    }

    private fun add(edit: Edit) {
        val open = _state.value.open ?: return
        when (val result = Edits.add(open.edits, edit)) {
            is Edits.AddResult.Added -> change { result.edits }
            is Edits.AddResult.Rejected -> hint(result.reason)
        }
    }

    private fun change(transform: (List<Edit>) -> List<Edit>) {
        updateOpen { it.copy(edits = transform(it.edits), undo = (it.undo + listOf(it.edits)).takeLast(50)) }
        persist()
    }

    private fun updateOpen(transform: (OpenDoc) -> OpenDoc) =
        _state.update { s -> s.copy(open = s.open?.let(transform)) }

    private fun nextId(open: OpenDoc) = maxOf(System.currentTimeMillis(), (open.edits.maxOfOrNull { it.id } ?: 0) + 1)

    private fun OpenDoc.saved() = SavedDoc(doc, edits, mode, System.currentTimeMillis())

    private fun persist() {
        val open = _state.value.open ?: return
        if (!open.isPractice) viewModelScope.launch { store.save(open.saved()) }
    }

    private fun refreshRecents() {
        viewModelScope.launch {
            val all = store.all()
            _state.update { it.copy(recents = all) }
        }
    }

    private fun run(label: String, block: suspend () -> Unit) {
        if (task?.isActive == true) return
        _state.update { it.copy(busy = label) }
        task = viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: UserFacingException) {
                _state.update { it.copy(error = e.message) }
            } catch (e: IOException) {
                _state.update { it.copy(error = "Couldn't reach Google Docs. Check your connection and try again.") }
            } catch (e: Exception) {
                _state.update { it.copy(error = "Something went wrong: ${e.message ?: e.javaClass.simpleName}") }
            } finally {
                _state.update { it.copy(busy = null) }
            }
        }
    }

    override fun onCleared() = mlKit.close()
}
