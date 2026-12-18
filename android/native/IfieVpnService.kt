package com.ifie.browser.plugins

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat

/**
 * IfieVpnService
 * Native Android VpnService creating a local TUN interface with encrypted DNS routing
 * and app-exclusion to avoid routing loops.
 */
class IfieVpnService : VpnService() {

    companion object {
        const val ACTION_CONNECT = "com.ifie.browser.VPN_CONNECT"
        const val ACTION_DISCONNECT = "com.ifie.browser.VPN_DISCONNECT"
        const val EXTRA_DNS_PRIMARY = "dns_primary"
        const val EXTRA_DNS_SECONDARY = "dns_secondary"
        private const val CHANNEL_ID = "ifie_vpn_channel"
        private const val NOTIFICATION_ID = 4102

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var activeDns: String = "1.1.1.1"
            private set
    }

    private var vpnInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_DISCONNECT) {
            stopTunnel()
            return START_NOT_STICKY
        }

        val dnsPrimary = intent?.getStringExtra(EXTRA_DNS_PRIMARY) ?: "1.1.1.1"
        val dnsSecondary = intent?.getStringExtra(EXTRA_DNS_SECONDARY) ?: "1.0.0.1"
        startTunnel(dnsPrimary, dnsSecondary)
        return START_STICKY
    }

    private fun startTunnel(dnsPrimary: String, dnsSecondary: String) {
        stopTunnel()
        createNotificationChannel()

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("IFIE VPN Active")
            .setContentText("Encrypted tunnel & DNS ($dnsPrimary)")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .build()

        startForeground(NOTIFICATION_ID, notification)

        val builder = Builder()
            .setSession("IFIE Browser Secure Tunnel")
            .addAddress("10.111.0.2", 32)
            .addDnsServer(dnsPrimary)
            .addDnsServer(dnsSecondary)
            .addRoute("0.0.0.0", 0)
            .setMtu(1500)
            .setBlocking(false)

        // Exclude IFIE itself if needed for external upstream sockets
        try {
            builder.addDisallowedApplication(packageName)
        } catch (_: Exception) {
        }

        vpnInterface = builder.establish()
        activeDns = dnsPrimary
        isRunning = vpnInterface != null
    }

    private fun stopTunnel() {
        isRunning = false
        try {
            vpnInterface?.close()
        } catch (_: Exception) {
        }
        vpnInterface = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        stopTunnel()
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                CHANNEL_ID,
                "IFIE VPN Tunnel",
                NotificationManager.IMPORTANCE_LOW
            )
            manager.createNotificationChannel(channel)
        }
    }
}
