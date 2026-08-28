package com.inkcross.app.data

import android.content.Context
import com.inkcross.app.format.PuzzleFormatException
import com.inkcross.app.format.PuzzleFormats
import com.inkcross.app.format.PuzzleJson
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.SolveState
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** What the library list shows for one saved puzzle. */
data class PuzzleSummary(
    val id: String,
    val title: String,
    val author: String,
    val width: Int,
    val height: Int,
    val filled: Int,
    val total: Int,
    val completed: Boolean,
    val source: String,
    val updatedAt: Long,
) {
    val progress: Float get() = if (total == 0) 0f else filled.toFloat() / total
}

/**
 * The puzzle library on disk.
 *
 * Imported files are parsed once into the app's own JSON and stored one file per puzzle,
 * named by a key derived from the puzzle's content — so importing the same crossword twice
 * reopens the copy already in progress rather than starting a second one.
 */
class PuzzleStore(context: Context) {

    private val directory = File(context.filesDir, "puzzles")

    suspend fun list(): List<PuzzleSummary> = withContext(Dispatchers.IO) {
        directory.listFiles { file -> file.extension == "json" }
            .orEmpty()
            .mapNotNull { file -> runCatching { summarize(read(file)) }.getOrNull() }
            .sortedByDescending { it.updatedAt }
    }

    suspend fun load(id: String): PuzzleJson.Saved? = withContext(Dispatchers.IO) {
        val file = fileFor(id)
        if (!file.exists()) null else runCatching { read(file) }.getOrNull()
    }

    /** Parses an imported file and adds it to the library, returning the saved puzzle's id. */
    suspend fun import(bytes: ByteArray, name: String): String = withContext(Dispatchers.IO) {
        val puzzle = PuzzleFormats.parse(bytes, name)
        if (puzzle.clues.isEmpty()) throw PuzzleFormatException("That puzzle has no clues")
        val id = puzzle.contentKey()
        val existing = if (fileFor(id).exists()) runCatching { read(fileFor(id)) }.getOrNull()
            else null
        val now = System.currentTimeMillis()
        write(
            id = id,
            puzzle = puzzle,
            state = existing?.state ?: SolveState.empty(puzzle.size),
            importedAt = existing?.importedAt ?: now,
            updatedAt = now,
        )
        id
    }

    suspend fun saveProgress(id: String, puzzle: Puzzle, state: SolveState) {
        withContext(Dispatchers.IO) {
            val existing = runCatching { read(fileFor(id)) }.getOrNull()
            write(
                id = id,
                puzzle = puzzle,
                state = state,
                importedAt = existing?.importedAt ?: System.currentTimeMillis(),
                updatedAt = System.currentTimeMillis(),
            )
        }
    }

    suspend fun delete(id: String) {
        withContext(Dispatchers.IO) { fileFor(id).delete() }
    }

    private fun fileFor(id: String) = File(directory, "$id.json")

    private fun read(file: File): PuzzleJson.Saved =
        PuzzleJson.decode(file.readText()).let { saved ->
            // The file name is the identifier of record, in case the contents were copied in.
            if (saved.id.isBlank()) saved.copy(id = file.nameWithoutExtension) else saved
        }

    private fun write(
        id: String,
        puzzle: Puzzle,
        state: SolveState,
        importedAt: Long,
        updatedAt: Long,
    ) {
        directory.mkdirs()
        val target = fileFor(id)
        val temporary = File(directory, "$id.json.tmp")
        temporary.writeText(PuzzleJson.encode(id, puzzle, state, importedAt, updatedAt))
        // Write then rename, so a crash mid-save cannot leave a half-written puzzle behind.
        if (!temporary.renameTo(target)) {
            target.writeText(temporary.readText())
            temporary.delete()
        }
    }

    private fun summarize(saved: PuzzleJson.Saved): PuzzleSummary {
        val playable = saved.puzzle.playableIndices
        return PuzzleSummary(
            id = saved.id,
            title = saved.puzzle.title,
            author = saved.puzzle.author,
            width = saved.puzzle.width,
            height = saved.puzzle.height,
            filled = playable.count { saved.state.entryAt(it).isNotEmpty() },
            total = playable.size,
            completed = saved.state.completed,
            source = saved.puzzle.source,
            updatedAt = saved.updatedAt,
        )
    }
}
