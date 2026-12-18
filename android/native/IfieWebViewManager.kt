package com.ifie.browser.plugins

import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

class IfieWebViewManager(
    private val context: Context,
    private val activity: Activity,
    private val container: ViewGroup
) {
    private val tabs = mutableMapOf<String, WebView>()
    private val privateFlags = mutableMapOf<String, Boolean>()

    fun createTab(tabId: String, isPrivate: Boolean) {
        if (tabs.containsKey(tabId)) return
        val webView = WebView(context).apply {
            setBackgroundColor(Color.WHITE)
            visibility = View.GONE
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
            settings.mediaPlaybackRequiresUserGesture = true
            if (isPrivate) settings.cacheMode = WebSettings.LOAD_NO_CACHE
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)
        container.addView(webView, FrameLayout.LayoutParams(1, 1))
        tabs[tabId] = webView
        privateFlags[tabId] = isPrivate
    }

    fun setViewport(tabId: String, left: Float, top: Float, width: Float, height: Float, visible: Boolean) {
        val webView = tabs[tabId] ?: return
        if (!visible || width <= 0f || height <= 0f) {
            webView.visibility = View.GONE
            return
        }
        val density = context.resources.displayMetrics.density
        val params = FrameLayout.LayoutParams(
            (width * density).toInt().coerceAtLeast(1),
            (height * density).toInt().coerceAtLeast(1)
        )
        params.leftMargin = (left * density).toInt()
        params.topMargin = (top * density).toInt()
        webView.layoutParams = params
        webView.visibility = View.VISIBLE
        webView.bringToFront()
    }

    fun destroyTab(tabId: String) {
        val webView = tabs.remove(tabId) ?: return
        val isPrivate = privateFlags.remove(tabId) ?: false
        if (isPrivate) {
            webView.clearHistory()
            webView.clearCache(true)
            webView.clearFormData()
        }
        webView.stopLoading()
        container.removeView(webView)
        webView.destroy()
    }

    fun suspendTab(tabId: String) { tabs[tabId]?.onPause() }
    fun resumeTab(tabId: String) { tabs[tabId]?.onResume() }

    fun navigate(
        tabId: String,
        url: String,
        desktopMode: Boolean,
        javaScriptEnabled: Boolean,
        onComplete: (finalUrl: String, title: String, isHttps: Boolean) -> Unit
    ) {
        if (!tabs.containsKey(tabId)) createTab(tabId, false)
        val webView = tabs[tabId] ?: return
        webView.settings.javaScriptEnabled = javaScriptEnabled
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

            override fun onPageFinished(view: WebView?, finishedUrl: String?) {
                val resolved = finishedUrl ?: url
                onComplete(resolved, view?.title ?: resolved, resolved.startsWith("https://"))
            }
        }
        webView.loadUrl(url)
    }

    fun reload(tabId: String) { tabs[tabId]?.reload() }
    fun stopLoading(tabId: String) { tabs[tabId]?.stopLoading() }
    fun setZoom(tabId: String, zoomPercent: Int) {
        tabs[tabId]?.settings?.textZoom = zoomPercent.coerceIn(50, 200)
    }
    fun clearAllCaches() { tabs.values.forEach { it.clearCache(true) } }
}
