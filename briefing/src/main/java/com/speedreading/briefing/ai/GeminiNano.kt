package com.speedreading.briefing.ai

import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.GenAiException
import com.google.mlkit.genai.common.GenAiException.ErrorCode
import com.google.mlkit.genai.prompt.Feature
import com.google.mlkit.genai.prompt.GenerateContentRequest
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.SystemInstruction
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import com.speedreading.briefing.core.AiFailure
import com.speedreading.briefing.core.Conversation
import com.speedreading.briefing.core.Prompt
import com.speedreading.briefing.core.Triage
import com.speedreading.briefing.core.Triager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

enum class ModelState { UNKNOWN, READY, DOWNLOADABLE, DOWNLOADING, UNAVAILABLE }

data class ModelInfo(val state: ModelState = ModelState.UNKNOWN, val detail: String = "")

class GeminiNano : Triager {
    private val model by lazy { Generation.getClient() }
    private val info = MutableStateFlow(ModelInfo())
    val status: StateFlow<ModelInfo> = info

    private var tokenLimit = 0
    private var systemPrompt = false

    suspend fun refresh(): ModelInfo {
        info.value = try {
            when (model.checkStatus()) {
                FeatureStatus.AVAILABLE -> ModelInfo(ModelState.READY, runCatching { model.getBaseModelName() }.getOrDefault(""))
                FeatureStatus.DOWNLOADABLE -> ModelInfo(ModelState.DOWNLOADABLE)
                FeatureStatus.DOWNLOADING -> ModelInfo(ModelState.DOWNLOADING)
                else -> ModelInfo(ModelState.UNAVAILABLE, "Gemini Nano isn't available on this phone right now.")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            ModelInfo(ModelState.UNAVAILABLE, describe(e))
        }
        return info.value
    }

    suspend fun download() {
        info.value = ModelInfo(ModelState.DOWNLOADING)
        try {
            var failure: String? = null
            model.download().collect {
                when (it) {
                    is DownloadStatus.DownloadProgress ->
                        info.value = ModelInfo(ModelState.DOWNLOADING, "${it.totalBytesDownloaded / 1_000_000} MB")
                    is DownloadStatus.DownloadFailed -> failure = describe(it.e)
                    else -> Unit
                }
            }
            if (failure != null) info.value = ModelInfo(ModelState.DOWNLOADABLE, failure!!) else refresh()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            info.value = ModelInfo(ModelState.DOWNLOADABLE, describe(e))
        }
    }

    override suspend fun triage(c: Conversation): Triage? = try {
        if (tokenLimit == 0) {
            systemPrompt = Feature.SYSTEM_PROMPT in model.getAvailableFeatures()
            tokenLimit = model.getTokenLimit()
        }
        val budget = tokenLimit - OUTPUT_TOKENS
        var text = Prompt.newest(c.transcript, budget * 4)
        var request = request(c, text)
        // The limit covers the prompt and the answer, so shrink until there is room for both.
        var tokens = model.countTokens(request).totalTokens
        while (tokens > budget && text.length > 200) {
            text = Prompt.newest(text, (text.length * 0.9 * budget / tokens).toInt())
            request = request(c, text)
            tokens = model.countTokens(request).totalTokens
        }
        model.generateContent(request).candidates.firstOrNull()?.text?.let { Prompt.parse(it, text) }
    } catch (e: GenAiException) {
        throw classify(e)
    }

    private fun request(c: Conversation, text: String): GenerateContentRequest {
        val user = Prompt.user(c, text)
        val settings: GenerateContentRequest.Builder.() -> Unit = {
            temperature = 0f
            candidateCount = 1
            maxOutputTokens = OUTPUT_TOKENS
        }
        return if (systemPrompt) generateContentRequest(SystemInstruction(Prompt.SYSTEM), TextPart(user), settings)
        else generateContentRequest(TextPart(Prompt.SYSTEM + "\n\n" + user), settings)
    }

    private fun classify(e: GenAiException): AiFailure {
        @Suppress("USELESS_ELVIS")
        val retry = (e.retryDelay ?: java.time.Duration.ZERO).toMillis()
        return when (e.errorCode) {
            ErrorCode.BUSY -> AiFailure.Busy(retry)
            ErrorCode.PER_APP_BATTERY_USE_QUOTA_EXCEEDED -> AiFailure.Quota(retry)
            ErrorCode.BACKGROUND_USE_BLOCKED -> AiFailure.Background()
            ErrorCode.NOT_AVAILABLE, ErrorCode.NOT_SUPPORTED, ErrorCode.NOT_ENOUGH_DISK_SPACE,
            ErrorCode.NEEDS_SYSTEM_UPDATE, ErrorCode.FEATURE_NOT_FOUND, ErrorCode.AICORE_INCOMPATIBLE,
            -> AiFailure.Unavailable(describe(e))
            else -> AiFailure.BadItem()
        }
    }

    /** Fixed text and codes only. Library messages are not shown or logged. */
    private fun describe(e: Exception): String = when ((e as? GenAiException)?.errorCode) {
        ErrorCode.NOT_ENOUGH_DISK_SPACE -> "Not enough free storage for the AI model."
        ErrorCode.NEEDS_SYSTEM_UPDATE -> "The AI model needs a system update."
        ErrorCode.FEATURE_NOT_FOUND -> "The AI model isn't offered to this phone (error 606). This happens with an unlocked bootloader, or before AICore has finished updating."
        ErrorCode.AICORE_INCOMPATIBLE -> "Update \"Android AICore\" in the Play Store."
        null -> "The AI model failed (${e.javaClass.simpleName})."
        else -> "The AI model failed (error ${e.errorCode})."
    }

    private companion object {
        const val OUTPUT_TOKENS = 256
    }
}
