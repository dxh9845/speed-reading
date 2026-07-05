package com.speedreading.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import com.speedreading.app.reader.ReaderViewModel
import com.speedreading.app.ui.HomeScreen
import com.speedreading.app.ui.ReaderScreen
import com.speedreading.app.ui.theme.SpeedReadTheme

class MainActivity : ComponentActivity() {

    private val viewModel: ReaderViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) {
            handleIncomingIntent(intent)
        }
        setContent {
            SpeedReadTheme {
                SpeedReadApp(viewModel)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingIntent(intent)
    }

    /** Supports "Share to SpeedRead" and "Open with SpeedRead" from other apps. */
    private fun handleIncomingIntent(intent: Intent?) {
        intent ?: return
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
                val title = intent.getStringExtra(Intent.EXTRA_SUBJECT).orEmpty()
                viewModel.loadPastedText(title, text)
            }

            Intent.ACTION_VIEW -> {
                val uri = intent.data ?: return
                val type = intent.type ?: contentResolver.getType(uri)
                if (type == "application/pdf" || uri.toString().endsWith(".pdf", ignoreCase = true)) {
                    viewModel.loadPdf(uri)
                } else {
                    viewModel.loadTextFile(uri)
                }
            }
        }
    }
}

@Composable
private fun SpeedReadApp(viewModel: ReaderViewModel) {
    val document by viewModel.document.collectAsState()
    var readerOpen by rememberSaveable { mutableStateOf(false) }

    // Open the reader whenever a new document finishes loading.
    LaunchedEffect(document?.id) {
        if (document != null) readerOpen = true
    }

    if (readerOpen && document != null) {
        BackHandler {
            viewModel.pause()
            readerOpen = false
        }
        ReaderScreen(
            viewModel = viewModel,
            onClose = {
                viewModel.pause()
                readerOpen = false
            },
        )
    } else {
        HomeScreen(viewModel)
    }
}
