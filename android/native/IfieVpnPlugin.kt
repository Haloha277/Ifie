package com.ifie.browser.plugins

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "IfieVpn")
class IfieVpnPlugin : Plugin() {
    private var pendingProtocol: String = "auto"
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun load() {
        pendingProtocol = context.getSharedPreferences("ifie_vpn", 0).getString("protocol", "auto") ?: "auto"
    }

    @PluginMethod
    fun getStatus(call: PluginCall) { call.resolve(statusObject()) }

    @PluginMethod
    fun setProtocol(call: PluginCall) {
        pendingProtocol = call.getString("protocol", "auto") ?: "auto"
        context.getSharedPreferences("ifie_vpn", 0).edit().putString("protocol", pendingProtocol).apply()
        call.resolve(statusObject())
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        pendingProtocol = call.getString("protocol", "auto") ?: "auto"
        val prepareIntent = VpnService.prepare(context)
        if (prepareIntent != null) {
            startActivityForResult(call, prepareIntent, "onVpnPermissionResult")
            return
        }
        launchVpnService(pendingProtocol)
        resolveAfterServiceStart(call)
    }

    @ActivityCallback
    private fun onVpnPermissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode == Activity.RESULT_OK) {
            launchVpnService(pendingProtocol)
            resolveAfterServiceStart(call)
        } else {
            call.reject("Android VPN permission denied")
        }
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        val intent = Intent(context, IfieVpnService::class.java).apply { action = IfieVpnService.ACTION_DISCONNECT }
        context.startService(intent)
        mainHandler.postDelayed({ call.resolve(statusObject()) }, 250)
    }

    private fun resolveAfterServiceStart(call: PluginCall) {
        mainHandler.postDelayed({
            if (IfieVpnService.isRunning) call.resolve(statusObject())
            else call.reject(IfieVpnService.lastError ?: "DNS tunnel could not be started")
        }, 600)
    }

    private fun statusObject(): JSObject = JSObject().apply {
        put("connected", IfieVpnService.isRunning)
        put("protocol", if (IfieVpnService.isRunning) IfieVpnService.activeProtocol else pendingProtocol)
        put("dnsResolverName", "DNS-over-HTTPS (" + IfieVpnService.activeDns + ")")
        put("exitIp", null)
        put("exitLocation", "DNS-only protection")
        put("colo", "ANDROID")
        put("tlsVersion", "HTTPS")
        put("dohLatencyMs", null)
        put("connectedAt", null)
        put("trackersStripped", 0)
        put("bytesRouted", 0)
        put("privateTabsOnly", false)
        put("bypassForSearch", false)
        put("autoConnect", false)
        put("lastError", IfieVpnService.lastError)
        put("dnsOnly", true)
        put("dnsQueries", IfieVpnService.dnsQueries)
    }

    private fun launchVpnService(protocol: String) {
        val (primary, secondary) = when (protocol) {
            "google" -> "8.8.8.8" to "8.8.4.4"
            "quad9" -> "9.9.9.9" to "149.112.112.112"
            else -> "1.1.1.1" to "1.0.0.1"
        }
        val intent = Intent(context, IfieVpnService::class.java).apply {
            action = IfieVpnService.ACTION_CONNECT
            putExtra(IfieVpnService.EXTRA_DNS_PRIMARY, primary)
            putExtra(IfieVpnService.EXTRA_DNS_SECONDARY, secondary)
            putExtra(IfieVpnService.EXTRA_PROTOCOL, protocol)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
        else context.startService(intent)
    }
}
