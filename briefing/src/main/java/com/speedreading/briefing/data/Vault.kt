package com.speedreading.briefing.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Log
import com.speedreading.briefing.core.Briefings
import com.speedreading.briefing.core.CapturedItem
import com.speedreading.briefing.core.Messages
import com.speedreading.briefing.core.Settings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** A value kept in memory and in one file, encrypted with a key that can't leave the phone. */
class EncryptedValue<T>(file: File, private val serializer: KSerializer<T>, private val empty: T) {
    private val file = AtomicFile(file)
    private val json = Json { ignoreUnknownKeys = true }
    private val lock = Mutex()
    private val state = MutableStateFlow(load())
    val flow: StateFlow<T> = state

    suspend fun update(change: (T) -> T) = withContext(Dispatchers.IO) {
        lock.withLock {
            val next = change(state.value)
            if (next != state.value) {
                save(next)
                state.value = next
            }
        }
    }

    private fun load(): T {
        if (!file.baseFile.exists()) return empty
        return try {
            val bytes = file.readFully()
            val cipher = Cipher.getInstance(TRANSFORM)
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV))
            json.decodeFromString(serializer, cipher.doFinal(bytes, IV, bytes.size - IV).decodeToString())
        } catch (e: Exception) {
            // Class name only: the message of a parse error can quote the data.
            Log.e("Vault", "Could not read ${file.baseFile.name}: ${e.javaClass.simpleName}")
            empty
        }
    }

    private fun save(value: T) {
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val sealed = cipher.iv + cipher.doFinal(json.encodeToString(serializer, value).toByteArray())
        val out = file.startWrite()
        try {
            out.write(sealed)
            file.finishWrite(out)
        } catch (e: Exception) {
            file.failWrite(out)
            throw e
        }
    }

    private companion object {
        const val TRANSFORM = "AES/GCM/NoPadding"
        const val IV = 12
        const val ALIAS = "briefing"

        @Synchronized
        fun key(): SecretKey {
            val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
            return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
                init(
                    KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .build()
                )
            }.generateKey()
        }
    }
}

class Vault(context: Context) {
    private val messagesValue = EncryptedValue(File(context.noBackupFilesDir, "messages"), Messages.serializer(), Messages())
    private val settingsValue = EncryptedValue(File(context.noBackupFilesDir, "settings"), Settings.serializer(), Settings())
    val messages get() = messagesValue.flow
    val settings get() = settingsValue.flow

    suspend fun updateSettings(change: (Settings) -> Settings) {
        settingsValue.update(change)
        purge()
    }

    suspend fun updateMessages(change: (Messages) -> Messages) =
        messagesValue.update { Briefings.expire(change(it), settings.value, System.currentTimeMillis()) }

    suspend fun add(items: List<CapturedItem>) {
        if (items.isNotEmpty()) updateMessages { it.copy(items = Briefings.add(it.items, items)) }
    }

    suspend fun purge() = updateMessages { it }

    suspend fun deleteEverything() = messagesValue.update { Messages(aiPausedUntil = it.aiPausedUntil) }
}
