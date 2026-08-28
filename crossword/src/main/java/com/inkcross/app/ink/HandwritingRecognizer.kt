package com.inkcross.app.ink

import com.google.mlkit.common.MlKitException
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.vision.digitalink.DigitalInkRecognition
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModel
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModelIdentifier
import com.google.mlkit.vision.digitalink.DigitalInkRecognizer
import com.google.mlkit.vision.digitalink.DigitalInkRecognizerOptions
import com.google.mlkit.vision.digitalink.Ink as MlInk
import com.google.mlkit.vision.digitalink.RecognitionContext
import com.google.mlkit.vision.digitalink.WritingArea
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.tasks.await

/** Where the handwriting model is in its life: it has to be fetched once before it can be used. */
sealed interface RecognizerStatus {
    data object Idle : RecognizerStatus
    data object Downloading : RecognizerStatus
    data object Ready : RecognizerStatus
    data class Unavailable(val reason: String) : RecognizerStatus
}

/**
 * Turns the strokes written in a square into a letter, using ML Kit's on-device digital
 * ink recognition.
 *
 * The language pack is downloaded once, after which recognition runs offline. Everything
 * here is written so a device without it still works: the status is surfaced to the UI,
 * and the on-screen letter pad remains the way in when recognition is unavailable.
 */
class HandwritingRecognizer {

    private val _status = MutableStateFlow<RecognizerStatus>(RecognizerStatus.Idle)
    val status: StateFlow<RecognizerStatus> = _status.asStateFlow()

    private var recognizer: DigitalInkRecognizer? = null

    /** Fetches the model if it is not on the device yet. Safe to call more than once. */
    suspend fun prepare() {
        if (_status.value == RecognizerStatus.Ready) return
        try {
            val identifier = DigitalInkRecognitionModelIdentifier.fromLanguageTag(LANGUAGE_TAG)
                ?: run {
                    _status.value = RecognizerStatus.Unavailable(
                        "No handwriting model is published for $LANGUAGE_TAG"
                    )
                    return
                }
            val model = DigitalInkRecognitionModel.builder(identifier).build()
            val manager = RemoteModelManager.getInstance()

            if (!manager.isModelDownloaded(model).await()) {
                _status.value = RecognizerStatus.Downloading
                manager.download(model, DownloadConditions.Builder().build()).await()
            }

            recognizer = DigitalInkRecognition.getClient(
                DigitalInkRecognizerOptions.builder(model).build()
            )
            _status.value = RecognizerStatus.Ready
        } catch (error: MlKitException) {
            _status.value = RecognizerStatus.Unavailable(
                error.message ?: "Handwriting recognition is not available on this device"
            )
        } catch (error: Exception) {
            _status.value = RecognizerStatus.Unavailable(
                error.message ?: "The handwriting model could not be downloaded"
            )
        }
    }

    /**
     * Reads the strokes written inside one square.
     *
     * The points are moved so the square's own corner is the origin and the writing area is
     * described as a single square, which is what the recognizer expects for isolated
     * characters and what keeps a letter drawn in the corner of the grid from being read
     * as if it were written far off to the side.
     */
    suspend fun recognizeLetter(
        strokes: List<InkStroke>,
        originX: Float,
        originY: Float,
        cellSize: Float,
    ): Char? {
        val client = recognizer ?: return null
        if (strokes.isEmpty()) return null

        val inkBuilder = MlInk.builder()
        for (stroke in strokes) {
            if (stroke.points.isEmpty()) continue
            val strokeBuilder = MlInk.Stroke.builder()
            for (point in stroke.points) {
                strokeBuilder.addPoint(
                    MlInk.Point.create(point.x - originX, point.y - originY, point.timestamp)
                )
            }
            inkBuilder.addStroke(strokeBuilder.build())
        }

        val context = RecognitionContext.builder()
            .setWritingArea(WritingArea(cellSize, cellSize))
            .setPreContext("")
            .build()

        return try {
            val result = client.recognize(inkBuilder.build(), context).await()
            LetterCandidates.bestLetter(result.candidates.map { it.text })
        } catch (error: Exception) {
            null
        }
    }

    fun close() {
        recognizer?.close()
        recognizer = null
        if (_status.value == RecognizerStatus.Ready) _status.value = RecognizerStatus.Idle
    }

    private companion object {
        const val LANGUAGE_TAG = "en-US"
    }
}
