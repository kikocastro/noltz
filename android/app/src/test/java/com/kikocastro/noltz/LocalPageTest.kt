package com.kikocastro.noltz

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import org.junit.Assert.*
import org.junit.Test

class LocalPageTest {
    @Test fun onlyPackagedModulesAndTheEntrypointCanLoad() {
        val origin = "https://noltz.local"
        assertEquals("index.html" to "text/html", LocalPage.asset(LocalPage.HOME, true))
        assertEquals("noltz.wasm" to "application/wasm", LocalPage.asset("$origin/noltz.wasm", false))
        assertEquals("lib/port.js" to "text/javascript", LocalPage.asset("$origin/lib/port.js", false))
        assertNull(LocalPage.asset(LocalPage.HOME, false))
        assertNull(LocalPage.asset("$origin/other.html", true))
        for (url in listOf(
            "http://noltz.local/file.js", "https://noltz.local.example/file.js",
            "https://noltz.local@example.net/file.js", "https://noltz.local:8000/file.js",
            "file:///data/private.md", "data:text/html,test", "content://other/text.js",
            "$origin/../private.js", "$origin/%2e%2e/private.js", "$origin/.hidden.js",
            "$origin/missing.exe", "$origin/dir//file.js",
        )) assertNull(url, LocalPage.asset(url, false))
    }

    @Test fun externalNavigationRequiresAWebHost() {
        assertTrue(LocalPage.external("https://example.net/page?sort=1#title"))
        assertTrue(LocalPage.external("http://example.net:80"))
        for (url in listOf("javascript:alert(1)", "file:///path", "content://folder", "intent://app",
            "//example.net", "https://a@b", "https:/nohost", "https://host\n/")) {
            assertFalse(url, LocalPage.external(url))
        }
    }

    @Test fun quotesAndExecutableLookingTextRemainData() {
        val value = "\"'); throw 42; //\n</script>\u2028\u2029\u0000Olá 👩🏽‍💻"
        val reply = LocalPage.reply(value, true, JSONObject().put("text", value))
        val data = parse("noltzReply", reply)
        assertEquals(value, data.getString(0))
        assertEquals(true, data.getBoolean(1))
        assertEquals(value, data.getJSONObject(2).getString("text"))
        assertEquals(value, parse("noltzEvent", LocalPage.event("share", value)).getString(1))
    }

    private fun parse(name: String, source: String): JSONArray {
        val literal = source.removePrefix("window.$name(...JSON.parse(").removeSuffix("))")
        val token = JSONTokener(literal)
        val data = token.nextValue() as String
        assertFalse(token.more())
        return JSONArray(data)
    }
}
