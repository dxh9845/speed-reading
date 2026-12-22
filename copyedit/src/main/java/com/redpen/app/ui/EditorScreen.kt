package com.redpen.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconToggleButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.redpen.app.OpenDoc
import com.redpen.app.core.Edit
import com.redpen.app.core.EditKind
import com.redpen.app.core.Mark
import com.redpen.app.core.Place
import com.redpen.app.core.WriteMode
import com.redpen.app.data.HandwritingReader

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EditorScreen(
    open: OpenDoc,
    hint: String?,
    handwriting: HandwritingReader,
    onHintShown: () -> Unit,
    onHint: (String) -> Unit,
    onMark: (Mark) -> Unit,
    onWritten: (String, Place) -> Unit,
    onTapEdit: (Edit) -> Unit,
    onRemove: (List<Edit>) -> Unit,
    onUndo: () -> Unit,
    onMode: (WriteMode) -> Unit,
    onTab: (Int) -> Unit,
    onSend: () -> Unit,
    onBack: () -> Unit,
) {
    val snackbar = remember { SnackbarHostState() }
    var reviewing by remember { mutableStateOf(false) }
    var writing by rememberSaveable { mutableStateOf(false) }
    var fingerDraws by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(hint) {
        if (hint != null) {
            snackbar.showSnackbar(hint)
            onHintShown()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(open.doc.title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)
                        if (open.offline) Text("Offline copy", style = MaterialTheme.typography.bodySmall)
                    }
                },
                navigationIcon = {
                    IconButton(onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
                actions = {
                    FilledIconToggleButton(
                        writing,
                        { writing = it },
                        colors = IconButtonDefaults.filledIconToggleButtonColors(
                            containerColor = Color.Transparent,
                            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                            checkedContentColor = MaterialTheme.colorScheme.onPrimary,
                        ),
                    ) {
                        Icon(Icons.Default.Edit, if (writing) "Back to marking" else "Write on the page")
                    }
                    IconToggleButton(fingerDraws, { fingerDraws = it }) {
                        Icon(Icons.Default.TouchApp, if (fingerDraws) "Stop drawing with finger" else "Draw with finger")
                    }
                    IconButton(onUndo, enabled = open.undo.isNotEmpty()) {
                        Icon(Icons.AutoMirrored.Filled.Undo, "Undo")
                    }
                    Button({ reviewing = true }, Modifier.padding(horizontal = 8.dp), enabled = open.edits.isNotEmpty()) {
                        Text(if (open.edits.isEmpty()) "Review" else "Review ${open.edits.size}")
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        Column(Modifier.padding(padding)) {
            if (open.doc.tabs.size > 1) {
                ScrollableTabRow(open.tab, edgePadding = 16.dp) {
                    open.doc.tabs.forEachIndexed { i, tab ->
                        Tab(open.tab == i, { onTab(i) }, text = { Text(tab.title) })
                    }
                }
            }
            Page(
                open.current, open.edits, fingerDraws, writing, handwriting,
                onMark, onWritten, onHint, onTapEdit, onRemove,
            )
        }
    }

    if (reviewing && open.edits.isNotEmpty()) {
        ModalBottomSheet({ reviewing = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            Review(open, { onRemove(listOf(it)) }, onMode) {
                reviewing = false
                onSend()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Review(open: OpenDoc, onRemove: (Edit) -> Unit, onMode: (WriteMode) -> Unit, onSend: () -> Unit) {
    val tabOrder = open.doc.tabs.map { it.id }
    val edits = open.edits.sortedWith(
        compareByDescending<Edit> { it.conflict }.thenBy { tabOrder.indexOf(it.tabId) }.thenBy { it.para }.thenBy { it.start }
    )
    val ready = edits.count { !it.conflict }
    Column(Modifier.padding(horizontal = 24.dp).navigationBarsPadding()) {
        LazyColumn(Modifier.weight(1f, fill = false)) {
            items(edits, key = { it.id }) { e ->
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Preview(e.paraText, e.start, e.end, e.kind, e.text)
                        if (e.kind == EditKind.COMMENT) {
                            Text(e.text, Modifier.padding(top = 4.dp), style = MaterialTheme.typography.bodyMedium)
                        }
                        if (e.conflict) {
                            Text(
                                "This paragraph changed in Google Docs. Mark it up again, then remove this one. It won't be sent.",
                                Modifier.padding(top = 4.dp),
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                    IconButton({ onRemove(e) }) { Icon(Icons.Default.Close, "Remove edit") }
                }
                HorizontalDivider()
            }
        }
        if (open.isPractice) {
            Text("This is a practice page, so there's nowhere to send these.", Modifier.padding(vertical = 20.dp))
            return@Column
        }
        Row(
            Modifier.fillMaxWidth().padding(vertical = 16.dp),
            Arrangement.spacedBy(16.dp),
            Alignment.CenterVertically,
        ) {
            SingleChoiceSegmentedButtonRow(Modifier.weight(1f)) {
                listOf(WriteMode.SUGGEST to "Suggest", WriteMode.EDIT to "Edit directly").forEachIndexed { i, (mode, label) ->
                    SegmentedButton(open.mode == mode, { onMode(mode) }, SegmentedButtonDefaults.itemShape(i, 2)) {
                        Text(label, maxLines = 1)
                    }
                }
            }
            Button(onSend, enabled = ready > 0) { Text("Send $ready") }
        }
    }
}
