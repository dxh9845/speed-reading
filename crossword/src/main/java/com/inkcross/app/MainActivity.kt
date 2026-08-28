package com.inkcross.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.fillMaxSize
import androidx.activity.compose.BackHandler
import com.inkcross.app.ui.LibraryScreen
import com.inkcross.app.ui.LibraryViewModel
import com.inkcross.app.ui.SolveScreen
import com.inkcross.app.ui.SolveViewModel
import com.inkcross.app.ui.theme.InkCrossTheme

class MainActivity : ComponentActivity() {

    private val libraryViewModel: LibraryViewModel by viewModels()
    private val solveViewModel: SolveViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleViewIntent(intent)
        setContent {
            InkCrossTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    var openPuzzle by remember { mutableStateOf<String?>(null) }

                    BackHandler(enabled = openPuzzle != null) {
                        solveViewModel.close()
                        openPuzzle = null
                        libraryViewModel.refresh()
                    }

                    val id = openPuzzle
                    if (id == null) {
                        LibraryScreen(
                            viewModel = libraryViewModel,
                            onOpenPuzzle = { openPuzzle = it },
                        )
                    } else {
                        SolveScreen(
                            puzzleId = id,
                            viewModel = solveViewModel,
                            darkTheme = isSystemInDarkTheme(),
                            onBack = {
                                solveViewModel.close()
                                openPuzzle = null
                                libraryViewModel.refresh()
                            },
                        )
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleViewIntent(intent)
    }

    /** A puzzle file opened from another app is imported and then opened for solving. */
    private fun handleViewIntent(intent: Intent?) {
        if (intent?.action != Intent.ACTION_VIEW) return
        val uri = intent.data ?: return
        // Clear it so a configuration change does not import the same file twice.
        intent.data = null
        libraryViewModel.importFromFile(uri)
    }

    override fun onPause() {
        solveViewModel.onPaused()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        solveViewModel.onResumed()
    }
}
