package com.kikocastro.noltz

import android.content.res.AssetManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.IOException

internal class OfflineClient(private val assets: AssetManager) : WebViewClient() {
    // Even links to packaged assets cannot replace the top-level document.
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
        if (request.method != "GET") return denied()
        val (path, mime) = LocalPage.asset(request.url.toString(), request.isForMainFrame)
            ?: return denied()
        val body = try {
            assets.open(path)
        } catch (_: IOException) {
            return denied()
        }
        val headers = mapOf(
            "Content-Security-Policy" to LocalPage.POLICY,
            "Cache-Control" to "no-store",
            "X-Content-Type-Options" to "nosniff",
            "Referrer-Policy" to "no-referrer",
        )
        return WebResourceResponse(mime, if (mime.startsWith("text/")) "UTF-8" else null,
            200, "OK", headers, body)
    }

    private fun denied() = WebResourceResponse(
        "text/plain", "UTF-8", 404, "Not Found", emptyMap(), null,
    )
}
