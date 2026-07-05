package com.speedreading.app.pdf

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper

/** Reads document content and display names from SAF/share URIs. */
object DocumentLoader {

    fun extractPdfText(context: Context, uri: Uri): String {
        PDFBoxResourceLoader.init(context.applicationContext)
        val input = context.contentResolver.openInputStream(uri)
            ?: throw IllegalStateException("Could not open the selected PDF.")
        input.use { stream ->
            PDDocument.load(stream).use { document ->
                if (document.isEncrypted) {
                    throw IllegalStateException("This PDF is password protected.")
                }
                val stripper = PDFTextStripper().apply { sortByPosition = true }
                return stripper.getText(document)
            }
        }
    }

    fun readTextFile(context: Context, uri: Uri): String {
        val input = context.contentResolver.openInputStream(uri)
            ?: throw IllegalStateException("Could not open the selected file.")
        return input.use { it.readBytes().toString(Charsets.UTF_8) }
    }

    fun displayName(context: Context, uri: Uri): String? {
        context.contentResolver
            .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst() && !cursor.isNull(0)) {
                    return cursor.getString(0)
                }
            }
        return uri.lastPathSegment
    }
}
