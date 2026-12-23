package com.ifie.browser.plugins

import android.app.Activity
import android.app.DownloadManager
import android.os.Environment
import android.os.Build
import android.os.Message
import android.os.Handler
import android.os.Looper
import android.content.Context
import android.graphics.Bitmap
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.SslErrorHandler
import android.net.http.SslError
import android.webkit.URLUtil
import com.ifie.browser.userscript.UserscriptInjector

/**
 * Owns real WebView instances attached above the Capacitor bridge WebView.
 * Bounds are supplied in CSS pixels relative to the bridge WebView viewport.
 */
class IfieWebViewManager(
    private val context: Context,
    private val activity: Activity,
    private val userscriptInjector: UserscriptInjector? = null,
    private val onEvent: (String, String, String, String, Int) -> Unit = { _, _, _, _ -> }
) {
    private val tabs = mutableMapOf<String, WebView>()
    private val privateFlags = mutableMapOf<String, Boolean>()
    private val bounds = mutableMapOf<String, IntArray>()
    private var activeTabId: String? = null

    private val contentRoot: ViewGroup
        get() = activity.findViewById(android.R.id.content)

    fun createTab(tabId: String, isPrivate: Boolean) {
        if (tabs.containsKey(tabId)) return
        val webView = WebView(context).apply {
            visibility = View.GONE
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = !isPrivate
            settings.databaseEnabled = !isPrivate
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.safeBrowsingEnabled = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.setSupportZoom(true)
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            if (isPrivate) settings.cacheMode = WebSettings.LOAD_NO_CACHE
        }
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)
        if (!isPrivate) userscriptInjector?.attachBridge(webView, tabId)
        val density = context.resources.displayMetrics.density
        val initial = FrameLayout.LayoutParams(1, 1)
        contentRoot.addView(webView, initial)
        tabs[tabId] = webView
        privateFlags[tabId] = isPrivate
        if (activeTabId == null) activeTabId = tabId
        applyVisibility()
    }

    fun destroyTab(tabId: String) {
        val webView = tabs.remove(tabId) ?: return
        val wasPrivate = privateFlags.remove(tabId) ?: false
        bounds.remove(tabId)
        userscriptInjector?.destroyTab(tabId)
        if (webView.parent is ViewGroup) (webView.parent as ViewGroup).removeView(webView)
        webView.stopLoading()
        if (wasPrivate) {
            webView.clearHistory()
            webView.clearCache(true)
            webView.clearFormData()
        }
        webView.destroy()
        if (activeTabId == tabId) activeTabId = tabs.keys.firstOrNull()
        applyVisibility()
    }

    fun setBounds(tabId: String, left: Int, top: Int, width: Int, height: Int, visible: Boolean) {
        val webView = tabs[tabId] ?: return
        bounds[tabId] = intArrayOf(left, top, width.coerceAtLeast(0), height.coerceAtLeast(0), if (visible) 1 else 0)
        if (visible && activeTabId == tabId && width > 0 && height > 0) {
            val density = context.resources.displayMetrics.density
            val bridgeLocation = IntArray(2)
            val rootLocation = IntArray(2)
            activity.window.decorView.findViewById<View>(android.R.id.content)?.getLocationOnScreen(rootLocation)
            // Capacitor's WebView is the first WebView child in the content root.
            val bridge = findBridgeWebView(contentRoot, webView)
            bridge?.getLocationOnScreen(bridgeLocation)
            val x = ((bridgeLocation[0] - rootLocation[0]) / density + left).toInt()
            val y = ((bridgeLocation[1] - rootLocation[1]) / density + top).toInt()
            val params = FrameLayout.LayoutParams((width * density).toInt(), (height * density).toInt())
            params.leftMargin = (x * density).toInt()
            params.topMargin = (y * density).toInt()
            webView.layoutParams = params
        }
        webView.visibility = if (visible && activeTabId == tabId) View.VISIBLE else View.GONE
    }

    private fun findBridgeWebView(root: ViewGroup, native: WebView): WebView? {
        for (i in 0 until root.childCount) {
            val child = root.getChildAt(i)
            if (child is WebView && child !== native) return child
        }
        return null
    }

    fun setActiveTab(tabId: String) {
        if (!tabs.containsKey(tabId)) return
        activeTabId = tabId
        applyVisibility()
    }

    private fun applyVisibility() {
        tabs.forEach { (id, view) ->
            val b = bounds[id]
            val shouldShow = id == activeTabId && b != null && b[2] > 0 && b[3] > 0 && b[4] == 1
            view.visibility = if (shouldShow) View.VISIBLE else View.GONE
            if (shouldShow && b != null) setBounds(id, b[0], b[1], b[2], b[3], true)
        }
    }

    fun suspendTab(tabId: String) { tabs[tabId]?.onPause() }
    fun resumeTab(tabId: String) { tabs[tabId]?.onResume() }
    fun reload(tabId: String) { tabs[tabId]?.reload() }
    fun stopLoading(tabId: String) { tabs[tabId]?.stopLoading() }
    fun goBack(tabId: String): Boolean {
        val view = tabs[tabId] ?: return false
        if (!view.canGoBack()) return false
        view.goBack()
        return true
    }
    fun goForward(tabId: String): Boolean {
        val view = tabs[tabId] ?: return false
        if (!view.canGoForward()) return false
        view.goForward()
        return true
    }

    fun navigate(tabId: String, url: String, desktopMode: Boolean, javaScriptEnabled: Boolean,
        onComplete: (finalUrl: String, title: String, isHttps: Boolean) -> Unit) {
        if (!tabs.containsKey(tabId)) createTab(tabId, false)
        val webView = tabs[tabId] ?: return
        val isPrivate = privateFlags[tabId] ?: false
        webView.settings.javaScriptEnabled = javaScriptEnabled
        webView.settings.userAgentString = if (desktopMode) {
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        } else null
        var navigationResolved = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        webView.settings.setSupportMultipleWindows(true)
        webView.setDownloadListener { downloadUrl, userAgent, contentDisposition, mimeType, _ ->
            try {
                val filename = URLUtil.guessFileName(downloadUrl, contentDisposition, mimeType)
                enqueueDownload(tabId, downloadUrl, filename, mimeType, userAgent)
                onEvent("downloadStarted", tabId, downloadUrl, filename, 0)
            } catch (error: Exception) {
                onEvent("downloadFailed", tabId, downloadUrl, error.message ?: "Download failed", 0)
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                onEvent("loadingProgress", tabId, view?.url ?: url, view?.title ?: "", newProgress)
            }
            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                if (!isUserGesture || resultMsg == null) return false
                val popup = WebView(context)
                popup.settings.javaScriptEnabled = javaScriptEnabled
                popup.webViewClient = object : WebViewClient() {
                    override fun onPageStarted(popupView: WebView?, popupUrl: String?, favicon: Bitmap?) {
                        if (popupUrl != null && (popupUrl.startsWith("https://") || popupUrl.startsWith("http://"))) {
                            onEvent("popupRequested", tabId, popupUrl, "", 0)
                        }
                        popupView?.stopLoading()
                        popupView?.post { popupView.destroy() }
                    }
                }
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val scheme = request?.url?.scheme ?: return true
                return scheme != "http" && scheme != "https"
            }
            override fun onPageStarted(view: WebView?, startedUrl: String?, favicon: Bitmap?) {
                navigationResolved = false
                onEvent("loadingState", tabId, startedUrl ?: url, view?.title ?: "", 0)
                if (!isPrivate && view != null && startedUrl != null)
                    userscriptInjector?.onPageStarted(view, tabId, startedUrl)
            }
            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: android.webkit.WebResourceError?) {
                if (request?.isForMainFrame == true && !navigationResolved) {
                    navigationResolved = true
                    val failedUrl = request.url.toString()
                    val message = error?.description?.toString() ?: "Page load failed"
                    onEvent("loadingState", tabId, failedUrl, message, 100)
                    onComplete(failedUrl, message, failedUrl.startsWith("https://"))
                }
            }
            override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
                handler?.cancel()
                if (!navigationResolved) {
                    navigationResolved = true
                    val failedUrl = error?.url ?: view?.url ?: url
                    onEvent("loadingState", tabId, failedUrl, "SSL certificate error", 100)
                    onComplete(failedUrl, "SSL certificate error", false)
                }
            }
            override fun onPageFinished(view: WebView?, finishedUrl: String?) {
                val finalUrl = finishedUrl ?: view?.url ?: url
                if (navigationResolved) return
                navigationResolved = true
                if (!isPrivate && view != null) userscriptInjector?.onPageFinished(view, tabId, finalUrl)
                val title = view?.title ?: finalUrl
                onEvent("navigationChanged", tabId, finalUrl, title, 100)
                onComplete(finalUrl, title, finalUrl.startsWith("https://"))
            }
        }
        webView.loadUrl(url)
    }

    fun extractPageContent(tabId: String, callback: (String?) -> Unit) {
        val view = tabs[tabId]
        if (view == null) { callback(null); return }
        view.evaluateJavascript("(function(){return JSON.stringify({url:location.href,title:document.title,description:document.querySelector('meta[name=description]')?.content||'',textContent:document.body?.innerText||'',html:document.documentElement?.outerHTML||''})})()") { callback(it) }
    }

    fun executeAutomationStep(
        tabId: String,
        action: String,
        targetUrl: String?,
        selector: String?,
        value: String?,
        waitMs: Int,
        callback: (String) -> Unit
    ) {
        val view = tabs[tabId]
        if (view == null) { callback("""{"ok":false,"error":"Active WebView not found"}"""); return }
        if (action == "navigate") {
            val destination = targetUrl ?: value
            if (destination.isNullOrBlank() || (!destination.startsWith("https://") && !destination.startsWith("http://"))) {
                callback("""{"ok":false,"error":"Only HTTP and HTTPS navigation is allowed"}""")
                return
            }
            navigate(tabId, destination, false, true) { finalUrl, title, _ ->
                callback(org.json.JSONObject().put("ok", true).put("summary", "Navigated to $title").put("data", org.json.JSONObject().put("url", finalUrl)).toString())
            }
            return
        }
        if (action == "wait") {
            Handler(Looper.getMainLooper()).postDelayed({
                callback(org.json.JSONObject().put("ok", true).put("summary", "Waited ${waitMs.coerceIn(0, 30000)} ms").toString())
            }, waitMs.coerceIn(0, 30000).toLong())
            return
        }

        val selectorJs = org.json.JSONObject.quote(selector ?: "")
        val valueJs = org.json.JSONObject.quote(value ?: "")
        val script = when (action) {
            "read_page" -> """
                (function(){return JSON.stringify({ok:true,summary:'Read page content',data:{url:location.href,title:document.title,textContent:(document.body&&document.body.innerText||'').slice(0,100000)}})})()
            """.trimIndent()
            "find_elements" -> """
                (function(){try{var a=Array.from(document.querySelectorAll($selectorJs)).slice(0,100).map(function(e){return {tagName:e.tagName,text:(e.innerText||e.textContent||'').trim().slice(0,500),href:e.href||null,id:e.id||null,ariaLabel:e.getAttribute('aria-label')||null}});return JSON.stringify({ok:true,summary:'Found '+a.length+' elements',data:a})}catch(e){return JSON.stringify({ok:false,error:String(e)})}})()
            """.trimIndent()
            "capture_snapshot" -> """
                (function(){return JSON.stringify({ok:true,summary:'Captured page snapshot',data:{url:location.href,title:document.title,textContent:(document.body&&document.body.innerText||'').slice(0,100000),html:(document.documentElement&&document.documentElement.outerHTML||'').slice(0,150000)}})})()
            """.trimIndent()
            "click_element" -> """
                (function(){try{var e=document.querySelector($selectorJs);if(!e)return JSON.stringify({ok:false,error:'Element not found'});if(e.closest('form')&&e.closest('form').querySelector('input[type=password],input[autocomplete*=one-time-code],[name*=captcha]'))return JSON.stringify({ok:false,blockedByPolicy:true,error:'Interaction with authentication or CAPTCHA forms is blocked'});if(e.matches('input[type=password],input[autocomplete*=one-time-code],[name*=captcha]'))return JSON.stringify({ok:false,blockedByPolicy:true,error:'Protected input interaction is blocked'});var href=e.closest('a')&&e.closest('a').href;e.click();return JSON.stringify({ok:true,summary:'Clicked element',data:href?{navigateTo:href}:{}})}catch(e){return JSON.stringify({ok:false,error:String(e)})}})()
            """.trimIndent()
            "type_text" -> """
                (function(){try{var e=document.querySelector($selectorJs);if(!e)return JSON.stringify({ok:false,error:'Element not found'});var t=(e.type||'').toLowerCase(),n=(e.name||e.id||'').toLowerCase(),a=(e.getAttribute('autocomplete')||'').toLowerCase();if(t==='password'||a.includes('one-time-code')||/password|passwd|otp|2fa|captcha|token/.test(n))return JSON.stringify({ok:false,blockedByPolicy:true,error:'Password, OTP, 2FA and CAPTCHA fields are blocked'});e.focus();if('value' in e)e.value=$valueJs;else e.textContent=$valueJs;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return JSON.stringify({ok:true,summary:'Text entered'})}catch(e){return JSON.stringify({ok:false,error:String(e)})}})()
            """.trimIndent()
            "fill_form" -> """
                (function(){try{var fields=JSON.parse($valueJs||'{}'),filled=0;for(var s in fields){var e=document.querySelector(s);if(!e)continue;var t=(e.type||'').toLowerCase(),n=(e.name||e.id||'').toLowerCase(),a=(e.getAttribute('autocomplete')||'').toLowerCase();if(t==='password'||a.includes('one-time-code')||/password|passwd|otp|2fa|captcha|token/.test(n))return JSON.stringify({ok:false,blockedByPolicy:true,error:'Protected authentication fields are blocked'});if('value' in e)e.value=String(fields[s]);else e.textContent=String(fields[s]);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));filled++;}return JSON.stringify({ok:true,summary:'Filled '+filled+' fields'})}catch(e){return JSON.stringify({ok:false,error:String(e)})}})()
            """.trimIndent()
            "scroll" -> """
                (function(){var amount=Number($valueJs)||600;window.scrollBy({top:amount,behavior:'smooth'});return JSON.stringify({ok:true,summary:'Scrolled viewport'})})()
            """.trimIndent()
            else -> null
        }
        if (script == null) { callback("""{"ok":false,"error":"Unsupported automation action"}"""); return }
        view.evaluateJavascript(script) { raw -> callback(raw ?: "null") }
    }

    fun downloadFile(tabId: String, url: String, filename: String): Long {
        val view = tabs[tabId]
        val mime = URLUtil.guessFileName(url, null, null).substringAfterLast('.', "")
            .takeIf { it.isNotBlank() }?.let { android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(it) }
        return enqueueDownload(tabId, url, filename, mime, view?.settings?.userAgentString)
    }

    private fun enqueueDownload(tabId: String, url: String, filename: String, mimeType: String?, userAgent: String?): Long {
        val request = DownloadManager.Request(android.net.Uri.parse(url)).apply {
            setTitle(filename)
            setDescription("Downloading with IFIE Browser")
            mimeType?.let { setMimeType(it) }
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            addRequestHeader("User-Agent", userAgent ?: "Mozilla/5.0 (Linux; Android) AppleWebKit/537.36")
            CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
        }
        return (context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
    }

    fun setZoom(tabId: String, zoomPercent: Int) {
        tabs[tabId]?.settings?.textZoom = zoomPercent.coerceIn(50, 200)
    }
    fun clearAllCaches() { tabs.values.forEach { it.clearCache(true) } }
}
