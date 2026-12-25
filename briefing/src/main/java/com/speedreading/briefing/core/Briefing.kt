package com.speedreading.briefing.core

data class Conversation(
    val key: String,
    val pkg: String,
    val app: String,
    val title: String,
    val transcript: String,
    val time: Long,
    /** Not part of the hash, so that editing notes doesn't bring back things already done. */
    val notes: String = "",
) {
    val hash = sha(PROMPT_VERSION, key, transcript)

    /**
     * Saved with a result, to tell when it should be redone. Raise the number after improving the
     * prompt. Unlike [hash], this doesn't bring back things already done.
     */
    val promptKey = "3|$notes"
}

data class Card(val conversation: Conversation, val triage: Triage?, val priority: Boolean, val done: Boolean, val topic: Topic = Topic.OTHER)

data class Briefing(
    val priority: List<Card> = emptyList(),
    val reply: List<Card> = emptyList(),
    val todo: List<Card> = emptyList(),
    val raw: List<Card> = emptyList(),
    val fyi: List<Card> = emptyList(),
    val ignored: List<Card> = emptyList(),
    val done: List<Card> = emptyList(),
) {
    private val lists get() = listOf(priority, reply, todo, raw, fyi, ignored, done)

    /** Topics in use, with how many open conversations each has. */
    val topics: Map<Topic, Int> get() = lists.dropLast(2).flatten().groupingBy { it.topic }.eachCount().toSortedMap()

    fun only(topic: Topic?): Briefing {
        if (topic == null) return this
        fun List<Card>.pick() = filter { it.topic == topic }
        return Briefing(priority.pick(), reply.pick(), todo.pick(), raw.pick(), fyi.pick(), ignored.pick(), done.pick())
    }

    /** Never says all clear unless every message was actually looked at. */
    val headline: String
        get() {
            val open = priority + reply + todo + raw + fyi
            val unread = open.count { it.triage == null }
            val act = open.count { it.triage?.category in setOf(Category.NEEDS_REPLY, Category.TO_DO) }
            val seen = open.size + ignored.size + done.size
            val todoText = if (act == 1) "1 thing needs you" else "$act things need you"
            return when {
                seen == 0 -> "No messages collected yet"
                unread > 0 && act > 0 -> "$todoText, plus $unread not summarised"
                unread > 0 -> "$unread not summarised yet"
                act > 0 -> todoText
                else -> ALL_CLEAR
            }
        }

    companion object {
        const val ALL_CLEAR = "Nothing needs you"
    }
}

object Briefings {
    /** Adds new items, skipping repeats. A fresh reading of an open conversation replaces the old one. */
    fun add(existing: List<CapturedItem>, new: List<CapturedItem>): List<CapturedItem> {
        val reread = new.filter { it.source == Source.OPENED }.map { it.key }.toSet()
        val kept = existing.filterNot { it.source == Source.OPENED && it.key in reread }
        val seen = new.filter { it.source != Source.NOTIFICATION }.associate { it.id to it.seen }
        return (kept + new).distinctBy { it.id }.map { i -> seen[i.id]?.let { i.copy(seen = it) } ?: i }
    }

    fun expire(m: Messages, s: Settings, now: Long): Messages {
        val hours = s.apps.associate { it.pkg to it.retentionHours }
        val items = m.items.filter { now - it.seen < (hours[it.pkg] ?: s.retentionHours) * 3_600_000L }
        // A summary is message content too, so it goes when its messages do.
        val live = conversations(items, s).associateBy { it.key }
        return m.copy(
            items = items,
            results = m.results.filter { (key, r) -> live[key]?.hash == r.hash },
            done = m.done.intersect(live.values.map { it.hash }.toSet()),
        )
    }

    /** What still needs the AI: new or changed messages, and those whose app has new notes. */
    fun pending(m: Messages, s: Settings) = conversations(m.items, s).filter { c ->
        c.hash !in m.done && m.results[c.key].let { it == null || it.hash != c.hash || it.notes != c.promptKey }
    }

    private fun applySkips(item: CapturedItem, config: AppConfig?): CapturedItem? {
        if (config == null || config.skip.isEmpty()) return item
        // In an opened conversation, drop just the matching lines. Otherwise the whole thing is the match.
        if (item.source == Source.OPENED && item.conversation != item.app) {
            val kept = item.text.lines().filterNot(config::skips)
            return if (kept.isEmpty()) null else item.copy(text = kept.joinToString("\n"))
        }
        return item.takeUnless { config.skips("${it.conversation}\n${it.text}") }
    }

    fun conversations(all: List<CapturedItem>, s: Settings = Settings()): List<Conversation> {
        val apps = s.apps.associateBy { it.pkg }
        return all.mapNotNull { applySkips(it, apps[it.pkg]) }.groupBy { it.key }.map { (key, group) ->
            val sorted = group.sortedBy { it.time }
            val texts = sorted.map { normalize(it.text).trimEnd('…', '.', ' ') }
            val lines = sorted.filterIndexed { i, _ ->
                // The same message often arrives as a notification, an inbox row and an open screen.
                texts.indices.none { j ->
                    j != i && texts[i] in texts[j] && (texts[j].length > texts[i].length || j < i) &&
                        (sorted[i].source != Source.NOTIFICATION || sorted[j].source != Source.NOTIFICATION)
                }
            }.map { if (it.sender != null && it.sender != it.conversation) "${it.sender}: ${it.text}" else it.text }
            Conversation(key, group[0].pkg, group[0].app, sorted.last().conversation, lines.joinToString("\n"), sorted.last().time, apps[group[0].pkg]?.notes.orEmpty())
        }.sortedByDescending { it.time }
    }

    fun isPriority(title: String, transcript: String, names: List<String>) = names.any { raw ->
        val name = Regex.escape(normalize(raw))
        name.isNotEmpty() && raw.isNotBlank() && (
            Regex("(?<![\\p{L}\\p{N}])$name(?![\\p{L}\\p{N}])").containsMatchIn(normalize(title)) ||
                // In a group chat the person is the sender of a line, not the title.
                transcript.lineSequence().any { Regex("^$name(?![\\p{L}\\p{N}])[^:]{0,30}:").containsMatchIn(normalize(it)) }
            )
    }

    fun build(m: Messages, s: Settings): Briefing {
        val cards = conversations(m.items, s).map { c ->
            val triage = m.results[c.key]?.takeIf { it.hash == c.hash }?.triage
            Card(
                c, triage, isPriority(c.title, c.transcript, s.priority), c.hash in m.done,
                topic = s.topics[c.key] ?: triage?.topic ?: Topic.OTHER,
            )
        }.sortedWith(compareBy({ it.triage?.urgency ?: Urgency.NONE }, { -it.conversation.time }))
        val (done, open) = cards.partition { it.done }
        val (priority, rest) = open.partition { it.priority }
        fun of(c: Category) = rest.filter { it.triage?.category == c }
        return Briefing(
            priority = priority,
            reply = of(Category.NEEDS_REPLY),
            todo = of(Category.TO_DO),
            raw = rest.filter { it.triage == null },
            fyi = of(Category.FYI),
            ignored = of(Category.IGNORE),
            done = done,
        )
    }
}
