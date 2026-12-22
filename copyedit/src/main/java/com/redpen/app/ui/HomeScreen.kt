package com.redpen.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.redpen.app.data.SavedDoc

@Composable
fun HomeScreen(
    recents: List<SavedDoc>,
    onBrowse: () -> Unit,
    onOpenLink: (String) -> Unit,
    onOpen: (String) -> Unit,
    onForget: (String) -> Unit,
    onPractice: () -> Unit,
) {
    var link by rememberSaveable { mutableStateOf("") }
    var forgetting by remember { mutableStateOf<SavedDoc?>(null) }

    Scaffold { padding ->
        Box(Modifier.fillMaxSize().padding(padding), Alignment.TopCenter) {
            LazyColumn(
                Modifier.widthIn(max = 640.dp).fillMaxSize(),
                contentPadding = PaddingValues(24.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                item { Text("Red Pen", style = MaterialTheme.typography.headlineLarge) }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Button(onBrowse) { Text("Choose from Google Drive") }
                        TextButton(onPractice) { Text("Try the practice page") }
                    }
                }
                item {
                    OutlinedTextField(
                        link,
                        { link = it },
                        Modifier.fillMaxWidth(),
                        label = { Text("Or paste a Google Docs link") },
                        trailingIcon = { TextButton({ onOpenLink(link) }, enabled = link.isNotBlank()) { Text("Open") } },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                        keyboardActions = KeyboardActions(onGo = { onOpenLink(link) }),
                    )
                }
                if (recents.isNotEmpty()) item {
                    Text("Recent", Modifier.padding(top = 16.dp), style = MaterialTheme.typography.titleMedium)
                }
                items(recents, key = { it.doc.id }) { saved ->
                    ListItem(
                        headlineContent = { Text(saved.doc.title) },
                        supportingContent = if (saved.edits.isEmpty()) null else {
                            { Text("${saved.edits.size} unsent", color = MaterialTheme.colorScheme.primary) }
                        },
                        trailingContent = {
                            IconButton({ if (saved.edits.isEmpty()) onForget(saved.doc.id) else forgetting = saved }) {
                                Icon(Icons.Default.Close, "Remove ${saved.doc.title} from this list")
                            }
                        },
                        modifier = Modifier.clickable { onOpen(saved.doc.id) },
                    )
                    HorizontalDivider()
                }
            }
        }
    }

    forgetting?.let { saved ->
        AlertDialog(
            onDismissRequest = { forgetting = null },
            title = { Text("Discard unsent edits?") },
            text = { Text("“${saved.doc.title}” has ${saved.edits.size} unsent. Removing it from the list deletes them. The Google Doc isn't affected.") },
            confirmButton = { TextButton({ onForget(saved.doc.id); forgetting = null }) { Text("Discard") } },
            dismissButton = { TextButton({ forgetting = null }) { Text("Keep") } },
        )
    }
}
