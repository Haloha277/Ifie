package com.ifie.browser.userscript

import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

data class NativeHttpResult(
    val ok: Boolean,
    val status: Int = 0,
    val statusText: String = "",
    val finalUrl: String = "",
    val contentType: String = "text/plain",
    val responseHeaders: String = "",
    val responseText: String = "",
    val base64: String? = null,
    val error: String? = null,
    val timedOut: Boolean = false
)

/**
 * Native HTTP client using Android HttpURLConnection (zero external dependencies).
 * Bypasses WebView CORS cleanly because requests originate outside WebView's renderer.
 */
object UserscriptHttpClient {
    private const val MAX_RESPONSE_BYTES = 4 * 1024 * 1024
    private const val MAX_REDIRECTS = 3

    private val blockedHeaders = setOf(
        "host",
        "connection",
        "content-length",
        "transfer-encoding",
        "cookie",
        "origin",
        "referer"
    )

    fun executeRequest(
        method: String,
        urlString: String,
        headersJson: JSONObject? = null,
        body: String? = null,
        timeoutMs: Int = 10000,
        responseType: String = "text",
        httpsOnly: Boolean = true
    ): NativeHttpResult {
        var currentUrl = urlString.trim()
        val normalizedMethod = method.uppercase()

        try {
            var hop = 0
            while (hop <= MAX_REDIRECTS) {
                val url = URL(currentUrl)
                val protocol = url.protocol.lowercase()
                if (protocol != "http" && protocol != "https") {
                    return NativeHttpResult(ok = false, error = "Only HTTP/HTTPS URLs are allowed")
                }
                if (httpsOnly && protocol != "https") {
                    return NativeHttpResult(ok = false, error = "HTTPS is required by IFIE privacy settings")
                }

                val conn = (url.openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    requestMethod = if (hop > 0 && (normalizedMethod == "POST" || normalizedMethod == "PUT")) {
                        "GET"
                    } else {
                        normalizedMethod
                    }
                    connectTimeout = timeoutMs.coerceIn(1000, 15000)
                    readTimeout = timeoutMs.coerceIn(1000, 15000)
                    setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14; IFIE Browser) AppleWebKit/537.36")
                }

                headersJson?.let { hdr ->
                    val keys = hdr.keys()
                    while (keys.hasNext()) {
                        val key = keys.next()
                        if (key.lowercase() !in blockedHeaders) {
                            conn.setRequestProperty(key, hdr.optString(key, ""))
                        }
                    }
                }

                if (hop == 0 && body != null && normalizedMethod != "GET" && normalizedMethod != "HEAD") {
                    conn.doOutput = true
                    conn.outputStream.use { out ->
                        out.write(body.toByteArray(Charsets.UTF_8))
                    }
                }

                val status = conn.responseCode
                if (status in 300..399) {
                    val location = conn.getHeaderField("Location")
                    conn.disconnect()
                    if (location.isNullOrBlank()) {
                        return NativeHttpResult(ok = true, status = status, finalUrl = currentUrl)
                    }
                    currentUrl = URL(url, location).toString()
                    hop++
                    continue
                }

                val stream: InputStream? = if (status >= 400) conn.errorStream else conn.inputStream
                val bytes = stream?.use { readCapped(it, MAX_RESPONSE_BYTES) } ?: ByteArray(0)
                val contentType = conn.contentType ?: "application/octet-stream"
                val statusText = conn.responseMessage ?: ""
                val headerText = buildString {
                    conn.headerFields.forEach { (k, values) ->
                        if (k != null) {
                            values.forEach { v -> append("$k: $v\r\n") }
                        }
                    }
                }.trimEnd()
                conn.disconnect()

                val isBinary = responseType == "arraybuffer" || responseType == "blob"
                return NativeHttpResult(
                    ok = true,
                    status = status,
                    statusText = statusText,
                    finalUrl = currentUrl,
                    contentType = contentType,
                    responseHeaders = headerText,
                    responseText = if (isBinary) "" else String(bytes, Charsets.UTF_8),
                    base64 = if (isBinary) Base64.encodeToString(bytes, Base64.NO_WRAP) else null
                )
            }
            return NativeHttpResult(ok = false, error = "Too many redirects")
        } catch (e: java.net.SocketTimeoutException) {
            return NativeHttpResult(ok = false, timedOut = true, error = "Request timed out")
        } catch (e: Exception) {
            return NativeHttpResult(ok = false, error = e.message ?: "Network error")
        }
    }

    private fun readCapped(input: InputStream, maxBytes: Int): ByteArray {
        val output = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        var total = 0
        while (true) {
            val read = input.read(buffer)
            if (read == -1) break
            total += read
            if (total > maxBytes) {
                throw IllegalStateException("Response exceeded ${maxBytes / 1024}KB limit")
            }
            output.write(buffer, 0, read)
        }
        return output.toByteArray()
    }
}
