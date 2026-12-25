package com.speedreading.briefing

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.speedreading.briefing.ui.AppUi

class MainActivity : ComponentActivity() {
    private val app get() = application as BriefingApp

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setRecentsScreenshotEnabled(false)
        setContent { AppUi(app) }
    }

    override fun onResume() {
        super.onResume()
        app.runner.foreground.value = true
    }

    override fun onPause() {
        app.runner.foreground.value = false
        super.onPause()
    }
}

/** What the reminder opens. Starts a briefing and shows the app. */
class RunActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) {
            startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            (application as BriefingApp).runner.start()
        }
        finish()
    }
}
