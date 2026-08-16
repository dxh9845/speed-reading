package com.inkcross.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Extension
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Public
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.inkcross.app.data.PuzzleSummary
import com.inkcross.app.net.DatasetSource

private const val SAMPLE_ASSET = "samples/word-square.xd"
private const val SAMPLE_BLOCKS_ASSET = "samples/bright-idea.xd"

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryScreen(
    viewModel: LibraryViewModel,
    onOpenPuzzle: (String) -> Unit,
) {
    val puzzles by viewModel.puzzles.collectAsState()
    val busy by viewModel.busy.collectAsState()
    val message by viewModel.message.collectAsState()
    val openRequest by viewModel.openPuzzleId.collectAsState()
    val browser by viewModel.browserState.collectAsState()

    val snackbarHostState = remember { SnackbarHostState() }
    var showImportSheet by remember { mutableStateOf(false) }
    var showUrlDialog by remember { mutableStateOf(false) }
    var pendingDelete by remember { mutableStateOf<PuzzleSummary?>(null) }
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    val filePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri -> uri?.let(viewModel::importFromFile) }

    LaunchedEffect(message) {
        message?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.dismissMessage()
        }
    }

    LaunchedEffect(openRequest) {
        openRequest?.let {
            showImportSheet = false
            viewModel.closeDataset()
            viewModel.consumeOpenRequest()
            onOpenPuzzle(it)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("InkCross") },
                actions = {
                    if (busy) {
                        CircularProgressIndicator(
                            modifier = Modifier
                                .padding(end = 16.dp)
                                .size(22.dp),
                            strokeWidth = 2.dp,
                        )
                    }
                },
            )
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { showImportSheet = true }) {
                Icon(Icons.Filled.Add, contentDescription = "Add a puzzle")
            }
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { padding ->
        if (puzzles.isEmpty()) {
            EmptyLibrary(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                onAdd = { showImportSheet = true },
            )
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(puzzles, key = { it.id }) { summary ->
                    PuzzleCard(
                        summary = summary,
                        onOpen = { onOpenPuzzle(summary.id) },
                        onDelete = { pendingDelete = summary },
                    )
                }
            }
        }
    }

    if (showImportSheet) {
        ModalBottomSheet(
            onDismissRequest = { showImportSheet = false },
            sheetState = sheetState,
        ) {
            ImportOptions(
                onPickFile = {
                    showImportSheet = false
                    filePicker.launch(arrayOf("*/*"))
                },
                onPasteLink = {
                    showImportSheet = false
                    showUrlDialog = true
                },
                onBrowseDataset = { source ->
                    showImportSheet = false
                    viewModel.openDataset(source)
                },
                onSample = { asset ->
                    showImportSheet = false
                    viewModel.importSample(asset)
                },
                datasets = viewModel.datasets,
            )
        }
    }

    if (showUrlDialog) {
        UrlImportDialog(
            onDismiss = { showUrlDialog = false },
            onConfirm = { url ->
                showUrlDialog = false
                viewModel.importFromUrl(url)
            },
        )
    }

    if (browser.source != null) {
        DatasetBrowserDialog(
            state = browser,
            busy = busy,
            onOpenFolder = viewModel::openDatasetPath,
            onImport = viewModel::importDatasetEntry,
            onUp = { if (!viewModel.browserUp()) viewModel.closeDataset() },
            onCustomSource = viewModel::openCustomDataset,
            onDismiss = viewModel::closeDataset,
        )
    }

    pendingDelete?.let { summary ->
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            title = { Text("Remove this puzzle?") },
            text = { Text("“${summary.title}” and any progress on it will be deleted.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.delete(summary.id)
                        pendingDelete = null
                    }
                ) { Text("Remove") }
            },
            dismissButton = {
                TextButton(onClick = { pendingDelete = null }) { Text("Keep") }
            },
        )
    }
}

@Composable
private fun EmptyLibrary(modifier: Modifier = Modifier, onAdd: () -> Unit) {
    Column(
        modifier = modifier.padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = Icons.Filled.Extension,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier.size(56.dp),
        )
        Spacer(Modifier.height(16.dp))
        Text("No puzzles yet", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(8.dp))
        Text(
            "Import a crossword from a file, a link, or an open dataset — then solve it by " +
                "writing the letters straight onto the grid with your pen.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.secondary,
        )
        Spacer(Modifier.height(20.dp))
        TextButton(onClick = onAdd) { Text("Add a puzzle") }
    }
}

@Composable
private fun PuzzleCard(
    summary: PuzzleSummary,
    onOpen: () -> Unit,
    onDelete: () -> Unit,
) {
    Card(
        onClick = onOpen,
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceVariant,
        ),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    summary.title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                val subtitle = listOf(
                    "${summary.width}×${summary.height}",
                    summary.author.takeIf { it.isNotBlank() },
                ).filterNotNull().joinToString(" · ")
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
                Spacer(Modifier.height(10.dp))
                LinearProgressIndicator(
                    progress = { summary.progress },
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    if (summary.completed) "Solved" else "${summary.filled} of ${summary.total} squares",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
            }
            IconButton(onClick = onDelete) {
                Icon(Icons.Filled.Delete, contentDescription = "Remove puzzle")
            }
        }
    }
}

@Composable
private fun ImportOptions(
    datasets: List<DatasetSource>,
    onPickFile: () -> Unit,
    onPasteLink: () -> Unit,
    onBrowseDataset: (DatasetSource) -> Unit,
    onSample: (String) -> Unit,
) {
    Column(modifier = Modifier.padding(bottom = 32.dp)) {
        Text(
            "Add a puzzle",
            style = MaterialTheme.typography.titleLarge,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 8.dp),
        )
        OptionRow(
            icon = Icons.Filled.FolderOpen,
            title = "Open a puzzle file",
            subtitle = "Across Lite .puz, .xd, .ipuz, or crossword .json",
            onClick = onPickFile,
        )
        OptionRow(
            icon = Icons.Filled.Link,
            title = "Import from a link",
            subtitle = "Paste the address of a puzzle file",
            onClick = onPasteLink,
        )
        HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))
        Text(
            "Open datasets",
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.secondary,
            modifier = Modifier.padding(horizontal = 24.dp, vertical = 4.dp),
        )
        datasets.forEach { source ->
            OptionRow(
                icon = Icons.Filled.Public,
                title = source.name,
                subtitle = source.description,
                onClick = { onBrowseDataset(source) },
            )
        }
        HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))
        OptionRow(
            icon = Icons.Filled.Description,
            title = "Try a sample puzzle",
            subtitle = "A 5×5 word square to get a feel for writing with the pen",
            onClick = { onSample(SAMPLE_ASSET) },
        )
        OptionRow(
            icon = Icons.Filled.Description,
            title = "Try a sample with black squares",
            subtitle = "A small themed grid with circles and a longer solve",
            onClick = { onSample(SAMPLE_BLOCKS_ASSET) },
        )
    }
}

@Composable
private fun OptionRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TextButton(
            onClick = onClick,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(26.dp),
            )
            Spacer(Modifier.width(16.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
            }
        }
    }
}

@Composable
private fun UrlImportDialog(onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
    var url by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Import from a link") },
        text = {
            Column {
                Text(
                    "Paste a direct link to a .puz, .xd, .ipuz, or crossword .json file.",
                    style = MaterialTheme.typography.bodyMedium,
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("Puzzle link") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(url.trim()) }, enabled = url.isNotBlank()) {
                Text("Import")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DatasetBrowserDialog(
    state: BrowserState,
    busy: Boolean,
    onOpenFolder: (String) -> Unit,
    onImport: (com.inkcross.app.net.DatasetEntry) -> Unit,
    onUp: () -> Unit,
    onCustomSource: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    var customSource by remember { mutableStateOf("") }
    val source = state.source ?: return

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text(source.name, style = MaterialTheme.typography.titleMedium)
                Text(
                    "${source.label}/${state.path}".trimEnd('/'),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
            }
        },
        text = {
            Column(modifier = Modifier.heightIn(max = 420.dp)) {
                if (source.license.isNotBlank()) {
                    Text(
                        source.license,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary,
                    )
                    Spacer(Modifier.height(8.dp))
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onUp) {
                        Icon(Icons.Filled.ArrowUpward, contentDescription = "Up one folder")
                    }
                    OutlinedTextField(
                        value = customSource,
                        onValueChange = { customSource = it },
                        label = { Text("Another dataset (owner/repo)") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(
                        onClick = { onCustomSource(customSource) },
                        enabled = customSource.isNotBlank(),
                    ) { Text("Go") }
                }
                Spacer(Modifier.height(8.dp))

                when {
                    state.loading || busy -> Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(120.dp),
                        contentAlignment = Alignment.Center,
                    ) { CircularProgressIndicator() }

                    state.error != null -> Text(
                        state.error,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.error,
                    )

                    else -> LazyColumn(modifier = Modifier.fillMaxWidth()) {
                        items(state.entries, key = { it.path }) { entry ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                TextButton(
                                    onClick = {
                                        if (entry.isDirectory) onOpenFolder(entry.path)
                                        else onImport(entry)
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Icon(
                                        imageVector = if (entry.isDirectory) Icons.Filled.Folder
                                        else Icons.Filled.Description,
                                        contentDescription = null,
                                        modifier = Modifier.size(20.dp),
                                    )
                                    Spacer(Modifier.width(12.dp))
                                    Text(
                                        entry.name,
                                        style = MaterialTheme.typography.bodyMedium,
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        },
        dismissButton = {
            TextButton(onClick = onUp) {
                Icon(
                    Icons.AutoMirrored.Filled.ArrowBack,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text("Back")
            }
        },
    )
}
