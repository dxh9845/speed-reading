package com.speedreading.briefing.core

data class Box(val left: Int, val top: Int, val right: Int, val bottom: Int) {
    val width get() = right - left
    val height get() = bottom - top
}

/** A plain copy of an accessibility node, so that the parsing below can be tested off-device. */
class UiNode(
    val text: String? = null,
    val desc: String? = null,
    val cls: String = "",
    val box: Box,
    val clickable: Boolean = false,
    val scrollable: Boolean = false,
    val editable: Boolean = false,
    val password: Boolean = false,
    val checkable: Boolean = false,
    val children: List<UiNode> = emptyList(),
    val ref: Any? = null,
) {
    fun walk(): Sequence<UiNode> = sequence {
        yield(this@UiNode)
        children.forEach { yieldAll(it.walk()) }
    }
}

class Row(val title: String, val body: String, val time: String?, val unread: Boolean, val node: UiNode) {
    /** Excludes the time, because "5 min" turns into "6 min" without anything having happened. */
    val identity get() = normalize("$title|$body")
}

/** Finds inbox rows and conversation text on a screen without knowing which app drew it. */
object ScreenParser {
    private val CLOCK = Regex("\\d{1,2}[:.]\\d{2}(\\s?[AaPp]\\.?[Mm]\\.?)?")
    private val TIME = Regex(
        "(?i)now|just now|today|yesterday|\\d+\\s?(m|min|mins|h|hr|hrs|d|w)( ago)?" +
            "|(mon|tue|wed|thu|fri|sat|sun)[a-z]*" +
            "|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \\d{1,2}(, \\d{4})?" +
            "|\\d{1,2} (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*( \\d{4})?" +
            "|\\d{1,2}/\\d{1,2}(/\\d{2,4})?"
    )
    /** Changes by itself, so keeping it would make an unchanged conversation look new. */
    private val TICKING = Regex("(?i)now|just now|\\d+\\s?(m|min|mins|h|hr|hrs)( ago)?")
    private val BADGE = Regex("\\d{1,3}\\+?")
    private val UNREAD = Regex("(?i)\\bunread\\b")
    private val AD = Regex("(?i)ad|ads|sponsored|promoted")

    fun isTime(s: String) = CLOCK.matches(s) || TIME.matches(s)

    fun hasPassword(root: UiNode) = root.walk().any { it.password }

    /** The scrollable area holding the most rows. A pager around the real list scores zero. */
    fun findList(root: UiNode): UiNode? =
        root.walk().filter { it.scrollable }
            .map { it to rowsIn(it, root.box).size }
            .filter { it.second > 0 }
            .maxByOrNull { it.second }?.first

    fun rows(root: UiNode): List<Row> = findList(root)?.let { rowsIn(it, root.box) }.orEmpty()

    private fun rowsIn(list: UiNode, screen: Box): List<Row> {
        val out = mutableListOf<Row>()
        fun visit(n: UiNode) {
            val row = if (looksLikeRow(n, list, screen)) toRow(n) else null
            if (row != null) out += row
            else n.children.filterNot { it.scrollable }.forEach(::visit)
        }
        list.children.filterNot { it.scrollable }.forEach(::visit)
        return out
    }

    private fun looksLikeRow(n: UiNode, list: UiNode, screen: Box) =
        n.clickable &&
            n.box.width >= list.box.width * 0.7 &&
            n.box.height in (screen.height * 3 / 100)..(screen.height * 40 / 100) &&
            // A row with a switch or a text field is a setting or a form, not a message.
            n.walk().none { it.checkable || it.editable || it.password }

    private fun toRow(n: UiNode): Row? {
        val texts = n.walk().mapNotNull { it.text.clean() }.toList()
        // Some apps draw rows themselves and describe them in one string: "Unread, Ana, Lunch?, ..."
        val pieces = if (texts.size >= 2) texts
        else n.desc.clean()?.split(", ")?.mapNotNull { it.clean() }?.takeIf { it.size >= 2 }
            ?: n.walk().mapNotNull { it.text.clean() ?: it.desc.clean() }.toList()

        if (pieces.any { AD.matches(it) }) return null
        val badge = pieces.any { BADGE.matches(it) }
        val unread = badge || n.walk().any { UNREAD.containsMatchIn(it.desc.orEmpty()) || UNREAD.matches(it.text.orEmpty()) }
        val content = pieces.filterNot { isTime(it) || BADGE.matches(it) || UNREAD.matches(it) }.distinct()
        if (content.size < 2) return null
        return Row(
            title = content.first(),
            body = content.drop(1).joinToString(" · "),
            time = pieces.firstOrNull(::isTime),
            unread = unread,
            node = n,
        )
    }

    /** Only unread rows if the app marks any, so a read conversation isn't opened needlessly. */
    fun pickToOpen(rows: List<Row>, count: Int): List<Row> =
        (rows.filter { it.unread }.ifEmpty { rows }).take(count)

    /**
     * [target] on this screen. If its preview changed since, because a message arrived, the title is
     * enough as long as only one conversation in [all] has it. Email senders often have several.
     */
    fun find(screen: UiNode, target: Row, all: Collection<Row>): Row? {
        val here = rows(screen)
        return here.firstOrNull { it.identity == target.identity }
            ?: here.filter { it.title == target.title }.singleOrNull()?.takeIf { all.count { r -> r.title == target.title } == 1 }
    }

    /** The scrollable area with the most text: the messages, rather than a toolbar or tab strip. */
    fun mainArea(root: UiNode): UiNode? =
        root.walk().filter { it.scrollable }
            .maxByOrNull { a -> a.children.sumOf { c -> ownText(c) } }
            ?.takeIf { a -> a.children.sumOf { c -> ownText(c) } > 0 }

    private fun ownText(n: UiNode): Int =
        if (n.scrollable) 0 else (n.text?.length ?: n.desc?.length ?: 0) + n.children.sumOf(::ownText)

    /**
     * Visible text in reading order. Chat apps don't say who wrote a bubble, but they do put your
     * own on the right, so text hugging the right edge is marked "Me:".
     */
    fun transcript(root: UiNode): List<String> {
        val area = mainArea(root) ?: root
        val out = mutableListOf<String>()
        fun visit(n: UiNode) {
            if (n.editable || n.password) return
            val own = n.text.clean() ?: n.desc.clean()?.takeIf { d -> n.children.none { it.hasText() } && isProse(d) }
            if (own != null && !n.cls.endsWith("Button") && !CLOCK.matches(own) && !TICKING.matches(own)) {
                val left = n.box.left - area.box.left
                val right = area.box.right - n.box.right
                val mine = left > area.box.width * 0.2 && right < area.box.width * 0.15 && left > right * 2
                out += if (mine && !isTime(own)) "Me: $own" else own
            }
            n.children.forEach(::visit)
        }
        visit(area)
        return out
    }

    private fun UiNode.hasText(): Boolean = walk().any { !it.text.isNullOrBlank() }

    /** Descriptions are mostly icon labels ("Back", "Contact photo"). Keep the ones that say something. */
    private fun isProse(s: String) = s.count { it == ' ' } >= 3

    /** Joins two screens of the same scrolling text, dropping the lines they share. */
    fun merge(a: List<String>, b: List<String>): List<String> {
        val overlap = (minOf(a.size, b.size) downTo 1).firstOrNull { a.takeLast(it) == b.take(it) }
        if (overlap != null) return a + b.drop(overlap)
        val seen = a.toSet()
        return a + b.filterNot { it in seen }
    }

    private fun String?.clean(): String? =
        this?.replace(Regex("[\\u200B-\\u200F\\u202A-\\u202E\\u2066-\\u2069\\uFFFC]"), "")
            ?.replace(Regex("\\s+"), " ")?.trim()?.ifEmpty { null }
}
