package com.speedreading.app.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.speedreading.app.data.FocusMode
import com.speedreading.app.data.ReaderSettings
import com.speedreading.app.reader.DocumentState
import com.speedreading.app.reader.Pacing
import com.speedreading.app.reader.Paragraph
import com.speedreading.app.reader.ReaderViewModel
import com.speedreading.app.reader.Token
import com.speedreading.app.reader.Tokenizer

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReaderScreen(viewModel: ReaderViewModel, onClose: () -> Unit) {
    val document by viewModel.document.collectAsState()
    val chunkIndex by viewModel.chunkIndex.collectAsState()
    val isPlaying by viewModel.isPlaying.collectAsState()
    val settings by viewModel.settings.collectAsState()
    var showSettings by remember { mutableStateOf(false) }

    val doc = document ?: return
    val currentTokenRange = doc.chunks.getOrNull(chunkIndex)

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(doc.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
                },
                navigationIcon = {
                    IconButton(onClick = onClose) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = { showSettings = true }) {
                        Icon(Icons.Filled.Tune, contentDescription = "Reading settings")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            Box(modifier = Modifier.weight(1f)) {
                when (settings.focusMode) {
                    FocusMode.RSVP -> RsvpPane(
                        doc = doc,
                        tokenRange = currentTokenRange,
                        isPlaying = isPlaying,
                        settings = settings,
                        onTap = viewModel::togglePlay,
                    )

                    FocusMode.HIGHLIGHT, FocusMode.BIONIC -> FullTextPane(
                        doc = doc,
                        currentTokenRange = currentTokenRange,
                        bionic = settings.focusMode == FocusMode.BIONIC,
                        fontScale = settings.fontScale,
                        onTokenTap = { tokenIndex ->
                            viewModel.pause()
                            viewModel.seekToToken(tokenIndex)
                        },
                    )
                }
            }

            ReaderControls(
                doc = doc,
                chunkIndex = chunkIndex,
                isPlaying = isPlaying,
                settings = settings,
                onSeek = viewModel::seekToChunk,
                onTogglePlay = viewModel::togglePlay,
                onRestart = viewModel::restart,
                onSkipSentence = viewModel::skipSentence,
                onUpdateSettings = viewModel::updateSettings,
            )
        }
    }

    if (showSettings) {
        ReaderSettingsDialog(
            settings = settings,
            onUpdateSettings = viewModel::updateSettings,
            onDismiss = { showSettings = false },
        )
    }
}

// --- RSVP mode ---

@Composable
private fun RsvpPane(
    doc: DocumentState,
    tokenRange: IntRange?,
    isPlaying: Boolean,
    settings: ReaderSettings,
    onTap: () -> Unit,
) {
    val tokens = tokenRange?.let { doc.tokens.subList(it.first, it.last + 1) } ?: emptyList()
    val guideColor = MaterialTheme.colorScheme.outline
    val interactionSource = remember { MutableInteractionSource() }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .clickable(interactionSource = interactionSource, indication = null, onClick = onTap),
        contentAlignment = Alignment.Center,
    ) {
        if (settings.showGuides) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val centerX = size.width / 2f
                val centerY = size.height / 2f
                val half = 56.dp.toPx()
                val inset = size.width * 0.08f
                val notch = 12.dp.toPx()
                drawLine(
                    guideColor,
                    Offset(inset, centerY - half),
                    Offset(size.width - inset, centerY - half),
                    strokeWidth = 2f,
                )
                drawLine(
                    guideColor,
                    Offset(inset, centerY + half),
                    Offset(size.width - inset, centerY + half),
                    strokeWidth = 2f,
                )
                drawLine(
                    guideColor,
                    Offset(centerX, centerY - half),
                    Offset(centerX, centerY - half + notch),
                    strokeWidth = 4f,
                )
                drawLine(
                    guideColor,
                    Offset(centerX, centerY + half),
                    Offset(centerX, centerY + half - notch),
                    strokeWidth = 4f,
                )
            }
        }

        if (tokens.size == 1) {
            OrpWord(
                word = tokens.first().text,
                fontScale = settings.fontScale,
                anchorOrp = settings.anchorOrp,
            )
        } else if (tokens.isNotEmpty()) {
            Text(
                text = tokens.joinToString(" ") { it.text },
                fontSize = (30 * settings.fontScale).sp,
                fontWeight = FontWeight.Medium,
                fontFamily = FontFamily.Monospace,
                textAlign = TextAlign.Center,
                maxLines = 2,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
            )
        }

        if (!isPlaying) {
            Text(
                text = "Tap to ${if (tokenRange == null) "start" else "resume"}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.secondary,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 24.dp),
            )
        }
    }
}

/**
 * A single word with its ORP letter tinted. Centered in the line by default;
 * with [anchorOrp] the ORP letter is pinned to the crosshair instead, so the
 * focus letter never moves between words.
 */
@Composable
private fun OrpWord(word: String, fontScale: Float, anchorOrp: Boolean) {
    val pivot = Pacing.orpIndex(word).coerceAtMost(word.length - 1)
    val fontSize = (38 * fontScale).sp
    val pivotColor = MaterialTheme.colorScheme.tertiary

    if (anchorOrp) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = word.substring(0, pivot),
                fontSize = fontSize,
                fontWeight = FontWeight.Medium,
                fontFamily = FontFamily.Monospace,
                textAlign = TextAlign.End,
                maxLines = 1,
                softWrap = false,
                modifier = Modifier.weight(1f),
            )
            Text(
                text = word[pivot].toString(),
                fontSize = fontSize,
                fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.Monospace,
                color = pivotColor,
                maxLines = 1,
                softWrap = false,
            )
            Text(
                text = word.substring(pivot + 1),
                fontSize = fontSize,
                fontWeight = FontWeight.Medium,
                fontFamily = FontFamily.Monospace,
                textAlign = TextAlign.Start,
                maxLines = 1,
                softWrap = false,
                modifier = Modifier.weight(1f),
            )
        }
    } else {
        Text(
            text = buildAnnotatedString {
                append(word.substring(0, pivot))
                withStyle(SpanStyle(color = pivotColor, fontWeight = FontWeight.Bold)) {
                    append(word[pivot].toString())
                }
                append(word.substring(pivot + 1))
            },
            fontSize = fontSize,
            fontWeight = FontWeight.Medium,
            fontFamily = FontFamily.Monospace,
            textAlign = TextAlign.Center,
            maxLines = 1,
            softWrap = false,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        )
    }
}

// --- Highlight / Bionic modes ---

@Composable
private fun FullTextPane(
    doc: DocumentState,
    currentTokenRange: IntRange?,
    bionic: Boolean,
    fontScale: Float,
    onTokenTap: (Int) -> Unit,
) {
    val listState = rememberLazyListState()
    val currentParagraph = currentTokenRange?.let {
        Tokenizer.paragraphIndexForToken(doc.paragraphs, it.first)
    } ?: -1

    LaunchedEffect(currentParagraph, doc.id) {
        if (currentParagraph >= 0) {
            val viewport = listState.layoutInfo.viewportSize.height
            listState.animateScrollToItem(
                index = currentParagraph,
                scrollOffset = -(viewport / 4),
            )
        }
    }

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(
            horizontal = 20.dp,
            vertical = 16.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        itemsIndexed(doc.paragraphs, key = { index, _ -> index }) { index, paragraph ->
            ParagraphText(
                paragraph = paragraph,
                tokens = doc.tokens,
                highlightRange = if (index == currentParagraph) currentTokenRange else null,
                bionic = bionic,
                fontScale = fontScale,
                onTokenTap = onTokenTap,
            )
        }
    }
}

@Composable
private fun ParagraphText(
    paragraph: Paragraph,
    tokens: List<Token>,
    highlightRange: IntRange?,
    bionic: Boolean,
    fontScale: Float,
    onTokenTap: (Int) -> Unit,
) {
    val highlightBackground = MaterialTheme.colorScheme.primaryContainer
    val highlightColor = MaterialTheme.colorScheme.onPrimaryContainer
    val dimColor = MaterialTheme.colorScheme.onSurface.copy(
        alpha = if (bionic) 0.55f else 1f,
    )

    val annotated = remember(paragraph, bionic, highlightRange, highlightBackground) {
        buildParagraphString(
            paragraph = paragraph,
            tokens = tokens,
            highlightRange = highlightRange,
            bionic = bionic,
            dimColor = dimColor,
            highlightBackground = highlightBackground,
            highlightColor = highlightColor,
        )
    }

    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }

    Text(
        text = annotated,
        fontSize = (17 * fontScale).sp,
        lineHeight = (27 * fontScale).sp,
        onTextLayout = { layout = it },
        modifier = Modifier
            .fillMaxWidth()
            .pointerInput(paragraph) {
                detectTapGestures { position ->
                    val currentLayout = layout ?: return@detectTapGestures
                    val charOffset = currentLayout.getOffsetForPosition(position)
                    val absoluteChar = paragraph.charStart + charOffset
                    val token = paragraph.tokenRange.firstOrNull { i ->
                        absoluteChar <= tokens[i].charEnd
                    } ?: paragraph.tokenRange.last
                    onTokenTap(token)
                }
            },
    )
}

private fun buildParagraphString(
    paragraph: Paragraph,
    tokens: List<Token>,
    highlightRange: IntRange?,
    bionic: Boolean,
    dimColor: Color,
    highlightBackground: Color,
    highlightColor: Color,
): AnnotatedString = buildAnnotatedString {
    for (i in paragraph.tokenRange) {
        if (i != paragraph.tokenRange.first) append(' ')
        val word = tokens[i].text
        val highlighted = highlightRange != null && i in highlightRange

        val baseStyle = when {
            highlighted -> SpanStyle(
                background = highlightBackground,
                color = highlightColor,
                fontWeight = if (bionic) null else FontWeight.Bold,
            )

            else -> SpanStyle(color = dimColor)
        }

        withStyle(baseStyle) {
            if (bionic) {
                val boldEnd = Pacing.bionicPrefixEnd(word)
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) {
                    append(word.substring(0, boldEnd))
                }
                append(word.substring(boldEnd))
            } else {
                append(word)
            }
        }
    }
}

// --- Controls ---

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReaderControls(
    doc: DocumentState,
    chunkIndex: Int,
    isPlaying: Boolean,
    settings: ReaderSettings,
    onSeek: (Int) -> Unit,
    onTogglePlay: () -> Unit,
    onRestart: () -> Unit,
    onSkipSentence: (forward: Boolean) -> Unit,
    onUpdateSettings: ((ReaderSettings) -> ReaderSettings) -> Unit,
) {
    val lastChunk = (doc.chunks.size - 1).coerceAtLeast(1)
    val currentToken = doc.chunks.getOrNull(chunkIndex)?.first ?: 0
    val percent = ((currentToken + 1) * 100 / doc.tokens.size.coerceAtLeast(1)).coerceIn(0, 100)
    val minutesLeft = Pacing.minutesRemaining(doc.tokens.size, currentToken, settings.wpm)

    Surface(tonalElevation = 3.dp) {
        Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            // Progress
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "$percent%",
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.width(40.dp),
                )
                Slider(
                    value = chunkIndex.toFloat().coerceIn(0f, lastChunk.toFloat()),
                    onValueChange = { onSeek(it.toInt()) },
                    valueRange = 0f..lastChunk.toFloat(),
                    modifier = Modifier.weight(1f),
                )
                Text(
                    "~${minutesLeft}m",
                    style = MaterialTheme.typography.labelMedium,
                    textAlign = TextAlign.End,
                    modifier = Modifier.width(44.dp),
                )
            }

            // Transport
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onRestart) {
                    Icon(Icons.Filled.Replay, contentDescription = "Restart")
                }
                Spacer(Modifier.width(8.dp))
                IconButton(onClick = { onSkipSentence(false) }) {
                    Icon(Icons.Filled.SkipPrevious, contentDescription = "Previous sentence")
                }
                Spacer(Modifier.width(12.dp))
                FilledIconButton(
                    onClick = onTogglePlay,
                    modifier = Modifier.size(64.dp),
                ) {
                    Icon(
                        imageVector = if (isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                        contentDescription = if (isPlaying) "Pause" else "Play",
                        modifier = Modifier.size(32.dp),
                    )
                }
                Spacer(Modifier.width(12.dp))
                IconButton(onClick = { onSkipSentence(true) }) {
                    Icon(Icons.Filled.SkipNext, contentDescription = "Next sentence")
                }
                Spacer(Modifier.width(8.dp))
                // Balance the restart button so play stays centered.
                Spacer(Modifier.size(48.dp))
            }

            // Speed
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(
                    onClick = {
                        onUpdateSettings { it.copy(wpm = it.wpm - ReaderSettings.WPM_STEP) }
                    },
                ) {
                    Icon(Icons.Filled.Remove, contentDescription = "Slower")
                }
                Slider(
                    value = settings.wpm.toFloat(),
                    onValueChange = { value ->
                        val snapped =
                            (value / ReaderSettings.WPM_STEP).toInt() * ReaderSettings.WPM_STEP
                        onUpdateSettings { it.copy(wpm = snapped) }
                    },
                    valueRange = ReaderSettings.MIN_WPM.toFloat()..ReaderSettings.MAX_WPM.toFloat(),
                    modifier = Modifier.weight(1f),
                )
                IconButton(
                    onClick = {
                        onUpdateSettings { it.copy(wpm = it.wpm + ReaderSettings.WPM_STEP) }
                    },
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Faster")
                }
                Text(
                    "${settings.wpm}\nwpm",
                    style = MaterialTheme.typography.labelMedium,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.width(44.dp),
                )
            }

            Spacer(Modifier.height(4.dp))

            // Focus mode
            SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                FocusMode.entries.forEachIndexed { index, mode ->
                    SegmentedButton(
                        selected = settings.focusMode == mode,
                        onClick = { onUpdateSettings { it.copy(focusMode = mode) } },
                        shape = SegmentedButtonDefaults.itemShape(
                            index = index,
                            count = FocusMode.entries.size,
                        ),
                    ) {
                        Text(
                            when (mode) {
                                FocusMode.RSVP -> "RSVP"
                                FocusMode.HIGHLIGHT -> "Highlight"
                                FocusMode.BIONIC -> "Bionic"
                            },
                            maxLines = 1,
                        )
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            // Chunk size
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "Words at once",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.secondary,
                    modifier = Modifier.weight(1f),
                )
                (1..ReaderSettings.MAX_CHUNK).forEach { size ->
                    FilterChip(
                        selected = settings.chunkSize == size,
                        onClick = { onUpdateSettings { it.copy(chunkSize = size) } },
                        label = { Text("$size") },
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
            }
        }
    }
}

// --- Settings dialog ---

@Composable
private fun ReaderSettingsDialog(
    settings: ReaderSettings,
    onUpdateSettings: ((ReaderSettings) -> ReaderSettings) -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Reading settings") },
        text = {
            Column {
                SettingSwitchRow(
                    title = "Smart pacing",
                    subtitle = "Pause longer at punctuation, numbers, and long words",
                    checked = settings.smartPacing,
                    onCheckedChange = { checked ->
                        onUpdateSettings { it.copy(smartPacing = checked) }
                    },
                )
                SettingSwitchRow(
                    title = "Focal guides",
                    subtitle = "Show the crosshair lines in RSVP mode",
                    checked = settings.showGuides,
                    onCheckedChange = { checked ->
                        onUpdateSettings { it.copy(showGuides = checked) }
                    },
                )
                SettingSwitchRow(
                    title = "Anchor focus letter",
                    subtitle = "Pin the tinted letter to the crosshair instead of centering each word",
                    checked = settings.anchorOrp,
                    onCheckedChange = { checked ->
                        onUpdateSettings { it.copy(anchorOrp = checked) }
                    },
                )
                Spacer(Modifier.height(12.dp))
                Text("Text size", style = MaterialTheme.typography.titleSmall)
                Slider(
                    value = settings.fontScale,
                    onValueChange = { value ->
                        onUpdateSettings { it.copy(fontScale = value) }
                    },
                    valueRange = ReaderSettings.MIN_FONT_SCALE..ReaderSettings.MAX_FONT_SCALE,
                )
                Text(
                    "Sample Aa",
                    fontSize = (17 * settings.fontScale).sp,
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Done") }
        },
    )
}

@Composable
private fun SettingSwitchRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.secondary,
            )
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
