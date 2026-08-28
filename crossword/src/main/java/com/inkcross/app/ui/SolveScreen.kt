package com.inkcross.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Backspace
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Create
import androidx.compose.material.icons.filled.Keyboard
import androidx.compose.material.icons.filled.ListAlt
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.NavigateBefore
import androidx.compose.material.icons.filled.NavigateNext
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.inkcross.app.ink.PenMode
import com.inkcross.app.ink.RecognizerStatus
import com.inkcross.app.model.Clue
import com.inkcross.app.model.Direction
import com.inkcross.app.ui.theme.gridColors

/** The clue bar never changes size, so the grid above it never re-measures. */
private val CLUE_BAR_HEIGHT = 88.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SolveScreen(
    puzzleId: String,
    viewModel: SolveViewModel,
    darkTheme: Boolean,
    onBack: () -> Unit,
) {
    LaunchedEffect(puzzleId) { viewModel.open(puzzleId) }

    val puzzle by viewModel.puzzle.collectAsState()
    val state by viewModel.state.collectAsState()
    val cursor by viewModel.cursor.collectAsState()
    val penMode by viewModel.penMode.collectAsState()
    val settings by viewModel.settings.collectAsState()
    val hoveredClue by viewModel.hoveredClue.collectAsState()
    val recognizerStatus by viewModel.recognizerStatus.collectAsState()
    val recognizing by viewModel.recognizing.collectAsState()
    val message by viewModel.message.collectAsState()

    val snackbarHostState = remember { SnackbarHostState() }
    var showLetterPad by remember { mutableStateOf(false) }
    var showClueList by remember { mutableStateOf(false) }
    var showSettings by remember { mutableStateOf(false) }
    var showRebus by remember { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }

    LaunchedEffect(message) {
        message?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.dismissMessage()
        }
    }

    val current = puzzle
    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            current?.title ?: "Loading…",
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 1,
                        )
                        val subtitle = listOfNotNull(
                            current?.author?.takeIf { it.isNotBlank() },
                            formatDuration(state.elapsedMillis),
                        ).joinToString(" · ")
                        Text(
                            subtitle,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.secondary,
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Library")
                    }
                },
                actions = {
                    if (recognizing > 0) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                        )
                        Spacer(Modifier.width(8.dp))
                    }
                    IconButton(onClick = { showClueList = true }) {
                        Icon(Icons.Filled.ListAlt, contentDescription = "All clues")
                    }
                    IconButton(onClick = { menuOpen = true }) {
                        Icon(Icons.Filled.MoreVert, contentDescription = "More")
                    }
                    SolveMenu(
                        expanded = menuOpen,
                        onDismiss = { menuOpen = false },
                        onCheck = viewModel::check,
                        onReveal = viewModel::reveal,
                        onClear = viewModel::clear,
                        onRebus = { showRebus = true },
                        onSettings = { showSettings = true },
                    )
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { padding ->
        if (current == null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            RecognizerBanner(
                status = recognizerStatus,
                onRetry = viewModel::retryRecognizerSetup,
                onUseLetterPad = { showLetterPad = true },
            )

            CrosswordGrid(
                puzzle = current,
                state = state,
                cursor = cursor,
                penMode = penMode,
                settings = settings,
                colors = gridColors(darkTheme),
                onCellTapped = viewModel::onCellTapped,
                onHover = viewModel::onHover,
                onErase = viewModel::onEraseCell,
                onInk = viewModel::onInk,
                onLetterTyped = viewModel::onLetter,
                onBackspace = viewModel::onBackspace,
                onArrow = viewModel::onArrow,
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .padding(horizontal = 8.dp, vertical = 8.dp),
            )

            ClueBar(
                clue = current.clueAt(cursor.index, cursor.direction),
                hovered = hoveredClue,
                onPrevious = { viewModel.adjacentClue(forward = false) },
                onNext = { viewModel.adjacentClue(forward = true) },
                onToggleDirection = viewModel::toggleDirection,
            )

            PenToolbar(
                penMode = penMode,
                letterPadOpen = showLetterPad,
                onPenMode = viewModel::setPenMode,
                onToggleLetterPad = { showLetterPad = !showLetterPad },
                onToggleDirection = viewModel::toggleDirection,
            )

            if (showLetterPad) {
                LetterPad(
                    onLetter = viewModel::onLetter,
                    onBackspace = viewModel::onBackspace,
                )
            }
        }
    }

    if (showClueList && current != null) {
        ClueListDialog(
            across = current.cluesFor(Direction.ACROSS),
            down = current.cluesFor(Direction.DOWN),
            selected = current.clueAt(cursor.index, cursor.direction),
            onSelect = {
                viewModel.goToClue(it)
                showClueList = false
            },
            onDismiss = { showClueList = false },
        )
    }

    if (showSettings) {
        PenSettingsDialog(
            settings = settings,
            recognizerStatus = recognizerStatus,
            onDismiss = { showSettings = false },
            viewModel = viewModel,
        )
    }

    if (showRebus) {
        RebusDialog(
            initial = state.entryAt(cursor.index),
            onDismiss = { showRebus = false },
            onConfirm = {
                viewModel.onRebus(it)
                showRebus = false
            },
        )
    }
}

@Composable
private fun RecognizerBanner(
    status: RecognizerStatus,
    onRetry: () -> Unit,
    onUseLetterPad: () -> Unit,
) {
    when (status) {
        is RecognizerStatus.Downloading -> Banner(
            text = "Downloading the handwriting model — this happens once.",
            action = null,
            onAction = {},
        )

        is RecognizerStatus.Unavailable -> Banner(
            text = "Handwriting recognition is unavailable: ${status.reason}",
            action = "Letter pad",
            onAction = onUseLetterPad,
            secondaryAction = "Retry",
            onSecondaryAction = onRetry,
        )

        else -> Unit
    }
}

@Composable
private fun Banner(
    text: String,
    action: String?,
    onAction: () -> Unit,
    secondaryAction: String? = null,
    onSecondaryAction: () -> Unit = {},
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.weight(1f),
        )
        secondaryAction?.let {
            TextButton(onClick = onSecondaryAction) { Text(it) }
        }
        action?.let {
            TextButton(onClick = onAction) { Text(it) }
        }
    }
}

@Composable
private fun ClueBar(
    clue: Clue?,
    hovered: Clue?,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
    onToggleDirection: () -> Unit,
) {
    HorizontalDivider()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceVariant)
            // Fixed, not "at least": the grid above is sized by what is left over, so a bar
            // that grew with the clue would re-measure the grid and slide the squares out
            // from under the pen every time the clue changed.
            .height(CLUE_BAR_HEIGHT),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onPrevious) {
            Icon(Icons.Filled.NavigateBefore, contentDescription = "Previous clue")
        }
        val previewing = hovered != null && hovered != clue
        val shown = hovered ?: clue
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .clickable(onClick = onToggleDirection)
                // A clue longer than the bar scrolls inside it rather than growing it.
                .verticalScroll(rememberScrollState())
                .padding(vertical = 8.dp),
        ) {
            Text(
                shown?.let { "${it.number} ${it.direction.label}" } ?: "—",
                style = MaterialTheme.typography.labelMedium,
                color = if (previewing) MaterialTheme.colorScheme.secondary
                else MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                shown?.text.orEmpty(),
                style = MaterialTheme.typography.bodyLarge,
                color = if (previewing) MaterialTheme.colorScheme.secondary
                else MaterialTheme.colorScheme.onSurface,
            )
        }
        IconButton(onClick = onNext) {
            Icon(Icons.Filled.NavigateNext, contentDescription = "Next clue")
        }
    }
}

@Composable
private fun PenToolbar(
    penMode: PenMode,
    letterPadOpen: Boolean,
    onPenMode: (PenMode) -> Unit,
    onToggleLetterPad: () -> Unit,
    onToggleDirection: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        FilterChip(
            selected = penMode == PenMode.WRITE,
            onClick = { onPenMode(PenMode.WRITE) },
            label = { Text("Write") },
            leadingIcon = {
                Icon(Icons.Filled.Create, contentDescription = null, modifier = Modifier.size(18.dp))
            },
        )
        FilterChip(
            selected = penMode == PenMode.ERASE,
            onClick = { onPenMode(PenMode.ERASE) },
            label = { Text("Erase") },
            leadingIcon = {
                Icon(
                    Icons.Filled.Backspace,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
            },
        )
        FilterChip(
            selected = penMode == PenMode.SELECT,
            onClick = { onPenMode(PenMode.SELECT) },
            label = { Text("Select") },
            leadingIcon = {
                Icon(
                    Icons.Filled.TouchApp,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
            },
        )
        Spacer(Modifier.weight(1f))
        IconButton(onClick = onToggleDirection) {
            Icon(Icons.Filled.SwapHoriz, contentDescription = "Across or down")
        }
        IconButton(onClick = onToggleLetterPad) {
            Icon(
                Icons.Filled.Keyboard,
                contentDescription = if (letterPadOpen) "Hide letters" else "Show letters",
                tint = if (letterPadOpen) MaterialTheme.colorScheme.primary
                else MaterialTheme.colorScheme.onSurface,
            )
        }
    }
}

/** A plain A–Z pad: the way in when the pen is put down, or handwriting is unavailable. */
@Composable
private fun LetterPad(onLetter: (Char) -> Unit, onBackspace: () -> Unit) {
    val letters = ('A'..'Z').toList()
    LazyVerticalGrid(
        columns = GridCells.Fixed(7),
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(max = 220.dp)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        contentPadding = PaddingValues(4.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        items(letters) { letter ->
            OutlinedButton(
                onClick = { onLetter(letter) },
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(2.dp),
                modifier = Modifier.height(44.dp),
            ) { Text(letter.toString(), style = MaterialTheme.typography.titleSmall) }
        }
        item {
            OutlinedButton(
                onClick = onBackspace,
                shape = RoundedCornerShape(10.dp),
                contentPadding = PaddingValues(2.dp),
                modifier = Modifier.height(44.dp),
            ) {
                Icon(
                    Icons.Filled.Backspace,
                    contentDescription = "Delete letter",
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}

@Composable
private fun SolveMenu(
    expanded: Boolean,
    onDismiss: () -> Unit,
    onCheck: (Scope) -> Unit,
    onReveal: (Scope) -> Unit,
    onClear: (Scope) -> Unit,
    onRebus: () -> Unit,
    onSettings: () -> Unit,
) {
    DropdownMenu(expanded = expanded, onDismissRequest = onDismiss) {
        DropdownMenuItem(
            text = { Text("Check square") },
            leadingIcon = { Icon(Icons.Filled.Check, contentDescription = null) },
            onClick = { onCheck(Scope.SQUARE); onDismiss() },
        )
        DropdownMenuItem(
            text = { Text("Check entry") },
            onClick = { onCheck(Scope.ENTRY); onDismiss() },
        )
        DropdownMenuItem(
            text = { Text("Check puzzle") },
            onClick = { onCheck(Scope.PUZZLE); onDismiss() },
        )
        HorizontalDivider()
        DropdownMenuItem(
            text = { Text("Reveal square") },
            onClick = { onReveal(Scope.SQUARE); onDismiss() },
        )
        DropdownMenuItem(
            text = { Text("Reveal entry") },
            onClick = { onReveal(Scope.ENTRY); onDismiss() },
        )
        HorizontalDivider()
        DropdownMenuItem(
            text = { Text("Type a rebus square") },
            onClick = { onRebus(); onDismiss() },
        )
        DropdownMenuItem(
            text = { Text("Clear entry") },
            onClick = { onClear(Scope.ENTRY); onDismiss() },
        )
        DropdownMenuItem(
            text = { Text("Clear puzzle") },
            onClick = { onClear(Scope.PUZZLE); onDismiss() },
        )
        HorizontalDivider()
        DropdownMenuItem(
            text = { Text("Pen settings") },
            onClick = { onSettings(); onDismiss() },
        )
    }
}

@Composable
private fun ClueListDialog(
    across: List<Clue>,
    down: List<Clue>,
    selected: Clue?,
    onSelect: (Clue) -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Clues") },
        text = {
            LazyColumn(modifier = Modifier.heightIn(max = 460.dp)) {
                item {
                    Text(
                        "Across",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                items(across, key = { "A${it.number}" }) { clue ->
                    ClueRow(clue, clue == selected, onSelect)
                }
                item {
                    Spacer(Modifier.height(12.dp))
                    Text(
                        "Down",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                items(down, key = { "D${it.number}" }) { clue ->
                    ClueRow(clue, clue == selected, onSelect)
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

@Composable
private fun ClueRow(clue: Clue, selected: Boolean, onSelect: (Clue) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onSelect(clue) }
            .padding(vertical = 6.dp),
    ) {
        Text(
            clue.number.toString(),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.secondary,
            modifier = Modifier.width(32.dp),
        )
        Text(
            clue.text,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
        )
    }
}

@Composable
private fun PenSettingsDialog(
    settings: com.inkcross.app.data.Settings,
    recognizerStatus: RecognizerStatus,
    viewModel: SolveViewModel,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Pen settings") },
        text = {
            Column {
                SettingSwitch(
                    title = "Pen writes, finger selects",
                    subtitle = "Keeps a resting palm or a stray finger from drawing on the grid",
                    checked = settings.stylusOnlyWriting,
                    onChange = viewModel::setStylusOnlyWriting,
                )
                SettingSwitch(
                    title = "Check letters as you write",
                    subtitle = "Marks a square the moment it goes in wrong",
                    checked = settings.checkAsYouGo,
                    onChange = viewModel::setCheckAsYouGo,
                )
                SettingSwitch(
                    title = "Skip finished entries",
                    subtitle = "Next and previous jump over entries already filled in",
                    checked = settings.skipFilledSquares,
                    onChange = viewModel::setSkipFilledSquares,
                )
                Spacer(Modifier.height(12.dp))
                Text("Recognise after", style = MaterialTheme.typography.titleSmall)
                Text(
                    "How long the pen rests before the letters are read",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    com.inkcross.app.data.Settings.settleChoices.forEach { choice ->
                        FilterChip(
                            selected = settings.inkSettleMillis == choice,
                            onClick = { viewModel.setInkSettleMillis(choice) },
                            label = { Text("${choice / 1000f}s") },
                        )
                    }
                }
                Spacer(Modifier.height(12.dp))
                Text(
                    when (recognizerStatus) {
                        is RecognizerStatus.Ready -> "Handwriting recognition is ready."
                        is RecognizerStatus.Downloading -> "Downloading the handwriting model…"
                        is RecognizerStatus.Unavailable ->
                            "Handwriting unavailable: ${recognizerStatus.reason}"
                        else -> "Preparing handwriting recognition…"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.secondary,
                )
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Done") } },
    )
}

@Composable
private fun SettingSwitch(
    title: String,
    subtitle: String,
    checked: Boolean,
    onChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium)
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.secondary,
            )
        }
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
private fun RebusDialog(
    initial: String,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    var text by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Rebus square") },
        text = {
            Column {
                Text(
                    "Some puzzles pack a whole word into one square.",
                    style = MaterialTheme.typography.bodyMedium,
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = text,
                    onValueChange = { text = it },
                    label = { Text("Contents of the square") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(text) }) { Text("Write") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
