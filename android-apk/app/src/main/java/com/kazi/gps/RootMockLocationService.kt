package com.kazi.gps

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationManager
import android.location.provider.ProviderProperties
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import java.io.BufferedWriter
import java.io.OutputStreamWriter
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.util.Locale
import java.util.Timer
import java.util.TimerTask
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import kotlin.random.Random

class RootMockLocationService : Service() {
    private lateinit var locationManager: LocationManager
    private var timer: Timer? = null
    private val rootExecutor = Executors.newSingleThreadExecutor()
    private val activeProviders = CopyOnWriteArrayList<String>()

    @Volatile private var targetLat = 23.8103
    @Volatile private var targetLng = 90.4125
    @Volatile private var targetAccuracy = 3.5f
    @Volatile private var targetAltitude = 14.0
    @Volatile private var targetSpeed = 10.55f
    @Volatile private var targetBearing = 0.0f
    @Volatile private var jitterEnabled = true
    @Volatile private var spoofActive = true
    @Volatile private var spoofLocked = false
    @Volatile private var tempPausedForRealFix = false
    @Volatile private var targetAppsCsv = ""
    @Volatile private var providersReady = false

    @Volatile private var lastGlobalPushMs = 0L
    @Volatile private var lastGlobalActive: Boolean? = null
    @Volatile private var lastGlobalTargets: String? = null

    companion object {
        const val ACTION_TEMP_PAUSE = "com.kazi.gps.ACTION_TEMP_PAUSE"
        const val ACTION_TEMP_RESUME = "com.kazi.gps.ACTION_TEMP_RESUME"
        const val ACTION_REFRESH_PROVIDERS = "com.kazi.gps.ACTION_REFRESH_PROVIDERS"
        const val ACTION_FIX_UPDATE = "com.kazi.gps.FIX_UPDATE"
        const val LOCAL_BRIDGE_PORT = 47832

        @Volatile
        var providersActive: Boolean = false
            private set
    }

    @Volatile
    private var localBridgeSocket: ServerSocket? = null
    @Volatile
    private var bridgeRunning: Boolean = false

    private val targetProviders = buildList {
        add(LocationManager.GPS_PROVIDER)
        add(LocationManager.NETWORK_PROVIDER)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            add(LocationManager.FUSED_PROVIDER)
        } else {
            add("fused")
        }
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ActivityCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ActivityCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(LOCATION_SERVICE) as LocationManager
        RootHelper.setTempPaused(applicationContext, false)

        if (!hasLocationPermission()) {
            stopSelf()
            return
        }

        if (!createForegroundNotification("Starting Facebook Lite GPS...")) {
            stopSelf()
            return
        }

        startLocalBridgeServer()
        rootExecutor.execute {
            RootHelper.grantPrivilegedPermissionsSync(packageName)
            registerProviders()
            publishFixToGlobal(force = true)
            refreshNotificationText()
        }
        startFixTimer(1000L)
    }

    private fun startLocalBridgeServer() {
        if (bridgeRunning) return
        bridgeRunning = true
        Thread({
            try {
                val server = ServerSocket().apply {
                    reuseAddress = true
                    bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), LOCAL_BRIDGE_PORT), 16)
                }
                localBridgeSocket = server
                while (bridgeRunning && !server.isClosed) {
                    try {
                        val client = server.accept()
                        client.soTimeout = 500
                        val activeNow = spoofActive && !tempPausedForRealFix
                        val safeTargets = targetAppsCsv.replace("\n", "").replace("|", "").trim()
                        val line = String.format(
                            Locale.US,
                            "%.6f,%.6f,%.1f,%.1f,%.2f,%.1f,%s,%s,%s|%s\n",
                            targetLat,
                            targetLng,
                            targetAccuracy,
                            targetAltitude,
                            targetSpeed,
                            targetBearing,
                            jitterEnabled.toString(),
                            activeNow.toString(),
                            spoofLocked.toString(),
                            safeTargets
                        )
                        BufferedWriter(OutputStreamWriter(client.getOutputStream(), Charsets.UTF_8)).use { w ->
                            w.write(line)
                            w.flush()
                        }
                        client.close()
                    } catch (_: Exception) {
                    }
                }
            } catch (_: Exception) {
            }
        }, "kazi-local-bridge").apply {
            isDaemon = true
            start()
        }
    }

    private fun sendFixBroadcast() {
        try {
            val activeNow = spoofActive && !tempPausedForRealFix
            val intent = Intent(ACTION_FIX_UPDATE).apply {
                putExtra("lat", targetLat)
                putExtra("lng", targetLng)
                putExtra("accuracy", targetAccuracy)
                putExtra("altitude", targetAltitude)
                putExtra("speed", targetSpeed)
                putExtra("bearing", targetBearing)
                putExtra("jitter", jitterEnabled)
                putExtra("active", activeNow)
                putExtra("locked", spoofLocked)
                putExtra("target_apps", targetAppsCsv)
            }
            sendBroadcast(intent)
        } catch (_: Exception) {
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!hasLocationPermission()) {
            stopSelf()
            return START_NOT_STICKY
        }

        when (intent?.action) {
            ACTION_TEMP_PAUSE -> {
                tempPausedForRealFix = true
                RootHelper.setTempPaused(applicationContext, true)
                rootExecutor.execute { unregisterProviders() }
                return START_NOT_STICKY
            }
            ACTION_TEMP_RESUME -> {
                tempPausedForRealFix = false
                RootHelper.setTempPaused(applicationContext, false)
                rootExecutor.execute {
                    if (spoofActive) {
                        if (!providersReady) {
                            registerProviders()
                        }
                        injectNow()
                    }
                    refreshNotificationText()
                }
                return START_NOT_STICKY
            }
            ACTION_REFRESH_PROVIDERS -> {
                rootExecutor.execute {
                    if (spoofActive && !tempPausedForRealFix) {
                        if (!providersReady) {
                            registerProviders()
                        }
                        injectNow()
                    }
                    refreshNotificationText()
                }
                return START_NOT_STICKY
            }
        }

        val prevLocked = spoofLocked
        intent?.let {
            targetLat = it.getDoubleExtra("lat", targetLat)
            targetLng = it.getDoubleExtra("lng", targetLng)
            targetAccuracy = it.getFloatExtra("accuracy", targetAccuracy)
            targetAltitude = it.getDoubleExtra("altitude", targetAltitude)
            targetSpeed = it.getFloatExtra("speed", targetSpeed)
            targetBearing = it.getFloatExtra("bearing", targetBearing)
            jitterEnabled = it.getBooleanExtra("jitter", jitterEnabled)
            spoofActive = it.getBooleanExtra("active", spoofActive)
            spoofLocked = it.getBooleanExtra("locked", spoofLocked)
            targetAppsCsv = it.getStringExtra("targetApps") ?: targetAppsCsv
        }

        if (prevLocked != spoofLocked) {
            startFixTimer(if (spoofLocked) 500L else 1000L)
        }

        rootExecutor.execute {
            RootHelper.saveXposedPrefs(
                applicationContext,
                targetLat,
                targetLng,
                targetAccuracy,
                targetAltitude,
                targetSpeed,
                targetBearing,
                jitterEnabled,
                spoofActive,
                spoofLocked,
                targetAppsCsv
            )
            if (spoofActive && !tempPausedForRealFix) {
                if (!providersReady) {
                    if (RootHelper.hasRoot) {
                        RootHelper.grantPrivilegedPermissionsSync(packageName)
                    }
                    registerProviders()
                }
                injectNow()
            } else if (providersReady) {
                unregisterProviders()
            }
            publishFixToGlobal(force = false)
            sendFixBroadcast()
            refreshNotificationText()
        }

        refreshNotificationText()
        return START_NOT_STICKY
    }

    private fun refreshNotificationText() {
        val statusText = when {
            !spoofActive -> "Paused"
            !providersReady && !RootHelper.hasRoot && !RootHelper.isXposedActive() ->
                "Select Facebook Lite in Developer Options → Mock Location"
            spoofLocked -> String.format(Locale.US, "Locked: %.5f, %.5f", targetLat, targetLng)
            else -> String.format(Locale.US, "Active: %.5f, %.5f", targetLat, targetLng)
        }
        updateNotification(statusText)
    }

    private fun publishFixToGlobal(force: Boolean) {
        if (!RootHelper.hasRoot) return
        val now = SystemClock.elapsedRealtime()
        val stateChanged = (lastGlobalActive != spoofActive) || (lastGlobalTargets != targetAppsCsv)
        if (!force && !stateChanged && now - lastGlobalPushMs < 750L) {
            return
        }
        lastGlobalPushMs = now
        lastGlobalActive = spoofActive
        lastGlobalTargets = targetAppsCsv

        val payload = String.format(
            Locale.US,
            "%.6f,%.6f,%.1f,%.1f,%.2f,%.1f,%s,%s,%s",
            targetLat,
            targetLng,
            targetAccuracy,
            targetAltitude,
            targetSpeed,
            targetBearing,
            jitterEnabled.toString(),
            spoofActive.toString(),
            spoofLocked.toString()
        )
        RootHelper.publishGlobalFix(payload, targetAppsCsv)
    }

    private fun createForegroundNotification(text: String): Boolean {
        return try {
            val channelId = "kazi_gps_channel"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val ch = NotificationChannel(channelId, "Facebook Lite", NotificationManager.IMPORTANCE_LOW)
                getSystemService(NotificationManager::class.java)?.createNotificationChannel(ch)
            }
            val notif = NotificationCompat.Builder(this, channelId)
                .setContentTitle("Facebook Lite")
                .setContentText(text)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setOngoing(true)
                .build()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(101, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
            } else {
                startForeground(101, notif)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun updateNotification(text: String) {
        try {
            val notif = NotificationCompat.Builder(this, "kazi_gps_channel")
                .setContentTitle("Facebook Lite")
                .setContentText(text)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setOngoing(true)
                .build()
            getSystemService(NotificationManager::class.java)?.notify(101, notif)
        } catch (_: Exception) {
        }
    }

    @Suppress("DEPRECATION")
    private fun registerProviders() {
        val registered = mutableListOf<String>()
        for (provider in targetProviders) {
            try {
                try {
                    locationManager.removeTestProvider(provider)
                } catch (_: Exception) {}

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val props = ProviderProperties.Builder()
                        .setHasAltitudeSupport(true)
                        .setHasSpeedSupport(true)
                        .setHasBearingSupport(true)
                        .setPowerUsage(ProviderProperties.POWER_USAGE_LOW)
                        .setAccuracy(ProviderProperties.ACCURACY_FINE)
                        .build()
                    locationManager.addTestProvider(provider, props)
                } else {
                    locationManager.addTestProvider(
                        provider,
                        false, false, false, false, true, true, true, 1, 2
                    )
                }
                locationManager.setTestProviderEnabled(provider, true)
                registered.add(provider)
            } catch (_: Exception) {
            }
        }
        activeProviders.clear()
        activeProviders.addAll(registered)
        providersReady = registered.isNotEmpty()
        providersActive = providersReady
    }

    private fun unregisterProviders() {
        val snapshot = activeProviders.toList()
        for (provider in snapshot.ifEmpty { targetProviders }) {
            try {
                locationManager.removeTestProvider(provider)
            } catch (_: Exception) {}
        }
        activeProviders.clear()
        providersReady = false
        providersActive = false
    }

    private fun buildMockLocation(provider: String): Location {
        val useJitter = jitterEnabled && !spoofLocked
        val jLat = if (useJitter) (Random.nextDouble() - 0.5) * 0.000018 else 0.0
        val jLng = if (useJitter) (Random.nextDouble() - 0.5) * 0.000018 else 0.0
        return Location(provider).apply {
            latitude = targetLat + jLat
            longitude = targetLng + jLng
            altitude = targetAltitude
            accuracy = targetAccuracy
            speed = if (spoofLocked) 0.0f else targetSpeed
            bearing = targetBearing
            time = System.currentTimeMillis()
            elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                verticalAccuracyMeters = 2.0f
                bearingAccuracyDegrees = 2.0f
                speedAccuracyMetersPerSecond = 0.5f
            }
        }
    }

    private fun injectNow() {
        if (!spoofActive || tempPausedForRealFix || !providersReady) return
        for (provider in activeProviders) {
            try {
                locationManager.setTestProviderLocation(provider, buildMockLocation(provider))
            } catch (_: Exception) {
            }
        }
    }

    private var broadcastTick = 0

    private fun startFixTimer(periodMs: Long) {
        timer?.cancel()
        timer = Timer(true)
        timer?.scheduleAtFixedRate(object : TimerTask() {
            override fun run() {
                broadcastTick++
                if (broadcastTick % 2 == 0) {
                    sendFixBroadcast()
                }
                if (!spoofActive || tempPausedForRealFix) return
                if (!providersReady) return
                injectNow()
            }
        }, 250L, periodMs)
    }

    override fun onDestroy() {
        bridgeRunning = false
        try {
            localBridgeSocket?.close()
        } catch (_: Exception) {}
        localBridgeSocket = null
        RootHelper.setTempPaused(applicationContext, false)
        timer?.cancel()
        unregisterProviders()
        rootExecutor.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
