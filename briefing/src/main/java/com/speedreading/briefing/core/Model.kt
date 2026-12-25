package com.speedreading.briefing.core

import kotlinx.serialization.Serializable
import java.security.MessageDigest

enum class Source {
    /** Text from a notification. */
    NOTIFICATION,

    /** One row of an app's inbox, such as a sender and a message preview. */
    ROW,

    /** Everything visible after opening a conversation (or a screen with no list on it). */
    OPENED,
}

@Serializable
data class CapturedItem(
    val id: String,
    val pkg: String,
    val app: String,
    val conversation: String,
    val sender: String? = null,
    val text: String,
    val time: Long,
    val source: Source,
    /** When it was last on screen. An inbox shows the same row for days, and it shouldn't expire and return as new. */
    val seen: Long = time,
) {
    val key get() = conversationKey(pkg, conversation)
}

@Serializable
enum class Category { NEEDS_REPLY, TO_DO, FYI, IGNORE }

/** What a conversation is about. Separate from [Category], which is what to do about it. */
@Serializable
enum class Topic(val label: String, val hint: String) {
    PEOPLE("Family & friends", "personal chat with family or friends"),
    WORK("Work", "jobs, colleagues, clients, school"),
    MONEY("Money", "bills, banks, payments, tax"),
    PLANS("Plans & travel", "events, invitations, appointments, trips"),
    SHOPPING("Shopping", "orders, deliveries, returns"),
    HEALTH("Health", "doctors, medicine, fitness"),
    HOME("Home", "housing, repairs, utilities, neighbours"),
    NEWS("News & promos", "newsletters, adverts, social media"),
    OTHER("Other", "anything else"),
}

@Serializable
enum class Urgency { TODAY, THIS_WEEK, NONE }

@Serializable
data class Triage(
    val category: Category,
    val urgency: Urgency = Urgency.NONE,
    val summary: String,
    val actions: List<String> = emptyList(),
    val deadline: String? = null,
    val topic: Topic? = null,
)

/** A cached result. It only applies while the conversation still hashes to [hash]. */
@Serializable
data class TriageRecord(val hash: String, val triage: Triage, /** [Conversation.promptKey] at the time. */ val notes: String = "")

@Serializable
data class Messages(
    val items: List<CapturedItem> = emptyList(),
    val results: Map<String, TriageRecord> = emptyMap(),
    /** Hashes of conversations ticked off. A new message changes the hash, so they come back. */
    val done: Set<String> = emptySet(),
    val lastRun: Long = 0,
    val aiPausedUntil: Long = 0,
)

@Serializable
data class AppConfig(
    val pkg: String,
    val label: String,
    val notifications: Boolean = true,
    val screen: Boolean = false,
    val pages: Int = 1,
    /** How many conversations to open. Zero reads the inbox only, which leaves things unread. */
    val open: Int = 0,
    val retentionHours: Int? = null,
    /** The user's guidance about this app, passed to the AI. */
    val notes: String = "",
    /** Text containing any of these is never shown, sent to the AI or opened. */
    val skip: List<String> = emptyList(),
) {
    fun skips(text: String) = skip.any { containsPhrase(text, it) }
}

@Serializable
data class Settings(
    val apps: List<AppConfig> = emptyList(),
    val priority: List<String> = emptyList(),
    val reminder: Boolean = false,
    val hour: Int = 17,
    val minute: Int = 30,
    /** ISO day numbers, Monday = 1. */
    val days: Set<Int> = setOf(1, 2, 3, 4, 5),
    val retentionHours: Int = 48,
    /** Topics the user picked, by conversation. These win over the AI. */
    val topics: Map<String, Topic> = emptyMap(),
    val seeded: Boolean = false,
)

fun conversationKey(pkg: String, title: String) = "$pkg|${normalize(title)}"

fun normalize(s: String) = s.lowercase().replace(Regex("\\s+"), " ").trim()

/** Whole words only, so that "PIN" doesn't match "shopping". */
fun containsPhrase(text: String, phrase: String): Boolean {
    val p = normalize(phrase)
    return p.isNotEmpty() && Regex("(?<![\\p{L}\\p{N}])${Regex.escape(p)}(?![\\p{L}\\p{N}])").containsMatchIn(normalize(text))
}

fun sha(vararg parts: String): String =
    MessageDigest.getInstance("SHA-256")
        .digest(parts.joinToString("\u0000").toByteArray())
        .take(16).joinToString("") { "%02x".format(it) }
