package com.speedreading.briefing

import android.app.Application
import com.speedreading.briefing.ai.GeminiNano
import com.speedreading.briefing.core.AppConfig
import com.speedreading.briefing.data.Vault
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class BriefingApp : Application() {
    val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Default + CoroutineExceptionHandler { _, e ->
            // Class name only, as messages could quote private text.
            android.util.Log.e("Briefing", "Background task failed: ${e.javaClass.simpleName}")
        }
    )
    val vault by lazy { Vault(this) }
    val ai by lazy { GeminiNano() }
    val runner by lazy { BriefingRunner(this) }

    override fun onCreate() {
        super.onCreate()
        scope.launch {
            if (!vault.settings.value.seeded) {
                val found = SUGGESTED.filter { (pkg, _) -> packageManager.getLaunchIntentForPackage(pkg) != null }
                vault.updateSettings { it.copy(seeded = true, apps = found.map { (pkg, name) -> AppConfig(pkg, name) }) }
            }
            vault.purge()
            Alarms.schedule(this@BriefingApp)
        }
    }

    companion object {
        const val SIGNAL = "org.thoughtcrime.securesms"
        private val SUGGESTED = listOf(
            SIGNAL to "Signal",
            "com.google.android.apps.messaging" to "Google Messages",
            "com.samsung.android.messaging" to "Samsung Messages",
            "com.google.android.gm" to "Gmail",
            "com.samsung.android.email.provider" to "Samsung Email",
        )
    }
}
