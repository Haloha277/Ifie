package com.ifie.browser.plugins

import android.content.Intent
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebView
import android.view.ViewGroup
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * IfieWebViewPlugin
 * Native Capacitor bridge connecting the IFIE React UI with local Android WebView instances.
 * Matches src/engines/AndroidWebViewAdapter.ts contract.
 */
@CapacitorPlugin(name = "IfieWebView")
class IfieWebViewPlugin : Plugin() {

    private lateinit var webViewManager: IfieWebViewManager

    override fun load() {
        val contentRoot = bridge.activity.findViewById<ViewGroup>(android.R.id.content)
        webViewManager = IfieWebViewManager(context, bridge.activity, contentRoot)
    }

    @PluginMethod
    fun setViewport(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        val left = (call.getDouble("left") ?: 0.0).toFloat()
        val top = (call.getDouble("top") ?: 0.0).toFloat()
        val width = (call.getDouble("width") ?: 0.0).toFloat()
        val height = (call.getDouble("height") ?: 0.0).toFloat()
        val visible = call.getBoolean("visible", false) ?: false
        bridge.executeOnMainThread {
            webViewManager.setViewport(tabId, left, top, width, height, visible)
            call.resolve()
        }
    }

    @PluginMethod
    fun reload(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.reload(tabId); call.resolve() }
    }

    @PluginMethod
    fun stopLoading(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread { webViewManager.stopLoading(tabId); call.resolve() }
    }
    @PluginMethod
    fun createTab(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        val isPrivate = call.getBoolean("isPrivate", false) ?: false
        bridge.executeOnMainThread {
            webViewManager.createTab(tabId, isPrivate)
            call.resolve()
        }
    }

    @PluginMethod
    fun destroyTab(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread {
            webViewManager.destroyTab(tabId)
            call.resolve()
        }
    }

    @PluginMethod
    fun suspendTab(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread {
            webViewManager.suspendTab(tabId)
            call.resolve()
        }
    }

    @PluginMethod
    fun resumeTab(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        bridge.executeOnMainThread {
            webViewManager.resumeTab(tabId)
            call.resolve()
        }
    }

    @PluginMethod
    fun navigate(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        val url = call.getString("url") ?: return call.reject("Missing url")
        val desktopMode = call.getBoolean("desktopMode", false) ?: false
        val jsEnabled = call.getBoolean("javaScriptEnabled", true) ?: true

        val parsed = Uri.parse(url)
        if (parsed.scheme != "http" && parsed.scheme != "https") {
            call.reject("Only HTTP and HTTPS protocols are allowed")
            return
        }

        bridge.executeOnMainThread {
            webViewManager.navigate(tabId, url, desktopMode, jsEnabled) { finalUrl, title, isHttps ->
                val result = JSObject()
                result.put("tabId", tabId)
                result.put("finalUrl", finalUrl)
                result.put("title", title)
                result.put("isHttps", isHttps)
                notifyListeners("navigationChanged", result)
                call.resolve(result)
            }
        }
    }

    @PluginMethod
    fun setZoom(call: PluginCall) {
        val tabId = call.getString("tabId") ?: return call.reject("Missing tabId")
        val zoom = call.getInt("zoomLevel", 100) ?: 100
        bridge.executeOnMainThread {
            webViewManager.setZoom(tabId, zoom)
            call.resolve()
        }
    }

    @PluginMethod
    fun clearBrowsingData(call: PluginCall) {
        val cookies = call.getBoolean("cookies", true) ?: true
        val cache = call.getBoolean("cache", true) ?: true
        bridge.executeOnMainThread {
            if (cookies) {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
            }
            if (cache) {
                webViewManager.clearAllCaches()
            }
            call.resolve()
        }
    }

    @PluginMethod
    fun openDownloadedFile(call: PluginCall) {
        val uriString = call.getString("uri") ?: return call.reject("Missing file uri")
        val mimeType = call.getString("mimeType", "*/*") ?: "*/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(Uri.parse(uriString), mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve()
    }
}
