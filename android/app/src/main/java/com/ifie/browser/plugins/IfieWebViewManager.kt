package com.ifie.browser.plugins

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import com.ifie.browser.userscript.UserscriptInjector

class IfieWebViewManager(
    private val context: Context,
    private val activity: Activity,
    private val userscriptInjector: UserscriptInjector? = null
) {
    private val tabs = mutableMapOf<String, WebView>()
    private val privateFlags = mutableMapOf<String, Boolean>()

    fun createTab(tabId: String, isPrivate: Boolean) {
        if (tabs.containsKey(tabId)) return
        val webView = WebView(context).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = !isPrivate
            settings.databaseEnabled = !isPrivate
            settings.safeBrowsingEnabled = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.setSupportZoom(true)
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            if (isPrivate) {
                settings.cacheMode = WebSettings.LOAD_NO_CACHE
            }
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)
        if (!isPrivate) {
            userscriptInjector?.attachBridge(webView, tabId)
        }
        tabs[tabId] = webView
        privateFlags[tabId] = isPrivate
    }

    fun destroyTab(tabId: String) {
        val webView = tabs.remove(tabId) ?: return
        val isPrivate = privateFlags.remove(tabId) ?: false
        userscriptInjector?.resetTabUrlTracking(tabId)
        if (isPrivate) {
            webView.clearHistory()
            webView.clearCache(true)
            webView.clearFormData()
        }
        webView.stopLoading()
        webView.destroy()
    }

    fun suspendTab(tabId: String) {
        tabs[tabId]?.onPause()
    }

    fun resumeTab(tabId: String) {
        tabs[tabId]?.onResume()
    }

    fun navigate(
        tabId: String,
        url: String,
        desktopMode: Boolean,
        javaScriptEnabled: Boolean,
        onComplete: (finalUrl: String, title: String, isHttps: Boolean) -> Unit
    ) {
        if (!tabs.containsKey(tabId)) {
            createTab(tabId, false)
        }
        val webView = tabs[tabId] ?: return
        val isPrivate = privateFlags[tabId] ?: false
        webView.settings.javaScriptEnabled = javaScriptEnabled
        // Keep native WebView User-Agent unless user explicitly enables Desktop mode.
        // Do not spoof navigator.platform, canvas, WebGL, timezone, or EventTarget globally.
        webView.settings.userAgentString = if (desktopMode) {
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        } else {
            null
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val scheme = request?.url?.scheme ?: return true
                return scheme != "http" && scheme != "https"
            }

            override fun onPageStarted(view: WebView?, startedUrl: String?, favicon: Bitmap?) {
                if (!isPrivate && view != null && startedUrl != null) {
                    userscriptInjector?.onPageStarted(view, tabId, startedUrl)
                }
            }

            override fun onPageFinished(view: WebView?, finishedUrl: String?) {
                val resolved = finishedUrl ?: url
                if (!isPrivate && view != null) {
                    userscriptInjector?.onPageFinished(view, tabId, resolved)
                }
                onComplete(resolved, view?.title ?: resolved, resolved.startsWith("https://"))
            }
        }
        webView.loadUrl(url)
    }

    fun setZoom(tabId: String, zoomPercent: Int) {
        tabs[tabId]?.settings?.textZoom = zoomPercent.coerceIn(50, 200)
    }

    fun clearAllCaches() {
        tabs.values.forEach { it.clearCache(true) }
    }
}
