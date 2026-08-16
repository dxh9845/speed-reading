package com.inkcross.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

/** Solver preferences, all of which affect how the pen behaves. */
data class Settings(
    val stylusOnlyWriting: Boolean = true,
    val inkSettleMillis: Long = 550L,
    val checkAsYouGo: Boolean = false,
    val skipFilledSquares: Boolean = true,
) {
    companion object {
        val settleChoices = listOf(350L, 550L, 800L, 1200L)
    }
}

private val Context.settingsDataStore: DataStore<Preferences> by preferencesDataStore("crossword")

class SettingsRepository(private val context: Context) {

    val settings: Flow<Settings> = context.settingsDataStore.data.map { preferences ->
        Settings(
            stylusOnlyWriting = preferences[STYLUS_ONLY] ?: true,
            inkSettleMillis = preferences[SETTLE_MILLIS] ?: 550L,
            checkAsYouGo = preferences[CHECK_AS_YOU_GO] ?: false,
            skipFilledSquares = preferences[SKIP_FILLED] ?: true,
        )
    }

    suspend fun setStylusOnlyWriting(value: Boolean) = put(STYLUS_ONLY, value)

    suspend fun setInkSettleMillis(value: Long) = put(SETTLE_MILLIS, value)

    suspend fun setCheckAsYouGo(value: Boolean) = put(CHECK_AS_YOU_GO, value)

    suspend fun setSkipFilledSquares(value: Boolean) = put(SKIP_FILLED, value)

    private suspend fun <T> put(key: Preferences.Key<T>, value: T) {
        context.settingsDataStore.edit { it[key] = value }
    }

    private companion object {
        val STYLUS_ONLY = booleanPreferencesKey("stylus_only_writing")
        val SETTLE_MILLIS = longPreferencesKey("ink_settle_millis")
        val CHECK_AS_YOU_GO = booleanPreferencesKey("check_as_you_go")
        val SKIP_FILLED = booleanPreferencesKey("skip_filled_squares")
    }
}
