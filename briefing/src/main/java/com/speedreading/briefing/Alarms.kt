package com.speedreading.briefing

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.speedreading.briefing.core.nextReminder
import kotlinx.coroutines.launch
import java.time.ZonedDateTime

object Alarms {
    const val REMIND = "com.speedreading.briefing.REMIND"
    const val PURGE = "com.speedreading.briefing.PURGE"

    fun schedule(context: Context) {
        val app = context.applicationContext as BriefingApp
        val alarms = context.getSystemService(AlarmManager::class.java)
        val remind = pending(context, REMIND)
        val next = nextReminder(ZonedDateTime.now(), app.vault.settings.value)
        if (next == null) alarms.cancel(remind)
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toInstant().toEpochMilli(), remind)
        // Deletes expired messages even if the app isn't opened.
        alarms.setInexactRepeating(
            AlarmManager.RTC, System.currentTimeMillis() + AlarmManager.INTERVAL_HOUR, AlarmManager.INTERVAL_HOUR, pending(context, PURGE),
        )
    }

    private fun pending(context: Context, action: String) = PendingIntent.getBroadcast(
        context, 0, Intent(context, AlarmReceiver::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    fun notifyReady(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel("reminder", "Briefing reminder", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(
            context, 1, Intent(context, RunActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE,
        )
        manager.notify(
            1,
            Notification.Builder(context, "reminder")
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle("Your briefing is ready to run")
                .setContentText("Tap to read and summarise your messages.")
                .setContentIntent(open)
                .setAutoCancel(true)
                .build(),
        )
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext as BriefingApp
        if (intent.action == Alarms.REMIND) Alarms.notifyReady(context)
        val pending = goAsync()
        app.scope.launch {
            try {
                app.vault.purge()
                if (intent.action != Alarms.PURGE) Alarms.schedule(context)
            } finally {
                pending.finish()
            }
        }
    }
}
