package com.ifie.browser.userscript

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Handles userscript injection lifecycle, sandbox wrapping, @run-at scheduling,
 * SPA navigation observer, and the native IfieGmBridge exposed to WebView JS.
 */
class UserscriptInjector(
    private val context: Context,
    private val storage: UserscriptStorage,
    private val onOpenTab: (url: String, active: Boolean) -> Unit,
    var httpsOnly: Boolean = true,
    var routeConsoleToGmLog: Boolean = true,
    var injectionEnabled: Boolean = true
) {
    private val executor = Executors.newCachedThreadPool()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val injectedPerUrl = mutableMapOf<String, MutableSet<String>>()
    private val documentStartScriptIds = mutableMapOf<String, Set<String>>()

    fun attachBridge(webView: WebView, tabId: String) {
        webView.addJavascriptInterface(IfieGmJsBridge(tabId, webView), "IfieGmBridge")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            documentStartScriptIds[tabId] = storage.getAllScripts()
                .filter { it.enabled && it.metadata.runAt == UserscriptRunAt.DOCUMENT_START &&
                    it.metadata.requires.isEmpty() && it.metadata.resources.isEmpty() }
                .map { it.id }.toSet()
            WebViewCompat.addDocumentStartJavaScript(
                webView,
                """
                (function() {
                  try {
                    var bridge = window.IfieGmBridge;
                    if (!bridge || !bridge.getDocumentStartScripts) return;
                    var scripts = JSON.parse(bridge.getDocumentStartScripts(location.href, window.self !== window.top) || '[]');
                    scripts.forEach(function(source) {
                      try { window.eval(source); }
                      catch (error) { if (bridge.log) bridge.log('native-document-start', 'error', String(error)); }
                    });
                  } catch (error) {}
                })();
                """.trimIndent(),
                setOf("*")
            )
        } else {
            documentStartScriptIds.remove(tabId)
        }
    }

    fun resetTabUrlTracking(tabId: String) {
        injectedPerUrl.remove(tabId)
    }

    fun destroyTab(tabId: String) {
        injectedPerUrl.remove(tabId)
        documentStartScriptIds.remove(tabId)
    }

    fun onPageStarted(webView: WebView, tabId: String, url: String) {
        if (!injectionEnabled) return
        resetTabUrlTracking(tabId)
        injectPhase(webView, tabId, url, UserscriptRunAt.DOCUMENT_START)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            documentStartScriptIds[tabId] = storage.getAllScripts()
                .filter { it.enabled && it.metadata.runAt == UserscriptRunAt.DOCUMENT_START &&
                    it.metadata.requires.isEmpty() && it.metadata.resources.isEmpty() }
                .map { it.id }.toSet()
        }
    }

    fun onPageFinished(webView: WebView, tabId: String, url: String) {
        if (!injectionEnabled) return
        injectSpaObserver(webView)
        injectPhase(webView, tabId, url, UserscriptRunAt.DOCUMENT_BODY)
        injectPhase(webView, tabId, url, UserscriptRunAt.DOCUMENT_END)
        injectPhase(webView, tabId, url, UserscriptRunAt.DOCUMENT_IDLE)
    }

    private fun injectSpaObserver(webView: WebView) {
        val observerJs = """
            (function() {
              if (window.__ifieSpaHooked) return;
              window.__ifieSpaHooked = true;
              var lastUrl = location.href;
              function notifyIfChanged() {
                if (location.href !== lastUrl) {
                  lastUrl = location.href;
                  if (window.IfieGmBridge && window.IfieGmBridge.onSpaUrlChange) {
                    window.IfieGmBridge.onSpaUrlChange(lastUrl);
                  }
                }
              }
              var _ps = history.pushState;
              history.pushState = function() {
                var r = _ps.apply(this, arguments);
                notifyIfChanged();
                return r;
              };
              var _rs = history.replaceState;
              history.replaceState = function() {
                var r = _rs.apply(this, arguments);
                notifyIfChanged();
                return r;
              };
              window.addEventListener('popstate', notifyIfChanged);
              if (typeof MutationObserver !== 'undefined' && document.documentElement) {
                new MutationObserver(notifyIfChanged).observe(document.documentElement, {
                  childList: true,
                  subtree: true
                });
              }
            })();
        """.trimIndent()
        webView.evaluateJavascript(observerJs, null)
    }

    private fun injectPhase(
        webView: WebView,
        tabId: String,
        url: String,
        phase: UserscriptRunAt
    ) {
        val scripts = storage.getAllScripts().filter {
            it.enabled &&
                it.metadata.runAt == phase &&
                !(phase == UserscriptRunAt.DOCUMENT_START && it.id in (documentStartScriptIds[tabId] ?: emptySet())) &&
                UrlMatcher.matchesScript(it, url, isFrame = false)
        }
        if (scripts.isEmpty()) return

        val seenSet = injectedPerUrl.getOrPut(tabId) { mutableSetOf() }

        scripts.forEach { script ->
            val dedupKey = "${script.id}@$url"
            if (!seenSet.add(dedupKey)) return@forEach

            executor.execute {
                val requireSources = mutableListOf<String>()
                for (reqUrl in script.metadata.requires) {
                    val cached = storage.getCachedResource(reqUrl)
                    if (cached != null) {
                        requireSources.add(cached)
                    } else {
                        val res = UserscriptHttpClient.executeRequest(
                            method = "GET",
                            urlString = reqUrl,
                            httpsOnly = httpsOnly
                        )
                        if (res.ok && res.status in 200..299) {
                            storage.putCachedResource(reqUrl, res.contentType, res.responseText)
                            requireSources.add(res.responseText)
                        } else {
                            storage.appendLog(
                                script.id,
                                "error",
                                "@require gagal fetch ($reqUrl): ${res.error ?: "HTTP ${res.status}"}",
                                url
                            )
                            return@execute
                        }
                    }
                }

                val resourceMap = JSONObject()
                for (entry in script.metadata.resources) {
                    val cached = storage.getCachedResource(entry.url)
                    if (cached != null) {
                        resourceMap.put(entry.name, cached)
                    } else {
                        val res = UserscriptHttpClient.executeRequest(
                            method = "GET",
                            urlString = entry.url,
                            responseType = "blob",
                            httpsOnly = httpsOnly
                        )
                        if (res.ok && res.base64 != null) {
                            val mime = res.contentType.substringBefore(';').trim()
                            val dataUrl = "data:$mime;base64,${res.base64}"
                            storage.putCachedResource(entry.url, mime, dataUrl)
                            resourceMap.put(entry.name, dataUrl)
                        }
                    }
                }

                val wrappedJs = buildWrappedScript(script, requireSources, resourceMap)
                val scheduledJs = when (phase) {
                    UserscriptRunAt.DOCUMENT_BODY ->
                        "(function(){ if(document.body){ $wrappedJs } else { document.addEventListener('DOMContentLoaded', function(){ $wrappedJs }, { once: true }); } })();"
                    UserscriptRunAt.DOCUMENT_IDLE ->
                        "(function(){ if(document.readyState === 'complete'){ $wrappedJs } else { window.addEventListener('load', function(){ $wrappedJs }, { once: true }); } })();"
                    else -> wrappedJs
                }

                mainHandler.post {
                    webView.evaluateJavascript(scheduledJs, null)
                    storage.recordRun(script.id)
                }
            }
        }
    }

    private fun buildWrappedScript(
        script: UserscriptEntity,
        requireSources: List<String>,
        resourceMap: JSONObject
    ): String {
        val grants = script.metadata.grants
        val isGrantNone = grants.size == 1 && grants[0] == "none"
        val frameGuard = if (script.metadata.noframes) "if (window.self !== window.top) return;" else ""
        val requiresBlock = requireSources.joinToString("\n;\n")
        val quotedId = JSONObject.quote(script.id)

        if (isGrantNone) {
            return """
                (function(){
                  'use strict';
                  $frameGuard
                  try {
                    $requiresBlock
                    ${script.sourceCode}
                  } catch (__e) {
                    if (window.IfieGmBridge) window.IfieGmBridge.log($quotedId, 'error', String(__e));
                  }
                })();
            """.trimIndent()
        }

        val gmInfoJson = JSONObject().apply {
            put("scriptHandler", "Ifie")
            put("version", "1.0.0")
            put("scriptMetaStr", script.metadata.rawHeader)
            put("script", JSONObject().apply {
                put("name", script.metadata.name)
                put("namespace", script.metadata.namespace)
                put("version", script.metadata.version)
                put("runAt", script.metadata.runAt.directive)
            })
        }.toString()

        val has = { g: String -> grants.contains(g) }

        return buildString {
            append("(function(){\n'use strict';\n")
            append(frameGuard).append("\n")
            append("var __id = ").append(quotedId).append(";\n")
            append("var __res = ").append(resourceMap.toString()).append(";\n")
            append("var __bridge = window.IfieGmBridge || null;\n")
            append("var __realWin = window;\n")
            append("var GM_info = ").append(gmInfoJson).append(";\n")
            append("var __log = function(){ var a = Array.prototype.slice.call(arguments).map(function(x){ try { return typeof x==='object'?JSON.stringify(x):String(x); } catch(e){ return String(x); } }); if(__bridge) __bridge.log(__id,'log',a.join(' ')); };\n")
            if (has("GM_log")) append("var GM_log = __log;\n")
            if (has("GM_addStyle")) append("var GM_addStyle = function(css){ var s=document.createElement('style'); s.setAttribute('data-ifie-script',__id); s.textContent=String(css||''); (document.head||document.documentElement).appendChild(s); return s; };\n")
            if (has("GM_getValue")) append("var GM_getValue = function(k,d){ if(!__bridge) return d; var r=__bridge.getValue(__id,String(k)); if(r==='__IFIE_UNDEF__'||r===null) return d; try{ return JSON.parse(r); }catch(e){ return r; } };\n")
            if (has("GM_setValue")) append("var GM_setValue = function(k,v){ if(__bridge) __bridge.setValue(__id,String(k),JSON.stringify(v)); };\n")
            if (has("GM_deleteValue")) append("var GM_deleteValue = function(k){ if(__bridge) __bridge.deleteValue(__id,String(k)); };\n")
            if (has("GM_listValues")) append("var GM_listValues = function(){ if(!__bridge) return []; try{ return JSON.parse(__bridge.listValues(__id)); }catch(e){ return []; } };\n")
            if (has("GM_getResourceURL")) append("var GM_getResourceURL = function(n){ return __res[n] || ''; };\n")
            if (has("GM_openInTab")) append("var GM_openInTab = function(u,o){ if(__bridge) __bridge.openInTab(String(u),JSON.stringify(o||{})); };\n")
            if (has("GM_notification")) append("var GM_notification = function(d){ var p=typeof d==='string'?{text:d}:(d||{}); if(__bridge) __bridge.notify(__id,JSON.stringify(p)); };\n")
            if (has("GM_xmlhttpRequest")) append("var GM_xmlhttpRequest = function(d){ if(!__bridge) return; var rid='x_'+Date.now()+'_'+Math.random().toString(36).slice(2); window.__ifieXhr=window.__ifieXhr||{}; window.__ifieXhr[rid]=d; __bridge.xmlHttpRequest(rid,__id,JSON.stringify({method:d.method||'GET',url:d.url,headers:d.headers||{},data:d.data||null,timeout:d.timeout||10000,responseType:d.responseType||'text'})); };\n")
            append(if (has("unsafeWindow")) "var unsafeWindow = __realWin;\n" else "var unsafeWindow = undefined;\n")
            append("var __shadow = Object.create(null);\n")
            append("var window = new Proxy(__realWin, { get: function(t,p){ if(p in __shadow) return __shadow[p]; var v=Reflect.get(t,p); return typeof v==='function'?v.bind(t):v; }, set: function(t,p,v){ __shadow[p]=v; return true; } });\n")
            if (routeConsoleToGmLog) {
                append("var console = { log:__log, info:__log, warn:__log, error:__log, debug:__log };\n")
            }
            append("try {\n").append(requiresBlock).append("\n").append(script.sourceCode).append("\n")
            append("} catch(__e){ if(__bridge) __bridge.log(__id,'error',String(__e&&__e.stack||__e)); }\n")
            append("})();")
        }
    }

    inner class IfieGmJsBridge(
        private val tabId: String,
        private val webView: WebView
    ) {
        @JavascriptInterface
        fun getDocumentStartScripts(url: String, isFrame: Boolean): String {
            val scripts = JSONArray()
            storage.getAllScripts().filter {
                it.id in (documentStartScriptIds[tabId] ?: emptySet()) &&
                    it.metadata.runAt == UserscriptRunAt.DOCUMENT_START &&
                    UrlMatcher.matchesScript(it, url, isFrame = isFrame)
            }.forEach { script ->
                scripts.put(buildWrappedScript(script, emptyList(), JSONObject()))
                storage.recordRun(script.id)
            }
            return scripts.toString()
        }

        @JavascriptInterface
        fun log(scriptId: String, level: String, message: String) {
            storage.appendLog(scriptId, level, message, null)
        }

        @JavascriptInterface
        fun getValue(scriptId: String, key: String): String {
            return storage.gmGetValue(scriptId, key) ?: "__IFIE_UNDEF__"
        }

        @JavascriptInterface
        fun setValue(scriptId: String, key: String, jsonValue: String) {
            storage.gmSetValue(scriptId, key, jsonValue)
        }

        @JavascriptInterface
        fun deleteValue(scriptId: String, key: String) {
            storage.gmDeleteValue(scriptId, key)
        }

        @JavascriptInterface
        fun listValues(scriptId: String): String {
            return storage.gmListValuesJson(scriptId)
        }

        @JavascriptInterface
        fun openInTab(url: String, optionsJson: String) {
            if (!url.startsWith("http://", true) && !url.startsWith("https://", true)) return
            val active = try {
                JSONObject(optionsJson).optBoolean("active", true)
            } catch (_: Exception) {
                true
            }
            mainHandler.post { onOpenTab(url, active) }
        }

        @JavascriptInterface
        fun notify(scriptId: String, detailsJson: String) {
            val obj = try { JSONObject(detailsJson) } catch (_: Exception) { JSONObject() }
            val title = obj.optString("title", "IFIE Userscript")
            val text = obj.optString("text", "")
            showAndroidNotification(title, text)
            storage.appendLog(scriptId, "info", "GM_notification: $title — $text", null)
        }

        @JavascriptInterface
        fun xmlHttpRequest(requestId: String, scriptId: String, detailsJson: String) {
            executor.execute {
                val obj = try { JSONObject(detailsJson) } catch (_: Exception) { JSONObject() }
                val method = obj.optString("method", "GET")
                val url = obj.optString("url", "")
                val headers = obj.optJSONObject("headers")
                val data = if (obj.isNull("data")) null else obj.optString("data")
                val timeout = obj.optInt("timeout", 10000)
                val responseType = obj.optString("responseType", "text")

                val res = UserscriptHttpClient.executeRequest(
                    method = method,
                    urlString = url,
                    headersJson = headers,
                    body = data,
                    timeoutMs = timeout,
                    responseType = responseType,
                    httpsOnly = httpsOnly
                )

                val payload = JSONObject().apply {
                    put("ok", res.ok)
                    put("status", res.status)
                    put("statusText", res.statusText)
                    put("finalUrl", res.finalUrl)
                    put("contentType", res.contentType)
                    put("responseHeaders", res.responseHeaders)
                    put("responseText", res.responseText)
                    if (res.base64 != null) put("base64", res.base64)
                    if (res.error != null) put("error", res.error)
                    put("timedOut", res.timedOut)
                }.toString()

                val qReqId = JSONObject.quote(requestId)
                val dispatchJs = """
                    (function(){
                      var map = window.__ifieXhr || {};
                      var d = map[$qReqId];
                      if (!d) return;
                      delete map[$qReqId];
                      var p = $payload;
                      if (!p.ok) {
                        if (p.timedOut && d.ontimeout) d.ontimeout();
                        else if (d.onerror) d.onerror({ error: p.error || 'Request failed' });
                        return;
                      }
                      var respVal = p.responseText;
                      if (d.responseType === 'json') {
                        try { respVal = JSON.parse(p.responseText || 'null'); } catch(e) { respVal = null; }
                      } else if ((d.responseType === 'arraybuffer' || d.responseType === 'blob') && p.base64) {
                        var binary = atob(p.base64);
                        var bytes = new Uint8Array(binary.length);
                        for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                        respVal = d.responseType === 'blob'
                          ? new Blob([bytes], { type: p.contentType || 'application/octet-stream' })
                          : bytes.buffer;
                      }
                      if (d.onload) d.onload({
                        status: p.status,
                        statusText: p.statusText,
                        finalUrl: p.finalUrl,
                        responseHeaders: p.responseHeaders,
                        responseText: p.responseText,
                        response: respVal
                      });
                    })();
                """.trimIndent()

                mainHandler.post {
                    webView.evaluateJavascript(dispatchJs, null)
                }
            }
        }

        @JavascriptInterface
        fun onSpaUrlChange(newUrl: String) {
            mainHandler.post {
                injectPhase(webView, tabId, newUrl, UserscriptRunAt.DOCUMENT_END)
                injectPhase(webView, tabId, newUrl, UserscriptRunAt.DOCUMENT_IDLE)
            }
        }
    }

    private fun showAndroidNotification(title: String, text: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return
        val channelId = "ifie_userscripts"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "IFIE Userscripts",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            manager.createNotificationChannel(channel)
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            android.app.Notification.Builder(context, channelId)
        } else {
            @Suppress("DEPRECATION")
            android.app.Notification.Builder(context)
        }
        builder.setContentTitle(title)
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setAutoCancel(true)
        manager.notify((System.currentTimeMillis() and 0x7FFFFFFF).toInt(), builder.build())
    }
}
