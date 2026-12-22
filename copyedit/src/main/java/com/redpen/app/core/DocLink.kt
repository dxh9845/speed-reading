package com.redpen.app.core

object DocLink {
    private val inPath = Regex("""docs\.google\.com/(?:a/[^/\s]+/)?document/(?:u/\d+/)?d/([A-Za-z0-9_-]{20,})""")
    private val inQuery = Regex("""(?:drive|docs)\.google\.com/\S*[?&]id=([A-Za-z0-9_-]{20,})""")
    private val bare = Regex("""[A-Za-z0-9_-]{25,}""")

    /** Finds the document ID in a link, in shared text that contains a link, or in a bare ID. */
    fun parse(input: String): String? {
        val text = input.trim()
        return inPath.find(text)?.groupValues?.get(1)
            ?: inQuery.find(text)?.groupValues?.get(1)
            ?: text.takeIf { bare.matches(it) }
    }
}
