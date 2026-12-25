package com.speedreading.briefing

import com.speedreading.briefing.core.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZonedDateTime

class BriefingTest {
    private val hour = 3_600_000L
    private fun item(title: String, text: String, time: Long = 0, source: Source = Source.NOTIFICATION, sender: String? = null, pkg: String = "p") =
        CapturedItem(sha(pkg, title, text, "$time", source.name), pkg, "App", title, sender, text, time, source)

    private fun messages(items: List<CapturedItem>, category: Category?) = Messages(
        items,
        if (category == null) emptyMap()
        else Briefings.conversations(items).associate { it.key to TriageRecord(it.hash, Triage(category, summary = "s"), it.promptKey) },
    )

    @Test fun `reposted notifications are stored once`() {
        val a = item("Ana", "hi", 1)
        assertEquals(2, Briefings.add(listOf(a), listOf(a, item("Ana", "you there?", 2))).size)
    }

    @Test fun `the same message from a notification, a row and a screen appears once`() {
        val c = Briefings.conversations(listOf(
            item("Ana", "Lunch on Friday at noon?", 1),
            item("ana ", "Lunch on Friday…", 2, Source.ROW),
            item("Ana", "Hello\nLunch on Friday at noon?", 3, Source.OPENED),
        )).single()
        assertEquals("Hello\nLunch on Friday at noon?", c.transcript)
    }

    @Test fun `repeated short messages are all kept`() {
        assertEquals("ok\nok", Briefings.conversations(listOf(item("Ana", "ok", 1), item("Ana", "ok", 2))).single().transcript)
    }

    @Test fun `rereading a conversation replaces the earlier reading`() {
        val r = Briefings.add(listOf(item("Ana", "a", 1, Source.OPENED), item("Ben", "b", 1, Source.OPENED)), listOf(item("Ana", "a\nc", 2, Source.OPENED)))
        assertEquals(listOf("b", "a\nc"), r.map { it.text })
    }

    @Test fun `expired messages go, with their summaries, and per-app limits apply`() {
        val s = Settings(apps = listOf(AppConfig("signal", "Signal", retentionHours = 1)), retentionHours = 48)
        val m = messages(listOf(item("Ana", "x", 0, pkg = "signal"), item("Ben", "y", 0)), Category.FYI)
        val later = Briefings.expire(m, s, 2 * hour)
        assertEquals(listOf("Ben"), later.items.map { it.conversation })
        assertEquals(1, later.results.size)
        val gone = Briefings.expire(m, s, 48 * hour)
        assertTrue(gone.items.isEmpty() && gone.results.isEmpty())
    }

    private fun appWith(vararg skip: String, notes: String = "") =
        Settings(apps = listOf(AppConfig("p", "App", skip = skip.toList(), notes = notes)))

    @Test fun `skip phrases hide rows, whole screens and single lines, on whole words only`() {
        val items = listOf(
            item("Enter your PIN", "To help you remember it"),
            item("App", "Welcome\nEnter PIN\nForgot?", source = Source.OPENED),
            item("Ana", "Going shopping?\nMy pin is stuck\nCall me", source = Source.OPENED),
        )
        val c = Briefings.conversations(items, appWith("pin")).single()
        assertEquals("Going shopping?\nCall me", c.transcript)
        assertEquals(3, Briefings.conversations(items, appWith(" ")).size)
    }

    @Test fun `new notes redo the summary, except for things already done`() {
        val m = messages(listOf(item("Ana", "x")), Category.TO_DO)
        assertEquals(0, Briefings.pending(m, appWith()).size)
        val s = appWith(notes = "Ana is never urgent")
        val c = Briefings.pending(m, s).single()
        assertEquals("Ana is never urgent", c.notes)
        assertEquals(0, Briefings.pending(m.copy(results = m.results.mapValues { it.value.copy(notes = c.promptKey) }), s).size)
        val done = m.copy(done = setOf(c.hash))
        assertEquals(0, Briefings.pending(done, s).size)
        assertEquals(1, Briefings.build(Briefings.expire(done, s, 1), s).done.size)
    }

    @Test fun `a chosen topic wins over the AI, and filters`() {
        val items = listOf(item("Ana", "x"), item("Bank", "y"))
        val m = messages(items, Category.FYI).let { m -> m.copy(results = m.results.mapValues { it.value.copy(triage = it.value.triage.copy(topic = Topic.NEWS)) }) }
        val b = Briefings.build(m, Settings(topics = mapOf(items[1].key to Topic.MONEY)))
        assertEquals(mapOf(Topic.MONEY to 1, Topic.NEWS to 1), b.topics)
        assertEquals(listOf("Bank"), b.only(Topic.MONEY).fyi.map { it.conversation.title })
        assertEquals(2, b.only(null).fyi.size)
    }

    @Test fun `an inbox row that is still there stays, and stays done`() {
        val old = item("Ana", "x", 0, Source.ROW)
        val m = messages(listOf(old), Category.FYI).let { it.copy(done = setOf(Briefings.conversations(it.items)[0].hash)) }
        val again = m.copy(items = Briefings.add(m.items, listOf(old.copy(time = 47 * hour, seen = 47 * hour))))
        val later = Briefings.expire(again, Settings(), 60 * hour)
        assertEquals(1, Briefings.build(later, Settings()).done.size)
        assertTrue(Briefings.expire(again, Settings(), 96 * hour).items.isEmpty())
    }

    @Test fun `a new message brings back a conversation that was done`() {
        val first = messages(listOf(item("Ana", "x", 1)), Category.NEEDS_REPLY)
        val done = first.copy(done = setOf(Briefings.conversations(first.items)[0].hash))
        assertEquals(1, Briefings.build(done, Settings()).done.size)
        val more = Briefings.build(done.copy(items = done.items + item("Ana", "hello??", 2)), Settings())
        assertEquals(1, more.raw.size)
    }

    @Test fun `priority people show even when the AI would ignore them`() {
        val s = Settings(priority = listOf("Ana", "  "))
        assertEquals(1, Briefings.build(messages(listOf(item("Ana Diaz", "x")), Category.IGNORE), s).priority.size)
        assertEquals(1, Briefings.build(messages(listOf(item("Family", "x", sender = "Ana")), Category.IGNORE), s).priority.size)
        assertEquals(0, Briefings.build(messages(listOf(item("Banana Shop", "x")), Category.IGNORE), s).priority.size)
    }

    @Test fun `only says all clear when everything was summarised`() {
        val items = listOf(item("Ana", "x"))
        fun headline(m: Messages) = Briefings.build(m, Settings()).headline
        assertEquals("No messages collected yet", headline(Messages()))
        assertEquals("1 not summarised yet", headline(messages(items, null)))
        assertEquals("Nothing needs you", headline(messages(items, Category.FYI)))
        assertEquals("1 thing needs you", headline(messages(items, Category.TO_DO)))
        assertEquals("1 thing needs you, plus 1 not summarised", headline(messages(items, Category.TO_DO).copy(items = items + item("Ben", "y"))))
    }

    @Test fun `reminder skips days off and times already past`() {
        val s = Settings(reminder = true)
        val fri = ZonedDateTime.parse("2026-12-25T18:00:00+01:00[Europe/Paris]")
        assertEquals("2026-12-28T17:30+01:00[Europe/Paris]", nextReminder(fri, s).toString())
        assertEquals("2026-12-25T17:30+01:00[Europe/Paris]", nextReminder(fri.minusHours(2), s).toString())
        assertEquals(null, nextReminder(fri, s.copy(days = emptySet())))
        assertNotEquals(null, nextReminder(fri.minusMinutes(30), s.copy(days = setOf(5))))
        assertFalse(nextReminder(fri, s.copy(days = setOf(5))) == null)
    }
}
