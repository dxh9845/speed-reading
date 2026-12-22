package com.redpen.app.core

import com.redpen.app.data.InkPoint
import com.redpen.app.data.writtenLines
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EditsTest {
    private fun tab(vararg texts: String): DocTab {
        var at = 1
        return DocTab("t.0", "Tab", texts.map { t -> Para(t, at).also { at += t.length + 1 } })
    }

    private fun doc(tab: DocTab, revision: String = "r1") = LoadedDoc("id", "Doc", revision, listOf(tab))

    /** Applies a batch the way the Docs API does, so the index arithmetic is checked end to end. */
    private fun apply(tab: DocTab, edits: List<Edit>, suggest: Boolean = false): String {
        val text = StringBuilder("\u0000" + tab.paras.joinToString("") { it.text + "\n" })
        val deleted = MutableList(text.length) { false }
        val body = BatchBuilder.build(doc(tab), edits, if (suggest) WriteMode.SUGGEST else WriteMode.EDIT)
        val insert = Regex(""""index":(\d+).*?"text":"(.*?)"\}""")
        val delete = Regex(""""startIndex":(\d+),"endIndex":(\d+)""")
        for (request in body["requests"] as kotlinx.serialization.json.JsonArray) {
            val s = request.toString()
            if (s.startsWith("{\"insertComment")) continue
            insert.find(s)?.let {
                val at = it.groupValues[1].toInt()
                val new = it.groupValues[2].replace("\\n", "\n")
                text.insert(at, new)
                deleted.addAll(at, List(new.length) { false })
            }
            delete.find(s)?.let {
                val (a, b) = it.destructured
                for (i in b.toInt() - 1 downTo a.toInt()) {
                    // A suggested deletion leaves the text, and every index, where it was.
                    if (suggest) deleted[i] = true else { text.deleteCharAt(i); deleted.removeAt(i) }
                }
            }
        }
        return text.filterIndexed { i, _ -> i > 0 && !deleted[i] }.toString().trimEnd('\n')
    }

    @Test fun `mixed edits land correctly in both modes`() {
        val t = tab("The quick brown fox", "jumps over teh dog")
        val edits = listOf(
            t.newEdit(1, EditKind.DELETE, 0, 4, 10),
            t.newEdit(2, EditKind.INSERT, 0, 19, 19, " happily"),
            t.newEdit(3, EditKind.REPLACE, 1, 11, 14, "the"),
            t.newEdit(4, EditKind.INSERT, 1, 14, 14, " lazy"),
            t.newEdit(5, EditKind.COMMENT, 1, 0, 5, "Stronger verb?"),
            t.newEdit(6, EditKind.INSERT, 0, 4, 4, "big "),
        )
        val expected = "The big brown fox happily\njumps over the lazy dog"
        assertEquals(expected, apply(t, edits))
        assertEquals(expected, apply(t, edits, suggest = true))
        assertEquals(expected, apply(t, edits.reversed()))
    }

    @Test fun `batch is pinned to the revision and carries mode and tab`() {
        val t = tab("Hello world")
        val body = BatchBuilder.build(doc(t), listOf(t.newEdit(1, EditKind.COMMENT, 0, 0, 5, "Hi")), WriteMode.SUGGEST)
        assertEquals(
            """{"requests":[{"insertComment":{"content":"Hi","range":{"startIndex":1,"endIndex":6,"tabId":"t.0"}}}],""" +
                """"writeControl":{"requiredRevisionId":"r1","writeMode":"SUGGEST"}}""",
            body.toString(),
        )
    }

    @Test fun `rebase follows a moved paragraph`() {
        val e = tab("One", "Two").newEdit(1, EditKind.DELETE, 1, 0, 3)
        val moved = Edits.rebase(listOf(e), doc(tab("New", "One", "Two"))).single()
        assertEquals(2, moved.para)
        assertTrue(!moved.conflict)
    }

    @Test fun `rebase flags changed and ambiguous paragraphs`() {
        val t = tab("One", "Same", "Same")
        val changed = t.newEdit(1, EditKind.DELETE, 0, 0, 3)
        val repeated = t.newEdit(2, EditKind.DELETE, 2, 0, 4)
        val out = Edits.rebase(listOf(changed, repeated), doc(tab("One!", "Same")))
        assertTrue(out.all { it.conflict })
        assertEquals(2, Edits.rebase(listOf(repeated), doc(t)).single().para)
    }

    @Test fun `overlapping deletions merge and other clashes are refused`() {
        val t = tab("The quick brown fox")
        val a = t.newEdit(1, EditKind.DELETE, 0, 4, 9)
        val merged = Edits.add(listOf(a), t.newEdit(2, EditKind.DELETE, 0, 7, 15)) as Edits.AddResult.Added
        assertEquals(4 to 15, merged.edits.single().let { it.start to it.end })
        assertTrue(Edits.add(listOf(a), t.newEdit(3, EditKind.REPLACE, 0, 4, 9, "x")) is Edits.AddResult.Rejected)
        assertTrue(Edits.add(listOf(a), t.newEdit(3, EditKind.INSERT, 0, 6, 6, "x")) is Edits.AddResult.Rejected)
        assertTrue(Edits.add(listOf(a), t.newEdit(3, EditKind.INSERT, 0, 9, 9, "x")) is Edits.AddResult.Added)
    }

    @Test fun `embedded objects cannot be deleted`() {
        val t = tab("See $OBJECT_CHAR here")
        assertTrue(Edits.add(emptyList(), t.newEdit(1, EditKind.DELETE, 0, 0, 6)) is Edits.AddResult.Rejected)
    }

    @Test fun `deletion takes one space`() {
        assertEquals(4..9, Edits.expandDeletion("The quick fox", 4, 9))
        assertEquals(3..6, Edits.expandDeletion("The end.", 4, 7))
        assertEquals(1..1, Edits.expandDeletion("cat", 1, 2))
    }

    @Test fun `inserted words get spaces`() {
        assertEquals(" big", Edits.spaced("the cat", 3, "big"))
        assertEquals("big ", Edits.spaced("the cat", 4, "big"))
        assertEquals(",", Edits.spaced("the cat", 3, ","))
        assertEquals("(very ", Edits.spaced("cat", 0, "(very"))
    }

    @Test fun `document links`() {
        val id = "1aBcD_efGhIjKlMnOpQrStUvWxYz-0123456789"
        assertEquals(id, DocLink.parse("https://docs.google.com/document/d/$id/edit?tab=t.0"))
        assertEquals(id, DocLink.parse("My essay https://docs.google.com/document/u/1/d/$id/mobilebasic"))
        assertEquals(id, DocLink.parse("https://drive.google.com/open?id=$id"))
        assertEquals(id, DocLink.parse(" $id "))
        assertNull(DocLink.parse("https://docs.google.com/spreadsheets/d/$id/edit"))
        assertNull(DocLink.parse("hello"))
    }

    @Test fun `parser keeps indices aligned around objects tables and suggestions`() {
        val json = """
        {"documentId":"d","title":"T","revisionId":"r","tabs":[{"tabProperties":{"tabId":"t.0","title":"Main"},
         "documentTab":{"body":{"content":[
          {"endIndex":1,"sectionBreak":{}},
          {"startIndex":1,"endIndex":10,"paragraph":{"paragraphStyle":{"namedStyleType":"HEADING_1"},"elements":[
            {"startIndex":1,"endIndex":4,"textRun":{"content":"Hi ","textStyle":{"bold":true}}},
            {"startIndex":4,"endIndex":5,"inlineObjectElement":{"inlineObjectId":"x"}},
            {"startIndex":5,"endIndex":10,"textRun":{"content":"you!\n","suggestedInsertionIds":["s"],"textStyle":{}}}]}},
          {"startIndex":10,"endIndex":20,"table":{"tableRows":[{"tableCells":[{"content":[
            {"startIndex":13,"endIndex":18,"paragraph":{"elements":[
              {"startIndex":13,"endIndex":18,"textRun":{"content":"Cell\n"}}]}}]}]}]}}]}},
         "childTabs":[{"tabProperties":{"tabId":"t.1","title":"Kid"},"documentTab":{"body":{"content":[]}}}]}]}"""
        val doc = DocParser.parse(json)
        assertEquals(listOf("t.0", "t.1"), doc.tabs.map { it.id })
        val (heading, cell) = doc.tabs[0].paras
        assertEquals("Hi ${OBJECT_CHAR}you!", heading.text)
        assertEquals("HEADING_1", heading.style)
        assertEquals(listOf(Span(0, 3, SpanKind.BOLD), Span(4, 8, SpanKind.SUGGESTED_INSERT)), heading.spans)
        assertEquals("Cell" to 13, cell.text to cell.docStart)
    }

    @Test fun `new paragraphs land between the others and stack in order`() {
        val t = tab("One", "Two")
        var edits = emptyList<Edit>()
        for ((i, e) in listOf(0 to "A", 0 to "B", 1 to "End").withIndex()) {
            edits = (Edits.add(edits, t.newParagraph(i + 1L, e.first, false, e.second)) as Edits.AddResult.Added).edits
        }
        edits = (Edits.add(edits, t.newParagraph(9, 0, true, "Top")) as Edits.AddResult.Added).edits
        assertEquals("Top\nOne\nA\nB\nTwo\nEnd", apply(t, edits).replace("\\n", "\n"))
        assertEquals("Top\nOne\nA\nB\nTwo\nEnd", apply(t, edits, suggest = true).replace("\\n", "\n"))
    }

    @Test fun `a paragraph under a heading takes the body style`() {
        val t = DocTab(null, "T", listOf(Para("Head", 1, "HEADING_1"), Para("Body", 6)))
        val e = t.newParagraph(1, 0, false, "New")
        assertEquals(listOf(1, 0, "New\n"), listOf(e.para, e.start, e.text))
        assertEquals("Newer\n", e.withBody("Newer").text)
    }

    @Test fun `written lines are split but commas and late dots are not`() {
        fun s(x: Float, y: Float, w: Float = 40f, h: Float = 20f) = listOf(InkPoint(x, y, 0), InkPoint(x + w, y + h, 1))
        val lines = writtenLines(listOf(s(0f, 0f), s(50f, 0f), s(92f, 22f, 3f, 6f), s(0f, 50f), s(60f, 2f, 2f, 2f)))
        assertEquals(listOf(4, 1), lines.map { it.size })
    }
}
