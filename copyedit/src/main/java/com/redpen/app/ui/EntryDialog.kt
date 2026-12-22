package com.redpen.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.redpen.app.Entry
import com.redpen.app.core.DocTab
import com.redpen.app.core.EditKind
import com.redpen.app.core.Edits
import com.redpen.app.data.HandwritingReader
import com.redpen.app.data.InkPoint
import com.redpen.app.data.readAll
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

private const val MAX_COMMENT = 2048

@Composable
fun EntryDialog(
    entry: Entry,
    tab: DocTab,
    handwriting: HandwritingReader,
    onSubmit: (EditKind, String, Boolean) -> Unit,
    onRemove: () -> Unit,
    onDismiss: () -> Unit,
) {
    // A stray pen touch outside the dialog should not throw away what was written.
    Dialog(onDismiss, DialogProperties(dismissOnClickOutside = false, usePlatformDefaultWidth = false)) {
        Surface(
            Modifier.padding(16.dp).widthIn(max = 640.dp).fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
        ) {
            EntryContent(entry, tab, handwriting, onSubmit, onRemove, onDismiss)
        }
    }
}

@Composable
private fun EntryContent(
    entry: Entry,
    tab: DocTab,
    handwriting: HandwritingReader,
    onSubmit: (EditKind, String, Boolean) -> Unit,
    onRemove: () -> Unit,
    onDismiss: () -> Unit,
) {
    val existing = (entry as? Entry.Existing)?.edit
    val paraText: String
    val start: Int
    val end: Int
    when (entry) {
        is Entry.Insert -> { paraText = tab.paras[entry.para].text; start = entry.at; end = entry.at }
        is Entry.Change -> { paraText = tab.paras[entry.para].text; start = entry.start; end = entry.end }
        is Entry.Existing -> { paraText = entry.edit.paraText; start = entry.edit.start; end = entry.edit.end }
    }
    var kind by remember(entry) {
        mutableStateOf(existing?.kind ?: if (entry is Entry.Insert) EditKind.INSERT else EditKind.REPLACE)
    }
    var text by remember(entry) { mutableStateOf(existing?.body ?: (entry as? Entry.Insert)?.text.orEmpty()) }
    var separate by remember(entry) { mutableStateOf(existing == null && Edits.atWordBoundary(paraText, start)) }
    var newParagraph by remember(entry) { mutableStateOf((entry as? Entry.Insert)?.newParagraph == true) }
    val ownParagraph = newParagraph || existing?.addsParagraph == true
    val spaced = kind == EditKind.INSERT && separate && !ownParagraph
    val final = when {
        spaced -> Edits.spaced(paraText, start, text)
        kind == EditKind.COMMENT || ownParagraph -> text.trim()
        else -> text
    }

    Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp), Arrangement.spacedBy(12.dp)) {
        if (ownParagraph) {
            Text("New paragraph", style = MaterialTheme.typography.titleMedium)
        } else {
            Preview(paraText, start, end, kind, final)
        }

        if (kind == EditKind.DELETE) {
            Row(Modifier.fillMaxWidth(), Arrangement.End) {
                TextButton(onDismiss) { Text("Close") }
                Button(onRemove) { Text("Remove mark") }
            }
            return@Column
        }

        if (entry is Entry.Change) {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                listOf(EditKind.REPLACE to "Replace", EditKind.COMMENT to "Comment").forEachIndexed { i, (k, label) ->
                    SegmentedButton(kind == k, { kind = k }, SegmentedButtonDefaults.itemShape(i, 2)) { Text(label) }
                }
            }
        }

        WritingPad(handwriting, paraText.take(start), text) { text = it }

        OutlinedTextField(
            text,
            { text = it },
            Modifier.fillMaxWidth().testTag("entry"),
            label = {
                Text(when (kind) { EditKind.COMMENT -> "Comment"; EditKind.REPLACE -> "Replace with"; else -> "Insert" })
            },
            isError = kind == EditKind.COMMENT && final.length > MAX_COMMENT,
        )

        if (kind != EditKind.COMMENT) {
            Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                if (entry is Entry.Insert) {
                    FilterChip(newParagraph, { newParagraph = !newParagraph }, { Text("New paragraph") })
                }
                if (kind == EditKind.INSERT && !ownParagraph) {
                    FilterChip(separate, { separate = !separate }, { Text("Separate word") })
                }
                // Small marks are the hardest handwriting to read reliably.
                for (mark in listOf(",", ".", ";", ":", "?", "!", "’", "“", "”", "—", "-", "¶")) {
                    SuggestionChip({ text += if (mark == "¶") "\n" else mark }, { Text(mark) })
                }
            }
        }

        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            if (entry is Entry.Change) TextButton({ onSubmit(EditKind.DELETE, "", false) }) { Text("Delete words") }
            if (existing != null) TextButton(onRemove) { Text("Remove mark") }
            Spacer(Modifier.weight(1f))
            TextButton(onDismiss) { Text("Cancel") }
            Button(
                { onSubmit(kind, final, newParagraph) },
                enabled = final.isNotEmpty() && (kind != EditKind.COMMENT || final.length <= MAX_COMMENT),
            ) {
                Text(when { existing != null -> "Update"; kind == EditKind.COMMENT -> "Add comment"; kind == EditKind.REPLACE -> "Replace"; else -> "Insert" })
            }
        }
    }
}

/** The surrounding sentence as it will read once the edit is made. */
@Composable
fun Preview(paraText: String, start: Int, end: Int, kind: EditKind, text: String, modifier: Modifier = Modifier) {
    val red = MaterialTheme.colorScheme.primary
    // About 50 characters either side, cut at a space.
    val from = if (start <= 50) 0 else paraText.indexOf(' ', start - 50).let { if (it in 0 until start) it + 1 else start - 50 }
    val to = if (end + 50 >= paraText.length) paraText.length else paraText.lastIndexOf(' ', end + 50).let { if (it > end) it else end + 50 }
    Text(
        buildAnnotatedString {
            if (from > 0) append("…")
            append(paraText.substring(from, start))
            val old = when (kind) {
                EditKind.COMMENT -> SpanStyle(background = Color(0x55F9C80E))
                else -> SpanStyle(color = red, textDecoration = TextDecoration.LineThrough)
            }
            withStyle(old) { append(paraText.substring(start, end)) }
            if (kind == EditKind.INSERT || kind == EditKind.REPLACE) {
                withStyle(SpanStyle(color = red, fontWeight = FontWeight.SemiBold)) { append(if (text.isEmpty() && kind == EditKind.INSERT) "‸" else text.replace("\n", "¶")) }
            }
            append(paraText.substring(end, to))
            if (to < paraText.length) append("…")
        },
        modifier,
        fontFamily = FontFamily.Serif,
        style = MaterialTheme.typography.bodyLarge,
    )
}

/**
 * A strip to write on. Pausing converts what is on it; Next clears it to continue with more words.
 */
@Composable
private fun WritingPad(reader: HandwritingReader, before: String, text: String, onText: (String) -> Unit) {
    val strokes = remember { mutableStateListOf<List<InkPoint>>() }
    val live = remember { mutableStateListOf<InkPoint>() }
    var size by remember { mutableStateOf(IntSize.Zero) }
    var version by remember { mutableIntStateOf(0) }
    var candidates by remember { mutableStateOf(emptyList<String>()) }
    var status by remember { mutableStateOf<String?>(null) }
    // What was already in the field when writing began; readings are added after it.
    var base by remember { mutableStateOf("") }
    val currentText = rememberUpdatedState(text)
    val ink = MaterialTheme.colorScheme.primary
    val rule = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)

    fun join(reading: String) =
        if (base.isEmpty() || base.last().isWhitespace() || !reading.first().isLetterOrDigit()) base + reading
        else "$base $reading"

    fun clear() {
        strokes.clear()
        candidates = emptyList()
        status = null
        version++
    }

    val listener = remember {
        object : PenListener {
            override fun onPoint(point: InkPoint, first: Boolean, erasing: Boolean) {
                if (first) {
                    live.clear()
                    if (strokes.isEmpty()) base = currentText.value
                    version++
                }
                live += point
            }

            override fun onEnd(erasing: Boolean) {
                strokes += live.toList()
                live.clear()
                version++
            }

            override fun onCancel() {
                live.clear()
                version++
            }
        }
    }

    LaunchedEffect(version) {
        if (strokes.isEmpty() || live.isNotEmpty()) return@LaunchedEffect
        delay(500)
        status = "Reading… (the first time downloads a language model)"
        try {
            val read = reader.readAll(strokes.toList(), size.width.toFloat(), before + base)
            candidates = read.take(5)
            status = if (read.isEmpty()) "Couldn't read that. Try again or type below." else null
            read.firstOrNull()?.let { onText(join(it)) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            status = "Handwriting isn't available yet. Check your connection, or type below."
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(150.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(MaterialTheme.colorScheme.surfaceVariant)
                .onSizeChanged { size = it }
                .testTag("pad")
                .penInput(fingerDraws = true, listener),
        ) {
            if (strokes.isEmpty() && live.isEmpty()) {
                Text("Write here", Modifier.align(Alignment.Center), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Canvas(Modifier.fillMaxSize()) {
                val y = this.size.height * 0.72f
                drawLine(rule, Offset(16.dp.toPx(), y), Offset(this.size.width - 16.dp.toPx(), y), 1.dp.toPx())
                strokes.forEach { drawInk(it, ink, 3.dp.toPx()) }
                drawInk(live, ink, 3.dp.toPx())
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                status?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                candidates.drop(1).forEach { c -> SuggestionChip({ onText(join(c)) }, { Text(c) }) }
            }
            TextButton({ onText(base); clear() }, enabled = strokes.isNotEmpty()) { Text("Rewrite") }
            TextButton({ clear() }, enabled = strokes.isNotEmpty()) { Text("Next") }
        }
    }
}
