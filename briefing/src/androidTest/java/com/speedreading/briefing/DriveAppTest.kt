package com.speedreading.briefing

import android.app.UiAutomation
import android.content.Intent
import android.os.ParcelFileDescriptor
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.speedreading.briefing.capture.ScreenReaderService
import com.speedreading.briefing.core.AppConfig
import com.speedreading.briefing.core.CapturedItem
import com.speedreading.briefing.core.Source
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Drives a pretend chat app through the real accessibility service. Turns the service on for the
 * test and puts the setting back after. The phone must be unlocked.
 */
@RunWith(AndroidJUnit4::class)
class DriveAppTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val app = instrumentation.targetContext.applicationContext as BriefingApp

    // Without this flag, being under test switches every accessibility service off.
    private val shell = instrumentation.getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)
    private val fake = AppConfig(instrumentation.context.packageName, "FakeChat", screen = true)
    private lateinit var before: String

    private fun sh(command: String) =
        ParcelFileDescriptor.AutoCloseInputStream(shell.executeShellCommand(command)).bufferedReader().readText().trim()

    @Before fun turnOn() {
        ScreenReaderService.patience = 8
        before = sh("settings get secure enabled_accessibility_services")
        val mine = "com.speedreading.briefing/com.speedreading.briefing.capture.ScreenReaderService"
        val others = before.split(':').filterNot { it in setOf("", "null", mine) }
        if (ScreenReaderService.instance.value == null) {
            // Starting a test force-stops the app, which disconnects the service. Off and on reconnects it.
            set(others)
            Thread.sleep(1000)
            set(others + mine)
        }
        runBlocking { withTimeout(90_000) { ScreenReaderService.instance.filterNotNull().first() } }
        app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    @After fun restore() {
        ScreenReaderService.patience = 1
        set(before.split(':').filterNot { it in setOf("", "null") })
    }

    private fun set(services: List<String>) {
        if (services.isEmpty()) sh("settings delete secure enabled_accessibility_services")
        else sh("settings put secure enabled_accessibility_services ${services.joinToString(":")}")
    }

    private fun read(config: AppConfig): Pair<List<CapturedItem>, String?> = runBlocking {
        val service = ScreenReaderService.instance.filterNotNull().first()
        val items = mutableListOf<CapturedItem>()
        val problem = service.withStopButton({}) { label -> label("FakeChat"); service.readApp(config, { Log.i("DriveAppTest", it) }) { items += it } }
        items.forEach { Log.i("DriveAppTest", "${it.source} ${it.conversation}: ${it.text.replace('\n', '|')}") }
        Log.i("DriveAppTest", "problem: $problem")
        items to problem
    }

    @Test fun readsTheInboxWithoutOpeningAnything() {
        val (items, problem) = read(fake.copy(pages = 2))
        assertEquals(null, problem)
        assertTrue(items.all { it.source == Source.ROW })
        assertEquals("Ana" to "Are you free Friday?", items[0].conversation to items[0].text)
        assertFalse("adverts are skipped", items.any { it.conversation == "Big Shop" })
        assertTrue("scrolls to a second screen", items.size > 14)
        assertEquals(items.size, items.map { it.id }.distinct().size)
    }

    @Test fun opensOnlyUnreadConversationsAndComesBack() {
        val (items, problem) = read(fake.copy(open = 5))
        assertEquals(null, problem)
        val opened = items.filter { it.source == Source.OPENED }
        assertEquals(listOf("Ana", "Cy", "Zed"), opened.map { it.conversation })
        val lines = opened[0].text.lines()
        assertEquals(listOf("Ana line 0", "Ana line 1", "Me: Reply 2"), lines.take(3))
        assertTrue("scrolls inside the conversation", lines.size > 20)
        assertEquals("no line twice", lines.size, lines.distinct().size)
        assertFalse("never reads drafts or taps buttons", items.any { "draft" in it.text || "TAPPED" in it.text })
    }

    @Test fun aFullRunReturnsToBriefingAndShowsTheMessages() = runBlocking {
        val settings = app.vault.settings.value
        val messages = app.vault.messages.value
        try {
            app.vault.updateSettings { it.copy(apps = listOf(fake)) }
            app.runner.start()
            withTimeout(400_000) { while (app.runner.state.value.running) delay(200) }
            Log.i("DriveAppTest", "notices: ${app.runner.state.value.notices}")
            assertTrue(app.vault.messages.value.items.any { it.conversation == "Ana" })
            assertTrue("Briefing is in front again", app.runner.foreground.value)
        } finally {
            app.vault.updateSettings { settings }
            app.vault.updateMessages { messages }
        }
    }
}
