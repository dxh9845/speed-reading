package com.speedreading.app.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

enum class FocusMode {
    /** One chunk at a time at a fixed focal point, with the ORP letter tinted. */
    RSVP,

    /** Full text with a moving highlight that paces you through it. */
    HIGHLIGHT,

    /** Full text with bolded word onsets (bionic style) plus the moving highlight. */
    BIONIC,
}

data class ReaderSettings(
    val wpm: Int = 300,
    val chunkSize: Int = 1,
    val focusMode: FocusMode = FocusMode.RSVP,
    val smartPacing: Boolean = true,
    val showGuides: Boolean = true,
    /** Pin the ORP letter to the crosshair instead of centering the whole word. */
    val anchorOrp: Boolean = false,
    val fontScale: Float = 1.0f,
) {
    companion object {
        const val MIN_WPM = 100
        const val MAX_WPM = 1000
        const val WPM_STEP = 25
        const val MAX_CHUNK = 4
        const val MIN_FONT_SCALE = 0.7f
        const val MAX_FONT_SCALE = 1.6f
    }
}

private val Context.dataStore by preferencesDataStore(name = "reader_settings")

class SettingsRepository(private val context: Context) {

    private object Keys {
        val WPM = intPreferencesKey("wpm")
        val CHUNK_SIZE = intPreferencesKey("chunk_size")
        val FOCUS_MODE = stringPreferencesKey("focus_mode")
        val SMART_PACING = booleanPreferencesKey("smart_pacing")
        val SHOW_GUIDES = booleanPreferencesKey("show_guides")
        val ANCHOR_ORP = booleanPreferencesKey("anchor_orp")
        val FONT_SCALE = floatPreferencesKey("font_scale")
    }

    val settings: Flow<ReaderSettings> = context.dataStore.data.map { prefs ->
        val defaults = ReaderSettings()
        ReaderSettings(
            wpm = (prefs[Keys.WPM] ?: defaults.wpm)
                .coerceIn(ReaderSettings.MIN_WPM, ReaderSettings.MAX_WPM),
            chunkSize = (prefs[Keys.CHUNK_SIZE] ?: defaults.chunkSize)
                .coerceIn(1, ReaderSettings.MAX_CHUNK),
            focusMode = prefs[Keys.FOCUS_MODE]
                ?.let { name -> FocusMode.entries.firstOrNull { it.name == name } }
                ?: defaults.focusMode,
            smartPacing = prefs[Keys.SMART_PACING] ?: defaults.smartPacing,
            showGuides = prefs[Keys.SHOW_GUIDES] ?: defaults.showGuides,
            anchorOrp = prefs[Keys.ANCHOR_ORP] ?: defaults.anchorOrp,
            fontScale = (prefs[Keys.FONT_SCALE] ?: defaults.fontScale)
                .coerceIn(ReaderSettings.MIN_FONT_SCALE, ReaderSettings.MAX_FONT_SCALE),
        )
    }

    suspend fun save(settings: ReaderSettings) {
        context.dataStore.edit { prefs ->
            prefs[Keys.WPM] = settings.wpm
            prefs[Keys.CHUNK_SIZE] = settings.chunkSize
            prefs[Keys.FOCUS_MODE] = settings.focusMode.name
            prefs[Keys.SMART_PACING] = settings.smartPacing
            prefs[Keys.SHOW_GUIDES] = settings.showGuides
            prefs[Keys.ANCHOR_ORP] = settings.anchorOrp
            prefs[Keys.FONT_SCALE] = settings.fontScale
        }
    }
}
