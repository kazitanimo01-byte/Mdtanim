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
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import java.util.Locale
import java.util.Timer
import java.util.TimerTask
import java.util.concurrent.Executors
import kotlin.random.Random

class RootMockLocationService : Service() {
    private lateinit var locationManager: LocationManager
    private var timer: Timer? = null
    private val rootExecutor = Executors.newSingleThreadExecutor()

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
    }

    private val targetProviders = listOf(
        LocationManager.GPS_PROVIDER,
        LocationManager.NETWORK_PROVIDER,
        "fused"
    )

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

        if (!createForegroundNotification("Initializing Root GPS...")) {
            stopSelf()
            return
        }

        rootExecutor.execute {
            RootHelper.grantPrivilegedPermissionsSync(packageName)
            registerProviders()
            publishFixToGlobal(force = true)
        }
        startFixTimer(1000L)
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
                            RootHelper.grantPrivilegedPermissionsSync(packageName)
                            registerProviders()
                        }
                        injectNow()
                    }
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
                    RootHelper.grantPrivilegedPermissionsSync(packageName)
                    registerProviders()
                }
                injectNow()
            } else if (providersReady) {
                unregisterProviders()
            }
            publishFixToGlobal(force = false)
        }

        val statusText = when {
            !spoofActive -> "Paused"
            spoofLocked -> String.format(Locale.US, "Locked: %.5f, %.5f", targetLat, targetLng)
            else -> String.format(Locale.US, "Active: %.5f, %.5f", targetLat, targetLng)
        }
        updateNotification(statusText)
        return START_NOT_STICKY
    }

    private fun publishFixToGlobal(force: Boolean) {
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

    private fun registerProviders() {
        var anyOk = false
        for (provider in targetProviders) {
            try {
                try {
                    locationManager.removeTestProvider(provider)
                } catch (_: Exception) {}
                locationManager.addTestProvider(
                    provider,
                    false, false, false, false, true, true, true, 1, 2
                )
                locationManager.setTestProviderEnabled(provider, true)
                anyOk = true
            } catch (_: Exception) {
            }
        }
        providersReady = anyOk
    }

    private fun unregisterProviders() {
        if (!providersReady) return
        for (provider in targetProviders) {
            try {
                locationManager.removeTestProvider(provider)
            } catch (_: Exception) {}
        }
        providersReady = false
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
                bearingAccuracyDegrees = 2.0f
                speedAccuracyMetersPerSecond = 0.5f
            }
        }
    }

    private fun injectNow() {
        if (!spoofActive || tempPausedForRealFix || !providersReady) return
        for (provider in targetProviders) {
            try {
                locationManager.setTestProviderLocation(provider, buildMockLocation(provider))
            } catch (_: Exception) {
            }
        }
    }

    private fun startFixTimer(periodMs: Long) {
        timer?.cancel()
        timer = Timer(true)
        timer?.scheduleAtFixedRate(object : TimerTask() {
            override fun run() {
                if (!spoofActive || tempPausedForRealFix) return
                if (!providersReady) return
                injectNow()
            }
        }, 250L, periodMs)
    }

    override fun onDestroy() {
        RootHelper.setTempPaused(applicationContext, false)
        timer?.cancel()
        unregisterProviders()
        rootExecutor.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
