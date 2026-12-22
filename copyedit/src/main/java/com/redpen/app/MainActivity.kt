package com.redpen.app

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.MotionEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.redpen.app.ui.EditorScreen
import com.redpen.app.ui.EntryDialog
import com.redpen.app.ui.HomeScreen
import com.redpen.app.ui.PickerScreen
import com.redpen.app.ui.RedPenTheme

class MainActivity : ComponentActivity() {
    private val vm: AppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) handleShare(intent)
        setContent { RedPenTheme { App(vm) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleShare(intent)
    }

    /**
     * Samsung devices report S Pen strokes made with the side button held under private action codes,
     * which Compose ignores. Turn them back into the standard ones; the button state stays set.
     */
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        when (event.action) {
            211 -> event.action = MotionEvent.ACTION_DOWN
            212 -> event.action = MotionEvent.ACTION_UP
            213 -> event.action = MotionEvent.ACTION_MOVE
            214 -> event.action = MotionEvent.ACTION_CANCEL
        }
        return super.dispatchTouchEvent(event)
    }

    private fun handleShare(intent: Intent) {
        if (intent.action == Intent.ACTION_SEND) intent.getStringExtra(Intent.EXTRA_TEXT)?.let(vm::openLink)
    }
}

@Composable
fun App(vm: AppViewModel) {
    val state by vm.state.collectAsStateWithLifecycle()
    val consent by vm.auth.consent.collectAsStateWithLifecycle()
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
        vm.auth.consentFinished(it.data.takeIf { _ -> it.resultCode == Activity.RESULT_OK })
    }
    LaunchedEffect(consent) {
        consent?.let {
            vm.auth.consentShown()
            launcher.launch(IntentSenderRequest.Builder(it.intentSender).build())
        }
    }

    val open = state.open
    val picker = state.picker
    if (open == null && picker != null) {
        BackHandler(onBack = vm::closePicker)
        PickerScreen(picker, { vm.find(it) }, vm::findMore, vm::open, vm::closePicker)
    } else if (open == null) {
        HomeScreen(state.recents, vm::showPicker, vm::openLink, vm::open, vm::forget, vm::openPractice)
    } else {
        BackHandler(onBack = vm::close)
        EditorScreen(
            open, state.hint, vm.handwriting, vm::hintShown, vm::hint, vm::onMark, vm::onWritten, vm::editExisting, vm::remove,
            vm::undo, vm::setMode, vm::selectTab, vm::send, vm::close,
        )
        state.entry?.let { entry ->
            EntryDialog(
                entry, open.current, vm.handwriting, vm::submit,
                onRemove = { (entry as? Entry.Existing)?.let { vm.remove(listOf(it.edit)) } },
                onDismiss = vm::dismissEntry,
            )
        }
    }

    state.busy?.let { label ->
        Dialog({}) {
            Surface(shape = RoundedCornerShape(16.dp)) {
                Row(Modifier.padding(24.dp), Arrangement.spacedBy(20.dp), Alignment.CenterVertically) {
                    CircularProgressIndicator()
                    Text(label)
                }
            }
        }
    }
    state.error?.let { message ->
        AlertDialog(
            onDismissRequest = vm::dismissError,
            text = { SelectionContainer { Text(message) } },
            confirmButton = { TextButton(vm::dismissError) { Text("OK") } },
        )
    }
}
