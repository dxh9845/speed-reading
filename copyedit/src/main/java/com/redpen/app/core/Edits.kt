package com.redpen.app.core

/** Rules for combining, placing and spacing pending edits. */
object Edits {
    /**
     * Finds each edit's paragraph again in a newer copy of the document. An edit is only carried
     * over when its paragraph is unchanged and unambiguous; otherwise it is flagged for review
     * rather than risk changing the wrong words.
     */
    fun rebase(edits: List<Edit>, doc: LoadedDoc): List<Edit> = edits.map { e ->
        val paras = doc.tabs.firstOrNull { it.id == e.tabId }?.paras.orEmpty()
        val same = paras.indices.filter { paras[it].text == e.paraText }
        if (same.size == e.occurrences) e.copy(para = same[e.occurrence], conflict = false)
        else e.copy(conflict = true)
    }

    sealed interface AddResult {
        data class Added(val edits: List<Edit>) : AddResult
        data class Rejected(val reason: String) : AddResult
    }

    /** Adds [new], merging overlapping deletions and refusing edits that contradict each other. */
    fun add(edits: List<Edit>, new: Edit): AddResult {
        if (new.kind == EditKind.DELETE || new.kind == EditKind.REPLACE) {
            if (OBJECT_CHAR in new.quoted) {
                return AddResult.Rejected("That covers an image, footnote or chip. Change it in Google Docs.")
            }
        }
        if (new.kind == EditKind.COMMENT) return AddResult.Added(edits + new)
        val clashes = edits.filter { it.kind != EditKind.COMMENT && it.samePara(new) && it.clashes(new) }
        if (clashes.isEmpty()) return AddResult.Added(edits + new)
        if (new.kind == EditKind.DELETE && clashes.all { it.kind == EditKind.DELETE }) {
            val merged = new.copy(
                start = minOf(new.start, clashes.minOf { it.start }),
                end = maxOf(new.end, clashes.maxOf { it.end }),
            )
            return AddResult.Added(edits - clashes.toSet() + merged)
        }
        // Paragraphs added one after another in the same place follow each other.
        val first = clashes.singleOrNull()
        if (first != null && (new.addsBelow || (new.addsAbove && first.addsAbove))) {
            if (first.kind == EditKind.INSERT) {
                return AddResult.Added(edits.map { if (it.id == first.id) it.copy(text = it.text + new.text) else it })
            }
        }
        return AddResult.Rejected("There's already an edit there. Tap it to change or remove it.")
    }

    private fun Edit.samePara(o: Edit) = !conflict && tabId == o.tabId && para == o.para

    private fun Edit.clashes(o: Edit): Boolean = when {
        kind == EditKind.INSERT && o.kind == EditKind.INSERT -> start == o.start
        kind == EditKind.INSERT -> start > o.start && start < o.end
        o.kind == EditKind.INSERT -> o.start > start && o.start < end
        else -> start < o.end && o.start < end
    }

    /** Takes one neighbouring space along with a deleted word, so no double space is left behind. */
    fun expandDeletion(text: String, start: Int, end: Int): IntRange {
        val removed = text.substring(start, end)
        if (removed.isBlank()) return start until end
        val before = text.getOrNull(start - 1)
        val after = text.getOrNull(end)
        return when {
            (before == null || before.isWhitespace()) && after == ' ' -> start until end + 1
            before == ' ' && (after == null || !after.isLetterOrDigit()) -> start - 1 until end
            else -> start until end
        }
    }

    /** Whether text inserted at [at] is between words rather than inside one. */
    fun atWordBoundary(text: String, at: Int): Boolean =
        text.getOrNull(at - 1)?.isLetterOrDigit() != true || text.getOrNull(at)?.isLetterOrDigit() != true

    /** Adds the spaces needed for [inserted] to stand as separate words at [at]. */
    fun spaced(text: String, at: Int, inserted: String): String {
        if (inserted.isBlank()) return inserted
        val before = text.getOrNull(at - 1)
        val after = text.getOrNull(at)
        val lead = inserted.first().isLetterOrDigit() && before != null &&
            !before.isWhitespace() && before !in "([{“‘\"'—-/"
        val trail = !inserted.last().isWhitespace() && after?.isLetterOrDigit() == true
        return (if (lead) " " else "") + inserted + (if (trail) " " else "")
    }
}
