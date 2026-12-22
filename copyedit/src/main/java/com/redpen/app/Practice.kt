package com.redpen.app

import com.redpen.app.core.DocTab
import com.redpen.app.core.LoadedDoc
import com.redpen.app.core.Para

/** A built-in page for trying the pen marks without signing in. */
object Practice {
    const val ID = "practice"

    private val texts = listOf(
        "HEADING_1" to "The Lighthouse Keeper",
        "NORMAL_TEXT" to "The old lighthouse had stood on the the point for more than a hundred years, and in all " +
            "that time its lamp had never once gone out.",
        "NORMAL_TEXT" to "Marta climbed the stairs very slowly each evening, counting them under her breath. There " +
            "were two hundred and twelve, she had never lost count.",
        "NORMAL_TEXT" to "On the night of the storm she reached the top and found the door open. She was sure that " +
            "she had definately closed it that morning.",
        "HEADING_2" to "The marks",
        "NORMAL_TEXT" to "Draw a line or a scribble through words to delete them. Draw a caret under a gap to " +
            "insert something there. Circle words to replace them or leave a comment.",
        "NORMAL_TEXT" to "Tap a mark to change or remove it. Cross marks out with the eraser end of the pen, or " +
            "with its side button held down. Scroll with a finger.",
        "NORMAL_TEXT" to "To add new text, press the pencil button and write on the page. Writing on a line adds " +
            "words there; writing in a gap adds a new paragraph.",
    )

    val doc: LoadedDoc = run {
        var at = 1
        val paras = texts.map { (style, text) -> Para(text, at, style).also { at += text.length + 1 } }
        LoadedDoc(ID, "Practice page", null, listOf(DocTab(null, "Practice", paras)))
    }
}
