package com.speedreading.briefing.capture

import android.app.Notification
import android.app.PendingIntent
import android.content.ComponentName
import android.content.res.Resources
import android.os.UserHandle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import com.speedreading.briefing.BriefingApp
import com.speedreading.briefing.core.CapturedItem
import com.speedreading.briefing.core.Source
import com.speedreading.briefing.core.conversationKey
import com.speedreading.briefing.core.sha
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import java.util.Collections

class NotificationListener : NotificationListenerService() {
    private val app get() = application as BriefingApp

    override fun onListenerConnected() {
        connected.value = true
        val active = runCatching { activeNotifications }.getOrNull().orEmpty().toList()
        app.scope.launch { app.vault.add(active.flatMap(::read)) }
    }

    override fun onListenerDisconnected() {
        connected.value = false
        // The system sometimes drops listeners, and Samsung's battery saver more so. Ask to come back.
        requestRebind(ComponentName(this, NotificationListener::class.java))
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        app.scope.launch { app.vault.add(read(sbn)) }
    }

    private fun read(sbn: StatusBarNotification): List<CapturedItem> {
        val config = app.vault.settings.value.apps.firstOrNull { it.pkg == sbn.packageName && it.notifications }
            ?: return emptyList()
        val n = sbn.notification
        if (sbn.isOngoing || n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return emptyList()
        if (sbn.user != UserHandle.getUserHandleForUid(applicationInfo.uid)) return emptyList()

        val title = n.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val style = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(n)
        val conversation: String
        val items: List<CapturedItem>
        if (style != null && style.messages.isNotEmpty()) {
            conversation = style.conversationTitle?.toString()?.trim()?.ifEmpty { null }
                ?: style.messages.lastOrNull { it.person?.name != null }?.person?.name?.toString()
                ?: title.ifEmpty { config.label }
            items = style.messages.mapNotNull { m ->
                val text = m.text?.toString()?.trim() ?: return@mapNotNull null
                // MessagingStyle leaves the person out for messages the phone's owner sent.
                item(config.pkg, config.label, conversation, m.person?.name?.toString() ?: "Me", text, m.timestamp)
            }
        } else {
            conversation = title.ifEmpty { config.label }
            val text = (n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: n.extras.getCharSequence(Notification.EXTRA_TEXT))
                ?.toString()?.trim().orEmpty()
            items = listOf(item(config.pkg, config.label, conversation, null, text, sbn.postTime))
        }
        val useful = items.filter { it.text.isNotEmpty() && !isHidden(it.text) }
        if (useful.isNotEmpty()) n.contentIntent?.let { intents[conversationKey(config.pkg, conversation)] = it }
        return useful
    }

    private fun item(pkg: String, label: String, conversation: String, sender: String?, text: String, time: Long) =
        CapturedItem(sha(pkg, conversation, sender.orEmpty(), "$time", text), pkg, label, conversation, sender, text, time, Source.NOTIFICATION)

    companion object {
        val connected = MutableStateFlow(false)

        /** Memory only. After a restart, tapping a card opens the app instead of the conversation. */
        private val intents: MutableMap<String, PendingIntent> = Collections.synchronizedMap(
            object : LinkedHashMap<String, PendingIntent>() {
                override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, PendingIntent>?) = size > 300
            }
        )

        fun intentFor(key: String): PendingIntent? = intents[key]

        /** Android 15+ swaps login codes for this sentence. There is nothing in it to summarise. */
        private val hiddenText: Set<String> by lazy {
            val res = Resources.getSystem()
            val id = res.getIdentifier("redacted_notification_message", "string", "android")
            setOfNotNull("Sensitive notification content hidden", if (id != 0) res.getString(id) else null)
        }

        private fun isHidden(text: String) = hiddenText.any { it.equals(text, ignoreCase = true) }
    }
}
