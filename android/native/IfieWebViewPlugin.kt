package com.ifie.browser.plugins

import android.app.DownloadManager
import android.content.Intent
import android.net.Uri
import android.webkit.CookieManager
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.ifie.browser.userscript.UserscriptInjector
import com.ifie.browser.userscript.UserscriptStorage
import org.json.JSONObject
import org.json.JSONTokener

@CapacitorPlugin(name = "IfieWebView")
class IfieWebViewPlugin : Plugin() {
    private lateinit var webViewManager: IfieWebViewManager
    private lateinit var userscriptStorage: UserscriptStorage
    private lateinit var userscriptInjector: UserscriptInjector

    override fun load() {
        userscriptStorage = UserscriptStorage(context)
        userscriptInjector = UserscriptInjector(context, userscriptStorage, onOpenTab = { url, active ->
            notifyListeners("userscriptOpenTab", JSObject().put("url", url).put("active", active))
        })
        val userscriptPrefs = context.getSharedPreferences("ifie_userscripts", 0)
        userscriptInjector.httpsOnly = userscriptPrefs.getBoolean("enforceHttpsOnly", true)
        userscriptInjector.routeConsoleToGmLog = userscriptPrefs.getBoolean("routeConsoleToGmLog", true)
        userscriptInjector.injectionEnabled = userscriptPrefs.getBoolean("globalEnabled", true) &&
            userscriptPrefs.getBoolean("enableInjection", true)
        webViewManager = IfieWebViewManager(context, bridge.activity, userscriptInjector) { event, tabId, url, title, progress ->
            notifyListeners(event, JSObject().put("tabId", tabId).put("url", url).put("title", title).put("progress", progress))
        }
    }

    @PluginMethod fun createTab(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.createTab(id, call.getBoolean("isPrivate", false) ?: false); call.resolve() }
    }
    @PluginMethod fun destroyTab(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.destroyTab(id); call.resolve() }
    }
    @PluginMethod fun suspendTab(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.suspendTab(id); call.resolve() }
    }
    @PluginMethod fun resumeTab(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.resumeTab(id); call.resolve() }
    }
    @PluginMethod fun setActiveTab(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.setActiveTab(id); call.resolve() }
    }
    @PluginMethod fun setViewport(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        val left = call.getInt("left", 0) ?: 0
        val top = call.getInt("top", 0) ?: 0
        val width = call.getInt("width", 0) ?: 0
        val height = call.getInt("height", 0) ?: 0
        val visible = call.getBoolean("visible", true) ?: true
        bridge.executeOnMainThread { webViewManager.setBounds(id, left, top, width, height, visible); call.resolve() }
    }
    @PluginMethod fun navigate(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        val url = call.getString("url") ?: return call.reject("Missing url")
        val parsed = Uri.parse(url)
        if (parsed.scheme != "http" && parsed.scheme != "https") return call.reject("Only HTTP and HTTPS protocols are allowed")
        val desktop = call.getBoolean("desktopMode", false) ?: false
        val js = call.getBoolean("javaScriptEnabled", true) ?: true
        bridge.executeOnMainThread {
            val prefs = context.getSharedPreferences("ifie_userscripts", 0)
            userscriptInjector.httpsOnly = prefs.getBoolean("enforceHttpsOnly", true)
            userscriptInjector.routeConsoleToGmLog = prefs.getBoolean("routeConsoleToGmLog", true)
            userscriptInjector.injectionEnabled = prefs.getBoolean("globalEnabled", true) &&
                prefs.getBoolean("enableInjection", true)
            webViewManager.navigate(id, url, desktop, js) { finalUrl, title, isHttps ->
                call.resolve(JSObject().put("finalUrl", finalUrl).put("title", title).put("isHttps", isHttps))
            }
        }
    }
    @PluginMethod fun reload(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.reload(id); call.resolve() }
    }
    @PluginMethod fun stopLoading(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.stopLoading(id); call.resolve() }
    }
    @PluginMethod fun goBack(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { call.resolve(JSObject().put("didNavigate", webViewManager.goBack(id))) }
    }
    @PluginMethod fun goForward(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { call.resolve(JSObject().put("didNavigate", webViewManager.goForward(id))) }
    }
    @PluginMethod fun executeAutomationStep(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        val action = call.getString("action") ?: return call.reject("Missing action")
        val permissions = call.getObject("permissions") ?: JSObject()
        val allowed = when (action) {
            "navigate" -> permissions.optBoolean("allowNavigate", false)
            "read_page", "find_elements" -> permissions.optBoolean("allowRead", false)
            "capture_snapshot" -> permissions.optBoolean("allowSnapshot", false)
            "click_element", "type_text", "fill_form", "scroll" -> permissions.optBoolean("allowInteract", false)
            "wait" -> true
            else -> false
        }
        if (!allowed) return call.reject("Automation permission denied for $action")
        if (action in listOf("navigate", "click_element", "type_text", "fill_form") &&
            !(call.getBoolean("approved", false) ?: false)) {
            return call.reject("Explicit approval is required for this action")
        }
        val targetUrl = call.getString("targetUrl")
        if (action == "navigate" && targetUrl != null &&
            !targetUrl.startsWith("https://") && !targetUrl.startsWith("http://")) {
            return call.reject("Only HTTP and HTTPS navigation is allowed")
        }
        val selector = call.getString("selector")
        val value = call.getString("value")
        val waitMs = call.getInt("waitMs", 800) ?: 800
        bridge.executeOnMainThread {
            webViewManager.executeAutomationStep(tabId, action, targetUrl, selector, value, waitMs) { raw ->
                try {
                    val decoded = JSONTokener(raw).nextValue()
                    val obj = if (decoded is String) JSONObject(decoded) else decoded as JSONObject
                    val result = JSObject()
                    val keys = obj.keys()
                    while (keys.hasNext()) {
                        val key = keys.next()
                        result.put(key, obj.get(key))
                    }
                    call.resolve(result)
                } catch (e: Exception) {
                    call.resolve(JSObject().put("ok", false).put("error", "Invalid native automation response: ${e.message}"))
                }
            }
        }
    }

    @PluginMethod fun downloadFile(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        val url = call.getString("url") ?: return call.reject("Missing url")
        val filename = call.getString("filename") ?: "download"
        if (!url.startsWith("https://") && !url.startsWith("http://")) return call.reject("Only HTTP and HTTPS downloads are allowed")
        bridge.executeOnMainThread {
            try {
                val downloadId = webViewManager.downloadFile(tabId, url, filename)
                call.resolve(JSObject().put("downloadId", downloadId))
            } catch (e: Exception) {
                call.reject("Unable to start download: ${e.message}")
            }
        }
    }

    @PluginMethod fun getDownloadStatus(call: PluginCall) {
        val downloadId = call.getLong("downloadId") ?: return call.reject("Missing downloadId")
        val manager = context.getSystemService(android.content.Context.DOWNLOAD_SERVICE) as DownloadManager
        val cursor = manager.query(DownloadManager.Query().setFilterById(downloadId))
        cursor.use {
            if (!it.moveToFirst()) return call.reject("Download not found")
            val rawStatus = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
            val status = when (rawStatus) {
                DownloadManager.STATUS_PENDING, DownloadManager.STATUS_PAUSED -> "queued"
                DownloadManager.STATUS_RUNNING -> "downloading"
                DownloadManager.STATUS_SUCCESSFUL -> "completed"
                DownloadManager.STATUS_FAILED -> "failed"
                else -> "failed"
            }
            val total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
            val received = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
            val reason = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
            val localUri = if (rawStatus == DownloadManager.STATUS_SUCCESSFUL)
                manager.getUriForDownloadedFile(downloadId)?.toString() else null
            call.resolve(JSObject().put("status", status).put("totalBytes", total)
                .put("receivedBytes", received).put("reason", reason).put("localUri", localUri))
        }
    }

    @PluginMethod fun setZoom(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        val zoom = call.getInt("zoomLevel", 100) ?: 100
        bridge.executeOnMainThread { webViewManager.setZoom(id, zoom); call.resolve() }
    }
    @PluginMethod fun extractPageContent(call: PluginCall) {
        val id = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread {
            webViewManager.extractPageContent(id) { raw ->
                try {
                    val decoded = JSONTokener(raw ?: "null").nextValue()
                    val obj = if (decoded is String) JSONObject(decoded) else decoded as JSONObject
                    val text = obj.optString("textContent")
                    val headings = JSArray()
                    val paragraphs = JSArray()
                    val links = JSArray()
                    val forms = JSArray()
                    val result = JSObject().apply {
                        put("url", obj.optString("url")); put("title", obj.optString("title"))
                        put("description", obj.optString("description")); put("contentType", "text/html")
                        put("frameAllowed", true); put("headings", headings); put("paragraphs", paragraphs)
                        put("links", links); put("forms", forms); put("textContent", text)
                        put("wordCount", text.trim().split(Regex("\\s+")).count { it.isNotBlank() })
                        put("readingTimeMinutes", maxOf(1, text.trim().split(Regex("\\s+")).size / 200))
                    }
                    call.resolve(result)
                } catch (e: Exception) { call.reject("Unable to extract page content: ${e.message}") }
            }
        }
    }
    @PluginMethod fun clearBrowsingData(call: PluginCall) {
        val cookies = call.getBoolean("cookies", true) ?: true
        val cache = call.getBoolean("cache", true) ?: true
        bridge.executeOnMainThread {
            if (cookies) { CookieManager.getInstance().removeAllCookies(null); CookieManager.getInstance().flush() }
            if (cache) webViewManager.clearAllCaches()
            call.resolve()
        }
    }
    @PluginMethod fun openDownloadedFile(call: PluginCall) {
        val uri = call.getString("uri") ?: return call.reject("Missing file uri")
        val mime = call.getString("mimeType", "*/*") ?: "*/*"
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(Uri.parse(uri), mime)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            })
            call.resolve()
        } catch (e: Exception) { call.reject("Unable to open downloaded file: ${e.message}") }
    }
}
