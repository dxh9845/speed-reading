package com.redpen.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.redpen.app.Picker
import com.redpen.app.data.DriveDoc
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PickerScreen(
    picker: Picker,
    onQuery: (String) -> Unit,
    onMore: () -> Unit,
    onOpen: (String) -> Unit,
    onBack: () -> Unit,
) {
    val list = rememberLazyListState()
    val nearEnd by remember {
        derivedStateOf {
            val info = list.layoutInfo
            (info.visibleItemsInfo.lastOrNull()?.index ?: 0) >= info.totalItemsCount - 8
        }
    }
    LaunchedEffect(nearEnd, picker.next, picker.loading) { if (nearEnd) onMore() }
    LaunchedEffect(picker.query) { list.scrollToItem(0) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Google Docs") },
                navigationIcon = { IconButton(onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
            )
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).imePadding(), Alignment.TopCenter) {
            Column(Modifier.widthIn(max = 640.dp).fillMaxSize().padding(horizontal = 24.dp)) {
                OutlinedTextField(
                    picker.query,
                    onQuery,
                    Modifier.fillMaxWidth().testTag("search"),
                    placeholder = { Text("Search by name") },
                    leadingIcon = { Icon(Icons.Default.Search, null) },
                    trailingIcon = if (picker.query.isEmpty()) null else {
                        { IconButton({ onQuery("") }) { Icon(Icons.Default.Close, "Clear search") } }
                    },
                    singleLine = true,
                )
                Box(Modifier.fillMaxWidth().padding(vertical = 8.dp).height(4.dp)) {
                    if (picker.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
                }
                if (picker.error != null) {
                    Column(Modifier.padding(vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
                        Text(picker.error)
                        OutlinedButton({ onQuery(picker.query) }) { Text("Try again") }
                    }
                } else if (picker.docs.isEmpty() && !picker.loading) {
                    Text(
                        if (picker.query.isBlank()) "There are no Google Docs in this account."
                        else "No Google Docs named “${picker.query.trim()}”.",
                        Modifier.padding(vertical = 16.dp),
                    )
                }
                LazyColumn(Modifier.weight(1f), list) {
                    items(picker.docs, key = { it.id }) { doc ->
                        ListItem(
                            headlineContent = { Text(doc.name, maxLines = 2, overflow = TextOverflow.Ellipsis) },
                            supportingContent = { Text(doc.details()) },
                            // Edits can't be sent to these, so don't let someone mark one up for nothing.
                            modifier = if (doc.writable) Modifier.clickable { onOpen(doc.id) } else Modifier,
                            colors = ListItemDefaults.colors(
                                headlineColor = if (doc.writable) MaterialTheme.colorScheme.onSurface
                                else MaterialTheme.colorScheme.outline,
                            ),
                        )
                        HorizontalDivider()
                    }
                }
            }
        }
    }
}

private val dateFormat = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)

private fun DriveDoc.details(): String = listOfNotNull(
    if (writable) null else "View only, can't be edited",
    modified?.let { "Changed ${dateFormat.format(it.atZone(ZoneId.systemDefault()))}" },
    owner,
).joinToString(" · ")
