package com.speedreading.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.FastForward
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import com.speedreading.app.reader.ReaderViewModel

private const val SAMPLE_TITLE = "How speed reading works"
private const val SAMPLE_TEXT = """
Most people read at around 200 to 250 words per minute. The bottleneck is not your brain; it is your eyes. Ordinary reading is a series of jumps called saccades, and every jump costs time. Your eyes also drift back to words you have already read, which can eat up to a third of your reading time.

Rapid Serial Visual Presentation, or RSVP, removes the jumps entirely. Words appear one at a time at a fixed focal point, so your eyes never have to move. With the motion cost gone, most readers can comfortably double their pace after a little practice.

The red letter you see in RSVP mode marks the optimal recognition point. Skilled readers do not fixate on the middle of a word; they land slightly left of center, where word recognition is fastest. Anchoring that letter at the focal point keeps every word aligned with how your eyes naturally work.

Highlight mode keeps the full page visible and sweeps a moving highlight through the text, which preserves context and layout. Bionic mode bolds the first letters of each word, giving your eyes strong anchors to glide across.

Start around 300 words per minute, and raise the speed in small steps as it starts to feel slow. Comprehension tends to lag a step behind speed, so give each new pace a page or two before pushing on. Happy reading!
"""

@Composable
fun HomeScreen(viewModel: ReaderViewModel) {
    val isLoading by viewModel.isLoading.collectAsState()
    val error by viewModel.error.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    var showPasteDialog by remember { mutableStateOf(false) }

    val pdfLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri -> uri?.let(viewModel::loadPdf) }

    val textLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri -> uri?.let(viewModel::loadTextFile) }

    LaunchedEffect(error) {
        error?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.dismissError()
        }
    }

    Scaffold(snackbarHost = { SnackbarHost(snackbarHostState) }) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(
                imageVector = Icons.Filled.FastForward,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(56.dp),
            )
            Spacer(Modifier.height(12.dp))
            Text("SpeedRead", style = MaterialTheme.typography.headlineLarge)
            Text(
                "Read faster with RSVP, guided highlighting, and bionic text",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.secondary,
            )
            Spacer(Modifier.height(32.dp))

            if (isLoading) {
                CircularProgressIndicator()
                Spacer(Modifier.height(12.dp))
                Text(
                    "Extracting text…",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.secondary,
                )
            } else {
                SourceCard(
                    icon = Icons.Filled.PictureAsPdf,
                    title = "Open a PDF",
                    subtitle = "Extracts the text and streams it to you",
                ) { pdfLauncher.launch(arrayOf("application/pdf")) }

                SourceCard(
                    icon = Icons.Filled.Description,
                    title = "Open a text file",
                    subtitle = "Plain text, Markdown, subtitles…",
                ) { textLauncher.launch(arrayOf("text/*")) }

                SourceCard(
                    icon = Icons.Filled.ContentPaste,
                    title = "Paste text",
                    subtitle = "Read anything on your clipboard",
                ) { showPasteDialog = true }

                SourceCard(
                    icon = Icons.AutoMirrored.Filled.MenuBook,
                    title = "Try the sample",
                    subtitle = "A short primer on speed reading",
                ) { viewModel.loadPastedText(SAMPLE_TITLE, SAMPLE_TEXT.trimIndent()) }
            }
        }
    }

    if (showPasteDialog) {
        PasteTextDialog(
            onDismiss = { showPasteDialog = false },
            onConfirm = { title, text ->
                showPasteDialog = false
                viewModel.loadPastedText(title, text)
            },
        )
    }
}

@Composable
private fun SourceCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
) {
    Card(
        onClick = onClick,
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceVariant,
        ),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(32.dp),
            )
            Spacer(Modifier.width(16.dp))
            Column {
                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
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
private fun PasteTextDialog(
    onDismiss: () -> Unit,
    onConfirm: (title: String, text: String) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var text by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Paste text") },
        text = {
            Column {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title (optional)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = text,
                    onValueChange = { text = it },
                    label = { Text("Text to read") },
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 160.dp, max = 280.dp),
                )
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onConfirm(title, text) },
                enabled = text.isNotBlank(),
            ) { Text("Read") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}
