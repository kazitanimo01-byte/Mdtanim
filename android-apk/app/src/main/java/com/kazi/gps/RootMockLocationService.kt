package com.kazi.gps

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import java.util.Timer
import java.util.TimerTask
import kotlin.random.Random

class RootMockLocationService : Service() {
    private lateinit var locationManager: LocationManager
    private var timer: Timer? = null

    @Volatile private var targetLat = 23.8103
    @Volatile private var targetLng = 90.4125
    @Volatile private var targetAccuracy = 3.5f
    @Volatile private var targetAltitude = 14.0
    @Volatile private var targetSpeed = 10.55f
    @Volatile private var targetBearing = 0.0f
    @Volatile private var jitterEnabled = true
    @Volatile private var spoofActive = true

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(LOCATION_SERVICE) as LocationManager
        createForegroundNotification()
        registerProvider()
        startFixTimer()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        intent?.let {
            targetLat = it.getDoubleExtra("lat", targetLat)
            targetLng = it.getDoubleExtra("lng", targetLng)
            targetAccuracy = it.getFloatExtra("accuracy", targetAccuracy)
            targetAltitude = it.getDoubleExtra("altitude", targetAltitude)
            targetSpeed = it.getFloatExtra("speed", targetSpeed)
            targetBearing = it.getFloatExtra("bearing", targetBearing)
            jitterEnabled = it.getBooleanExtra("jitter", jitterEnabled)
            spoofActive = it.getBooleanExtra("active", spoofActive)
        }
        return START_STICKY
    }

    private fun createForegroundNotification() {
        val channelId = "kazi_gps_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(channelId, "kazi GPS", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
        val notif = NotificationCompat.Builder(this, channelId)
            .setContentTitle("kazi")
            .setContentText("Root GPS Active")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .build()
        startForeground(101, notif)
    }

    private fun registerProvider() {
        try {
            locationManager.addTestProvider(
                LocationManager.GPS_PROVIDER,
                false, false, false, false, true, true, true, 1, 2
            )
            locationManager.setTestProviderEnabled(LocationManager.GPS_PROVIDER, true)
        } catch (_: Exception) {
        }
    }

    private fun startFixTimer() {
        timer?.cancel()
        timer = Timer(true)
        timer?.scheduleAtFixedRate(object : TimerTask() {
            override fun run() {
                if (!spoofActive) return
                try {
                    val jLat = if (jitterEnabled) (Random.nextDouble() - 0.5) * 0.000018 else 0.0
                    val jLng = if (jitterEnabled) (Random.nextDouble() - 0.5) * 0.000018 else 0.0
                    val loc = Location(LocationManager.GPS_PROVIDER).apply {
                        latitude = targetLat + jLat
                        longitude = targetLng + jLng
                        altitude = targetAltitude
                        accuracy = targetAccuracy
                        speed = targetSpeed
                        bearing = targetBearing
                        time = System.currentTimeMillis()
                        elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            bearingAccuracyDegrees = 2.0f
                            speedAccuracyMetersPerSecond = 0.5f
                        }
                    }
                    locationManager.setTestProviderLocation(LocationManager.GPS_PROVIDER, loc)
                } catch (_: Exception) {
                }
            }
        }, 0L, 1000L)
    }

    override fun onDestroy() {
        timer?.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
