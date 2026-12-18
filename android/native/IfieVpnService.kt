package com.ifie.browser.plugins

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * DNS-only Android VPN. Only packets addressed to the selected DNS resolver IPs
 * enter the TUN interface. DNS messages are forwarded through DNS-over-HTTPS;
 * ordinary application traffic remains on Android's normal network route.
 */
class IfieVpnService : VpnService() {

    companion object {
        const val ACTION_CONNECT = "com.ifie.browser.VPN_CONNECT"
        const val ACTION_DISCONNECT = "com.ifie.browser.VPN_DISCONNECT"
        const val EXTRA_DNS_PRIMARY = "dns_primary"
        const val EXTRA_DNS_SECONDARY = "dns_secondary"
        const val EXTRA_PROTOCOL = "dns_protocol"
        private const val CHANNEL_ID = "ifie_vpn_channel"
        private const val NOTIFICATION_ID = 4102

        @Volatile var isRunning: Boolean = false
            private set
        @Volatile var activeDns: String = "1.1.1.1"
            private set
        @Volatile var activeProtocol: String = "auto"
            private set
        @Volatile var lastError: String? = null
            private set
        @Volatile var dnsQueries: Long = 0
            private set
    }

    private var vpnInterface: ParcelFileDescriptor? = null
    @Volatile private var packetThread: Thread? = null
    @Volatile private var stopping = false

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_DISCONNECT) {
            stopTunnel()
            return START_NOT_STICKY
        }

        val dnsPrimary = intent?.getStringExtra(EXTRA_DNS_PRIMARY) ?: "1.1.1.1"
        val dnsSecondary = intent?.getStringExtra(EXTRA_DNS_SECONDARY) ?: "1.0.0.1"
        val protocol = intent?.getStringExtra(EXTRA_PROTOCOL) ?: "auto"
        startTunnel(dnsPrimary, dnsSecondary, protocol)
        return START_STICKY
    }

    private fun startTunnel(dnsPrimary: String, dnsSecondary: String, protocol: String) {
        stopTunnel()
        stopping = false
        lastError = null
        createNotificationChannel()

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("IFIE Encrypted DNS")
            .setContentText("DNS-over-HTTPS · $dnsPrimary")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .build()
        startForeground(NOTIFICATION_ID, notification)

        try {
            val established = Builder()
                .setSession("IFIE Encrypted DNS")
                .addAddress("10.111.0.2", 32)
                .addDnsServer(dnsPrimary)
                .addDnsServer(dnsSecondary)
                .addRoute(dnsPrimary, 32)
                .addRoute(dnsSecondary, 32)
                .setMtu(1500)
                .setBlocking(true)
                .addDisallowedApplication(packageName)
                .establish() ?: throw IllegalStateException("Android could not establish the DNS tunnel")

            vpnInterface = established
            ParcelFileDescriptor.setBlocking(established.fileDescriptor, true)
            activeDns = dnsPrimary
            activeProtocol = protocol
            isRunning = true
            startPacketLoop(established, protocol)
        } catch (error: Exception) {
            lastError = error.message ?: "Unable to establish DNS tunnel"
            isRunning = false
            vpnInterface?.close()
            vpnInterface = null
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    private fun startPacketLoop(descriptor: ParcelFileDescriptor, protocol: String) {
        val input = FileInputStream(descriptor.fileDescriptor)
        val output = FileOutputStream(descriptor.fileDescriptor)
        packetThread = Thread({
            val packet = ByteArray(32767)
            while (!stopping && isRunning) {
                try {
                    val length = input.read(packet)
                    if (length <= 0) continue
                    val response = processDnsPacket(packet, length, protocol) ?: continue
                    synchronized(output) {
                        output.write(response)
                        output.flush()
                    }
                } catch (error: Exception) {
                    if (!stopping) lastError = error.message ?: "DNS packet processing failed"
                }
            }
            try { input.close() } catch (_: Exception) { }
            try { output.close() } catch (_: Exception) { }
        }, "IFIE-DNS-TUN").apply {
            isDaemon = true
            start()
        }
    }

    private fun processDnsPacket(packet: ByteArray, length: Int, protocol: String): ByteArray? {
        if (length < 28 || (packet[0].toInt() ushr 4 and 0x0f) != 4) return null
        val ipHeaderLength = (packet[0].toInt() and 0x0f) * 4
        if (ipHeaderLength < 20 || length < ipHeaderLength + 8 || packet[9].toInt() and 0xff != 17) return null

        val udpOffset = ipHeaderLength
        val sourcePort = unsignedShort(packet, udpOffset)
        val destinationPort = unsignedShort(packet, udpOffset + 2)
        val udpLength = unsignedShort(packet, udpOffset + 4)
        if (destinationPort != 53 || udpLength < 8 || udpOffset + udpLength > length) return null

        val dnsQuery = packet.copyOfRange(udpOffset + 8, udpOffset + udpLength)
        if (dnsQuery.size < 12) return null

        val dnsResponse = resolveDnsOverHttps(dnsQuery, protocol) ?: return null
        dnsQueries += 1
        return buildUdpResponse(packet, ipHeaderLength, sourcePort, dnsResponse)
    }

    private fun resolveDnsOverHttps(query: ByteArray, protocol: String): ByteArray? {
        val endpoint = when (protocol) {
            "google" -> "https://dns.google/dns-query"
            "quad9" -> "https://dns.quad9.net/dns-query"
            else -> "https://cloudflare-dns.com/dns-query"
        }
        val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 7000
            readTimeout = 7000
            doOutput = true
            useCaches = false
            setRequestProperty("Accept", "application/dns-message")
            setRequestProperty("Content-Type", "application/dns-message")
        }
        return try {
            connection.outputStream.use { it.write(query) }
            if (connection.responseCode !in 200..299) return null
            connection.inputStream.use { stream ->
                val response = stream.readBytes()
                response.takeIf { it.size >= 12 && it.size <= 4096 }
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun buildUdpResponse(
        request: ByteArray,
        ipHeaderLength: Int,
        sourcePort: Int,
        dnsPayload: ByteArray
    ): ByteArray {
        val ipLength = 20
        val udpLength = 8 + dnsPayload.size
        val result = ByteArray(ipLength + udpLength)
        result[0] = 0x45
        result[1] = 0
        putShort(result, 2, result.size)
        result[4] = request[4]
        result[5] = request[5]
        result[6] = 0x40
        result[7] = 0
        result[8] = 64
        result[9] = 17
        for (i in 0 until 4) {
            result[12 + i] = request[ipHeaderLength - 8 + i]
            result[16 + i] = request[ipHeaderLength - 12 + i]
        }
        putShort(result, 10, checksum(result, 0, ipLength))

        putShort(result, 20, 53)
        putShort(result, 22, sourcePort)
        putShort(result, 24, udpLength)
        putShort(result, 26, 0)
        System.arraycopy(dnsPayload, 0, result, 28, dnsPayload.size)
        return result
    }

    private fun unsignedShort(data: ByteArray, offset: Int): Int =
        ((data[offset].toInt() and 0xff) shl 8) or (data[offset + 1].toInt() and 0xff)

    private fun putShort(data: ByteArray, offset: Int, value: Int) {
        data[offset] = (value ushr 8).toByte()
        data[offset + 1] = value.toByte()
    }

    private fun checksum(data: ByteArray, offset: Int, length: Int): Int {
        var sum = 0L
        var index = offset
        val end = offset + length
        while (index + 1 < end) {
            sum += unsignedShort(data, index).toLong()
            index += 2
        }
        if (index < end) sum += ((data[index].toInt() and 0xff) shl 8).toLong()
        while ((sum ushr 16) != 0L) sum = (sum and 0xffff) + (sum ushr 16)
        return sum.inv().toInt() and 0xffff
    }

    private fun stopTunnel() {
        stopping = true
        isRunning = false
        packetThread?.interrupt()
        packetThread = null
        try { vpnInterface?.close() } catch (_: Exception) { }
        vpnInterface = null
        stopForeground(STOP_FOREGROUND_REMOVE)
    }

    override fun onDestroy() {
        stopTunnel()
        super.onDestroy()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "IFIE Encrypted DNS", NotificationManager.IMPORTANCE_LOW)
            )
        }
    }
}
