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

/** Splits strokes into written lines, since the recogniser reads only one line at a time. */
fun writtenLines(strokes: List<List<InkPoint>>): List<List<List<InkPoint>>> {
    class Line(val own: MutableList<List<InkPoint>>) {
        val points get() = own.flatten()
        val top get() = points.minOf { it.y }
        val bottom get() = points.maxOf { it.y }
        val left get() = points.minOf { it.x }
        val right get() = points.maxOf { it.x }
    }
    val lines = mutableListOf<Line>()
    for (stroke in strokes.filter { it.isNotEmpty() }) {
        val middle = (stroke.minOf { it.y } + stroke.maxOf { it.y }) / 2
        val current = lines.lastOrNull()
        // A new line sits below the last one and starts back towards its left, unlike a comma.
        val returns = current != null && middle > current.bottom &&
            stroke.minOf { it.x } < (current.left + current.right) / 2
        when {
            current == null || returns -> lines += Line(mutableListOf(stroke))
            // A dot or cross added late may belong to a line above.
            else -> (lines.lastOrNull { middle in it.top..it.bottom } ?: current).own += stroke
        }
    }
    return lines.map { it.own }
}

/** Reads writing of any number of lines. Alternatives are only offered for a single line. */
suspend fun HandwritingReader.readAll(strokes: List<List<InkPoint>>, width: Float, preceding: String): List<String> {
    val lines = writtenLines(strokes)
    val readings = mutableListOf<List<String>>()
    var before = preceding
    for (line in lines) {
        val points = line.flatten()
        val height = maxOf(1f, points.maxOf { it.y } - points.minOf { it.y })
        val reading = read(line, width, height, before).filter { it.isNotBlank() }
        readings += reading
        before += " " + reading.firstOrNull().orEmpty()
    }
    return readings.singleOrNull()
        ?: listOf(readings.mapNotNull { it.firstOrNull() }.joinToString(" ")).filter { it.isNotBlank() }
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
