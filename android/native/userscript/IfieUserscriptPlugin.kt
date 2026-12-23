package com.ifie.browser.userscript

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * IfieUserscriptPlugin
 * Capacitor bridge exposing IFIE native SQLite userscript storage, metadata parser,
 * CORS-bypassing HttpURLConnection GM_xmlhttpRequest, and internal console logs to React UI.
 */
@CapacitorPlugin(name = "IfieUserscript")
class IfieUserscriptPlugin : Plugin() {

    private lateinit var storage: UserscriptStorage
    private val executor = Executors.newCachedThreadPool()

    override fun load() {
        storage = UserscriptStorage(context)
    }

    @PluginMethod
    fun setSettings(call: PluginCall) {
        val prefs = context.getSharedPreferences("ifie_userscripts", 0)
        prefs.edit()
            .putBoolean("globalEnabled", call.getBoolean("globalEnabled", true) ?: true)
            .putBoolean("enableInjection", call.getBoolean("enableInjection", true) ?: true)
            .putBoolean("enforceHttpsOnly", call.getBoolean("enforceHttpsOnly", true) ?: true)
            .putBoolean("routeConsoleToGmLog", call.getBoolean("routeConsoleToGmLog", true) ?: true)
            .apply()
        call.resolve()
    }

    @PluginMethod
    fun listScripts(call: PluginCall) {
        val arr = JSArray()
        storage.getAllScripts().forEach { s ->
            arr.put(entityToJson(s))
        }
        call.resolve(JSObject().put("scripts", arr))
    }

    @PluginMethod
    fun saveScript(call: PluginCall) {
        val sourceCode = call.getString("sourceCode") ?: return call.reject("Missing sourceCode")
        val id = call.getString("id")
        val enabled = call.getBoolean("enabled", false) ?: false
        val origin = call.getString("sourceOrigin", "manual") ?: "manual"
        val saved = storage.upsertScript(sourceCode, id, enabled, origin)
        call.resolve(entityToJson(saved))
    }

    @PluginMethod
    fun setEnabled(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("Missing script id")
        val enabled = call.getBoolean("enabled", false) ?: false
        storage.setScriptEnabled(id, enabled)
        call.resolve()
    }

    @PluginMethod
    fun deleteScript(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("Missing script id")
        storage.deleteScript(id)
        call.resolve()
    }

    @PluginMethod
    fun getLogs(call: PluginCall) {
        val limit = call.getInt("limit", 100) ?: 100
        val arr = JSArray()
        storage.getLogs(limit).forEach { log ->
            arr.put(JSObject().apply {
                put("id", log.id)
                put("scriptId", log.scriptId)
                put("level", log.level)
                put("message", log.message)
                put("url", log.url)
                put("timestamp", log.timestamp)
            })
        }
        call.resolve(JSObject().put("logs", arr))
    }

    @PluginMethod
    fun clearLogs(call: PluginCall) {
        storage.clearLogs()
        call.resolve()
    }

    @PluginMethod
    fun xmlHttpRequest(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("Missing url")
        val method = call.getString("method", "GET") ?: "GET"
        val headersObj = call.getObject("headers")
        val data = call.getString("data")
        val timeout = call.getInt("timeout", 10000) ?: 10000
        val responseType = call.getString("responseType", "text") ?: "text"
        val httpsOnly = call.getBoolean("httpsOnly", true) ?: true

        executor.execute {
            val res = UserscriptHttpClient.executeRequest(
                method = method,
                urlString = url,
                headersJson = headersObj?.let { JSONObject(it.toString()) },
                body = data,
                timeoutMs = timeout,
                responseType = responseType,
                httpsOnly = httpsOnly
            )
            val out = JSObject().apply {
                put("ok", res.ok)
                put("status", res.status)
                put("statusText", res.statusText)
                put("finalUrl", res.finalUrl)
                put("contentType", res.contentType)
                put("responseHeaders", res.responseHeaders)
                put("responseText", res.responseText)
                res.base64?.let { put("base64", it) }
                res.error?.let { put("error", it) }
                put("timedOut", res.timedOut)
            }
            call.resolve(out)
        }
    }

    private fun entityToJson(s: UserscriptEntity): JSObject {
        return JSObject().apply {
            put("id", s.id)
            put("name", s.name)
            put("namespace", s.namespace)
            put("version", s.version)
            put("enabled", s.enabled)
            put("sourceCode", s.sourceCode)
            put("createdAt", s.createdAt)
            put("updatedAt", s.updatedAt)
            s.lastRunAt?.let { put("lastRunAt", it) }
            put("runCount", s.runCount)
            put("sourceOrigin", s.sourceOrigin)
        }
    }
}
