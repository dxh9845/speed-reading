package com.speedreading.briefing

import com.speedreading.briefing.core.Box
import com.speedreading.briefing.core.ScreenParser
import com.speedreading.briefing.core.UiNode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenParserTest {
    private fun box(l: Int, t: Int, r: Int, b: Int) = Box(l, t, r, b)
    private fun text(s: String, b: Box = box(200, 0, 600, 50)) = UiNode(text = s, box = b)
    private fun row(top: Int, vararg texts: String, extra: List<UiNode> = emptyList(), desc: String? = null) =
        UiNode(box = box(0, top, 1000, top + 180), clickable = true, desc = desc, children = texts.map { text(it) } + extra)

    private fun screen(vararg children: UiNode) = UiNode(box = box(0, 0, 1000, 2000), children = children.toList())
    private fun list(vararg rows: UiNode) = UiNode(box = box(0, 200, 1000, 1900), scrollable = true, children = rows.toList())

    @Test fun `reads chat rows and drops the time and badge`() {
        val rows = ScreenParser.rows(screen(text("Signal"), list(
            row(200, "Ana", "Are you free Friday?", "5 min", "2"),
            row(400, "Ben", "You: ok", "Yesterday"),
        )))
        assertEquals(listOf("Ana" to "Are you free Friday?", "Ben" to "You: ok"), rows.map { it.title to it.body })
        assertEquals(listOf(true, false), rows.map { it.unread })
        assertEquals("5 min", rows[0].time)
    }

    @Test fun `a changing time does not make a row look new`() {
        fun id(t: String) = ScreenParser.rows(screen(list(row(200, "Ana", "Hi there", t)))).single().identity
        assertEquals(id("5 min"), id("6 min"))
    }

    @Test fun `reads rows that only have a description`() {
        val r = ScreenParser.rows(screen(list(row(200, desc = "Unread, Dana Lee, Invoice 42, Due on Friday, 10:32")))).single()
        assertEquals("Dana Lee", r.title)
        assertEquals("Invoice 42 · Due on Friday", r.body)
        assertTrue(r.unread)
    }

    @Test fun `finds the list inside a pager and ignores narrow chips`() {
        val chip = UiNode(box = box(0, 210, 200, 300), clickable = true, children = listOf(text("A"), text("B")))
        val pager = UiNode(box = box(0, 0, 1000, 2000), scrollable = true, children = listOf(list(chip, row(400, "Ana", "Hello"))))
        assertEquals(listOf("Ana"), ScreenParser.rows(screen(pager)).map { it.title })
    }

    @Test fun `never offers adverts, switches or whole-screen containers as rows`() {
        val switch = UiNode(box = box(800, 0, 900, 50), checkable = true)
        val wrapper = UiNode(box = box(0, 200, 1000, 1900), clickable = true, children = listOf(row(600, "Ana", "Hello")))
        val rows = ScreenParser.rows(screen(list(
            row(200, "Big Shop", "Sale now on", "Sponsored"),
            row(400, "Dark mode", "Off", extra = listOf(switch)),
            wrapper,
        )))
        assertEquals(listOf("Ana"), rows.map { it.title })
    }

    @Test fun `opens unread rows only, when the app marks them`() {
        val rows = ScreenParser.rows(screen(list(row(200, "Ana", "a?"), row(400, "Ben", "b?", "3"), row(600, "Cy", "c?"))))
        assertEquals(listOf("Ben"), ScreenParser.pickToOpen(rows, 3).map { it.title })
        assertEquals(listOf("Ana", "Cy"), ScreenParser.pickToOpen(rows.filterNot { it.unread }, 3).map { it.title })
    }

    @Test fun `finds a row again after its preview changed, unless the title is ambiguous`() {
        val before = ScreenParser.rows(screen(list(row(200, "Ana", "one"), row(400, "Bank", "a"), row(600, "Bank", "b"))))
        val now = screen(list(row(200, "Ana", "two"), row(400, "Bank", "c")))
        assertEquals("two", ScreenParser.find(now, before[0], before)?.body)
        assertNull(ScreenParser.find(now, before[1], before))
    }

    @Test fun `marks own bubbles and skips drafts, buttons and clocks`() {
        val chat = list(
            text("Can you send the report?", box(40, 300, 700, 380)), text("10:32", box(40, 380, 120, 400)),
            text("Yes, tonight", box(600, 500, 960, 580)),
            UiNode(text = "Reply", cls = "android.widget.Button", box = box(40, 700, 300, 760)),
            UiNode(text = "half-written", editable = true, box = box(40, 800, 900, 860)),
        )
        assertEquals(listOf("Can you send the report?", "Me: Yes, tonight"), ScreenParser.transcript(screen(text("Ana"), chat)))
    }

    @Test fun `full-width email text is not attributed to the user`() {
        assertEquals(listOf("Please review the contract."), ScreenParser.transcript(screen(list(text("Please review the contract.", box(40, 300, 960, 900))))))
    }

    @Test fun `joins scrolled screens on their overlap`() {
        assertEquals(listOf("a", "b", "c", "d"), ScreenParser.merge(listOf("a", "b", "c"), listOf("b", "c", "d")))
        assertEquals(listOf("a", "b", "c"), ScreenParser.merge(listOf("a", "b"), listOf("x", "b", "c").filter { it != "x" }))
        assertEquals(listOf("a", "b"), ScreenParser.merge(listOf("a"), listOf("b")))
    }

    @Test fun `screens without a list have no rows`() {
        assertNull(ScreenParser.findList(screen(text("Welcome"))))
        assertFalse(ScreenParser.hasPassword(screen(text("Welcome"))))
        assertTrue(ScreenParser.hasPassword(screen(UiNode(box = box(0, 0, 10, 10), password = true))))
    }
}
