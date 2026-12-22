package com.redpen.app.data

import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognition
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognitionModel
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognitionModelIdentifier
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognizer
import com.google.mlkit.vision.digitalink.recognition.DigitalInkRecognizerOptions
import com.google.mlkit.vision.digitalink.recognition.Ink
import com.google.mlkit.vision.digitalink.recognition.RecognitionContext
import com.google.mlkit.vision.digitalink.recognition.WritingArea
import java.util.Locale
import kotlinx.coroutines.tasks.await

data class InkPoint(val x: Float, val y: Float, val t: Long)

fun interface HandwritingReader {
    /** Returns possible readings, best first. */
    suspend fun read(strokes: List<List<InkPoint>>, width: Float, height: Float, preceding: String): List<String>
}

/** Reads handwriting on the device. The language model downloads once, the first time it is used. */
class MlKitHandwriting : HandwritingReader {
    private var recognizer: DigitalInkRecognizer? = null

    suspend fun prepare(): DigitalInkRecognizer {
        recognizer?.let { return it }
        val id = runCatching {
            DigitalInkRecognitionModelIdentifier.fromLanguageTag(Locale.getDefault().toLanguageTag())
        }.getOrNull() ?: DigitalInkRecognitionModelIdentifier.fromLanguageTag("en-US")!!
        val model = DigitalInkRecognitionModel.builder(id).build()
        RemoteModelManager.getInstance().download(model, DownloadConditions.Builder().build()).await()
        return DigitalInkRecognition.getClient(DigitalInkRecognizerOptions.builder(model).build())
            .also { recognizer = it }
    }

    override suspend fun read(
        strokes: List<List<InkPoint>>,
        width: Float,
        height: Float,
        preceding: String,
    ): List<String> {
        val ink = Ink.builder()
        for (stroke in strokes) {
            val s = Ink.Stroke.builder()
            stroke.forEach { s.addPoint(Ink.Point.create(it.x, it.y, it.t)) }
            ink.addStroke(s.build())
        }
        val context = RecognitionContext.builder()
            .setPreContext(preceding.takeLast(20))
            .setWritingArea(WritingArea(width, height))
            .build()
        return prepare().recognize(ink.build(), context).await().candidates.map { it.text }.distinct()
    }

    fun close() {
        recognizer?.close()
        recognizer = null
    }
}
