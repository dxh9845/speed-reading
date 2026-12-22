package com.redpen.app

import com.redpen.app.data.DriveApi
import java.net.URLDecoder
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DriveApiTest {
    @Test fun `quotes and backslashes in a search are escaped`() {
        val url = URLDecoder.decode(DriveApi.url(" Dan's \\ notes ", "p2"), "UTF-8")
        assertTrue(url, "name contains 'Dan\\'s \\\\ notes'&" in url)
        assertTrue(url.endsWith("&pageToken=p2"))
        assertTrue("name contains" !in DriveApi.url("  ", null))
    }

    @Test fun `files are read with owner and access`() {
        val page = DriveApi.parse(
            """{"nextPageToken":"n","files":[
            {"id":"a","name":"Mine","modifiedTime":"2026-12-01T10:00:00.000Z","ownedByMe":true,
             "owners":[{"displayName":"Me"}],"capabilities":{"canEdit":true,"canComment":true}},
            {"id":"b","name":"Theirs","ownedByMe":false,"owners":[{"displayName":"Sam"}],
             "capabilities":{"canEdit":false,"canComment":false}},
            {"id":"c","name":"Shared drive","capabilities":{"canEdit":false,"canComment":true}}]}"""
        )
        assertEquals("n", page.next)
        assertEquals(listOf(null, "Sam", null), page.docs.map { it.owner })
        assertEquals(listOf(true, false, true), page.docs.map { it.writable })
        assertEquals(DriveApi.parse("{}").docs, emptyList<Any>())
    }
}
