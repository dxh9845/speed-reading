package com.redpen.app.data

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import java.security.MessageDigest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.tasks.await

/** Thrown for failures whose message can be shown to the user as it is. */
class UserFacingException(message: String, val status: Int? = null) : Exception(message)

/** What the app asks Google for. Each is requested only when it is first needed. */
enum class Access(val scope: String) {
    DOCUMENTS("https://www.googleapis.com/auth/documents"),

    /** Lists files by name. It cannot open or change them. */
    FILE_NAMES("https://www.googleapis.com/auth/drive.metadata.readonly"),
}

/** Gets short-lived access tokens for Google APIs from Google Play services. */
class GoogleAuth(private val context: Context) {
    private val client = Identity.getAuthorizationClient(context)

    private val _consent = MutableStateFlow<PendingIntent?>(null)

    /** A Google consent screen that the activity needs to show. */
    val consent: StateFlow<PendingIntent?> = _consent
    private var waiting: CompletableDeferred<Intent?>? = null

    suspend fun token(access: Access): String = try {
        val request = AuthorizationRequest.builder().setRequestedScopes(listOf(Scope(access.scope))).build()
        var result = client.authorize(request).await()
        if (result.hasResolution()) {
            val answer = CompletableDeferred<Intent?>().also { waiting = it }
            _consent.value = result.pendingIntent
            val data = answer.await() ?: throw UserFacingException("Google sign-in was cancelled.")
            result = client.getAuthorizationResultFromIntent(data)
        }
        result.accessToken ?: throw UserFacingException("Google did not return an access token.")
    } catch (e: ApiException) {
        throw UserFacingException(
            when (e.statusCode) {
                CommonStatusCodes.CANCELED -> "Google sign-in was cancelled."
                CommonStatusCodes.NETWORK_ERROR -> "No connection to Google."
                CommonStatusCodes.DEVELOPER_ERROR, CommonStatusCodes.INTERNAL_ERROR ->
                    "Google doesn't recognise this build of the app. Create an Android OAuth client with " +
                        "package ${context.packageName} and SHA-1 ${signingSha1()} (see the README)."
                else -> "Google sign-in failed (code ${e.statusCode})."
            }
        )
    }

    suspend fun invalidate(token: String) {
        runCatching { client.clearToken(ClearTokenRequest.builder().setToken(token).build()).await() }
    }

    fun consentShown() {
        _consent.value = null
    }

    fun consentFinished(data: Intent?) {
        waiting?.complete(data)
        waiting = null
    }

    @Suppress("DEPRECATION")
    private fun signingSha1(): String = runCatching {
        val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
        MessageDigest.getInstance("SHA-1").digest(info.signatures!!.first().toByteArray())
            .joinToString(":") { "%02X".format(it) }
    }.getOrDefault("unknown")
}
