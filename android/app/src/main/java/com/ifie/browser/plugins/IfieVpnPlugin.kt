package com.ifie.browser.plugins

import android.app.Activity
import android.content.Intent
import android.net.VpnService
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

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val obj = JSObject().apply {
            put("connected", IfieVpnService.isRunning)
            put("protocol", pendingProtocol)
            put("dnsResolverName", "Android TUN (${IfieVpnService.activeDns})")
            put("exitIp", if (IfieVpnService.isRunning) "Android TUN Active" else null)
        }
        call.resolve(obj)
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
        getStatus(call)
    }

    @ActivityCallback
    private fun onVpnPermissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode == Activity.RESULT_OK) {
            launchVpnService(pendingProtocol)
            getStatus(call)
        } else {
            call.reject("Android VPN permission denied by user")
        }
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        val intent = Intent(context, IfieVpnService::class.java).apply {
            action = IfieVpnService.ACTION_DISCONNECT
        }
        context.startService(intent)
        getStatus(call)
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
        }
        context.startForegroundService(intent)
    }
}
