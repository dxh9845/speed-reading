package com.redpen.app

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import androidx.activity.viewModels
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import com.redpen.app.data.DocFinder
import com.redpen.app.data.DriveDoc
import com.redpen.app.data.DrivePage
import com.redpen.app.data.UserFacingException
import java.io.File
import java.time.Duration
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w800dp-h1100dp-xhdpi")
class PickerTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()
    private val vm by lazy { rule.activity.viewModels<AppViewModel>().value }
    private val asked = mutableListOf<Pair<String, String?>>()

    private fun doc(i: Int, name: String, owner: String? = null, writable: Boolean = true) =
        DriveDoc("id$i", name, Instant.parse("2026-12-${10 + i}T12:00:00Z"), owner, writable)

    private fun browse(finder: DocFinder) {
        vm.finder = finder
        rule.onNodeWithText("Choose from Google Drive").performClick()
        settle()
    }

    private fun settle() {
        // Get past the pause that waits for typing to finish.
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(500))
        rule.waitUntil(5000) { vm.state.value.picker?.loading != true }
        rule.waitForIdle()
    }

    private fun shot(name: String) {
        val dir = System.getenv("SCREENSHOT_DIR") ?: return
        val view = rule.activity.window.decorView
        rule.runOnUiThread {
            val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            File(dir, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }

    @Test fun `lists pages and searches`() {
        shot("home")
        browse { name, page ->
            asked += name to page
            when {
                name == "essay" -> DrivePage(listOf(doc(4, "Essay draft")), null)
                page == null -> DrivePage(listOf(doc(1, "Chapter one"), doc(2, "Style guide", "Sam", false)), "p2")
                else -> DrivePage(listOf(doc(2, "Style guide", "Sam", false), doc(3, "Letter", "Ana")), null)
            }
        }
        // A short first page fetches the next by itself, and a file on both is listed once.
        rule.waitUntil(5000) { vm.state.value.picker!!.docs.size == 3 }
        settle()
        assertEquals(listOf("" to null, "" to "p2"), asked)
        shot("picker")
        rule.onNode(hasText("Letter") and hasClickAction()).assertExists()
        rule.onNode(hasText("Style guide") and hasClickAction()).assertDoesNotExist()

        rule.onNodeWithTag("search").performTextInput("essay")
        settle()
        rule.onNodeWithText("Essay draft").assertExists()
        rule.onNodeWithText("Letter").assertDoesNotExist()
        rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }
        rule.waitForIdle()
        assertNull(vm.state.value.picker)
    }

    @Test fun `an error can be retried`() {
        var fail = true
        browse { _, _ ->
            if (fail) throw UserFacingException("Google refused access.")
            DrivePage(listOf(doc(1, "Chapter one")), null)
        }
        rule.onNodeWithText("Google refused access.").assertExists()
        fail = false
        rule.onNodeWithText("Try again").performClick()
        settle()
        rule.onNodeWithText("Chapter one").assertExists()
    }
}
