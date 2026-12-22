package com.redpen.app.data

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** The connection dropped after a write was sent, so it may or may not have been applied. */
class UncertainWriteException : Exception()

/** Signed-in requests to Google APIs. */
class GoogleHttp(private val auth: GoogleAuth) {
    suspend fun call(access: Access, method: String, url: String, body: String? = null): String {
        val token = auth.token(access)
        return try {
            request(method, url, body, token)
        } catch (e: UserFacingException) {
            if (e.status != 401) throw e
            // Play services can hand out a cached token that has since expired.
            auth.invalidate(token)
            request(method, url, body, auth.token(access))
        }
    }

    private suspend fun request(method: String, url: String, body: String?, token: String): String =
        withContext(Dispatchers.IO) {
            val connection = URL(url).openConnection() as HttpURLConnection
            try {
                connection.requestMethod = method
                connection.connectTimeout = 15_000
                connection.readTimeout = 60_000
                connection.setRequestProperty("Authorization", "Bearer $token")
                if (body != null) {
                    connection.doOutput = true
                    connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
                connection.connect()
                try {
                    if (body != null) connection.outputStream.use { it.write(body.toByteArray()) }
                    val status = connection.responseCode
                    if (status in 200..299) return@withContext connection.inputStream.bufferedReader().readText()
                    val error = connection.errorStream?.bufferedReader()?.readText().orEmpty()
                    throw UserFacingException(explain(status, error), status)
                } catch (e: IOException) {
                    throw if (body != null) UncertainWriteException() else e
                }
            } finally {
                connection.disconnect()
            }
        }

    private fun explain(status: Int, body: String): String {
        val detail = runCatching {
            Json.parseToJsonElement(body).jsonObject["error"]!!.jsonObject["message"]!!.jsonPrimitive.content
        }.getOrNull()
        return when (status) {
            403 -> "Google refused access." + detail?.let { "\n\n$it" }.orEmpty()
            429 -> "Google is limiting requests. Wait a minute and try again."
            else -> "Google error $status." + detail?.let { "\n\n$it" }.orEmpty()
        }
    }
}
