package com.kikocastro.noltz

import org.json.JSONArray
import org.json.JSONObject
import java.net.URI

/** Only this origin gets the bridge. All file access goes through the host. */
internal object LocalPage {
    const val HOME = "https://noltz.local/index.html"
    const val POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; " +
        "style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; " +
        "connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

    private val allowedPath = Regex("[A-Za-z0-9_-][A-Za-z0-9_.-]*")
    private val mime = mapOf(
        "html" to "text/html",
        "js" to "text/javascript",
        "mjs" to "text/javascript",
        "css" to "text/css",
        "json" to "application/json",
        "wasm" to "application/wasm",
        "woff2" to "font/woff2",
        "svg" to "image/svg+xml",
        "png" to "image/png",
    )

    fun asset(url: String, mainFrame: Boolean): Pair<String, String>? {
        if (mainFrame && url != HOME) return null
        val uri = runCatching { URI(url) }.getOrNull() ?: return null
        if (uri.scheme != "https" || uri.rawAuthority != "noltz.local") return null
        val path = uri.rawPath.removePrefix("/")
        if (!path.split('/').all { allowedPath.matches(it) }) return null
        val type = mime[path.substringAfterLast('.', "")] ?: return null
        if (type == "text/html" && !mainFrame) return null
        return path to type
    }

    fun external(url: String): Boolean {
        val uri = runCatching { URI(url) }.getOrNull() ?: return false
        return (uri.scheme == "https" || uri.scheme == "http") &&
            uri.host != null && uri.userInfo == null
    }

    // JSON strings are data, including literal quotes and paragraph separators in notes.
    fun reply(id: String, success: Boolean, value: Any): String =
        "window.noltzReply(...${arguments(id, success, value)})"

    fun event(name: String, text: String?): String =
        "window.noltzEvent(...${arguments(name, text ?: JSONObject.NULL)})"

    private fun arguments(vararg values: Any): String {
        val array = JSONArray()
        values.forEach { array.put(it) }
        return "JSON.parse(${JSONObject.quote(array.toString())})"
    }
}
