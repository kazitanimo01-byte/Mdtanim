import type { SpoofTelemetry } from '../types/location';
import { createZipBlob, type ZipEntryInput } from './zipBuilder';

export function buildAndroidApkProjectZip(appUrl: string, telemetry: SpoofTelemetry): Blob {
  const safeUrl = appUrl || 'https://example.com';
  const lat = telemetry.position.lat.toFixed(6);
  const lng = telemetry.position.lng.toFixed(6);

  const entries: ZipEntryInput[] = [
    {
      path: 'kazi-android-apk/README.md',
      content: `# kazi — Android Root GPS APK Project

This project compiles into a real Android **kazi.apk** that wraps the **kazi** Google Maps interface and bridges coordinates directly into Android's \`LocationManager\` using Root (\`su\`) / \`/system/priv-app\` — **without enabling Developer Options**.

## Option A: Build APK Automatically Without a PC (GitHub Actions)
1. Create a new GitHub repository and upload all files inside \`kazi-android-apk/\`.
2. Open the **Actions** tab -> click **Build kazi APK** -> **Run workflow**.
3. Download the compiled \`kazi-debug-apk\` artifact directly to your Android phone and install it!

## Option B: Build in Android Studio
1. Open \`kazi-android-apk/\` in Android Studio.
2. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.

## Root Installation (No Developer Options Needed)
- Grant Root (\`su\`) when prompted, OR flash/mount \`kazi.apk\` into \`/system/priv-app/kazi/kazi.apk\` along with \`magisk-module/privapp-permissions-com.kazi.gps.xml\`.
`,
    },
    {
      path: 'kazi-android-apk/settings.gradle.kts',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "kazi"
include(":app")
`,
    },
    {
      path: 'kazi-android-apk/build.gradle.kts',
      content: `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`,
    },
    {
      path: 'kazi-android-apk/gradle.properties',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
`,
    },
    {
      path: 'kazi-android-apk/app/build.gradle.kts',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.kazi.gps"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.kazi.gps"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
`,
    },
    {
      path: 'kazi-android-apk/app/src/main/AndroidManifest.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
    <uses-permission
        android:name="android.permission.INSTALL_LOCATION_PROVIDER"
        tools:ignore="ProtectedPermissions" />
    <uses-permission
        android:name="android.permission.ACCESS_MOCK_LOCATION"
        tools:ignore="MockLocation,ProtectedPermissions" />

    <application
        android:allowBackup="true"
        android:label="kazi"
        android:supportsRtl="true"
        android:theme="@style/Theme.AppCompat.Light.NoActionBar"
        android:usesCleartextTraffic="true">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".RootMockLocationService"
            android:enabled="true"
            android:exported="true"
            android:foregroundServiceType="location" />
    </application>
</manifest>
`,
    },
    {
      path: 'kazi-android-apk/app/src/main/java/com/kazi/gps/MainActivity.kt',
      content: `package com.kazi.gps

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Request root & configure AppOps silently without Developer Options
        RootHelper.grantPrivilegedPermissions(packageName)

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            setGeolocationEnabled(true)
        }
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(KaziNativeBridge(), "KaziNative")

        webView.loadUrl("${safeUrl}")
    }

    inner class KaziNativeBridge {
        @JavascriptInterface
        fun updateSpoofLocation(
            lat: Double,
            lng: Double,
            accuracy: Float,
            altitude: Double,
            speedMs: Float,
            bearing: Float,
            jitter: Boolean,
            active: Boolean
        ) {
            val intent = Intent(this@MainActivity, RootMockLocationService::class.java).apply {
                putExtra("lat", lat)
                putExtra("lng", lng)
                putExtra("accuracy", accuracy)
                putExtra("altitude", altitude)
                putExtra("speed", speedMs)
                putExtra("bearing", bearing)
                putExtra("jitter", jitter)
                putExtra("active", active)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        }
    }
}
`,
    },
    {
      path: 'kazi-android-apk/app/src/main/java/com/kazi/gps/RootHelper.kt',
      content: `package com.kazi.gps

object RootHelper {
    fun grantPrivilegedPermissions(packageName: String) {
        Thread {
            try {
                val cmds = listOf(
                    "cmd appops set $packageName android:mock_location allow",
                    "pm grant $packageName android.permission.ACCESS_FINE_LOCATION",
                    "pm grant $packageName android.permission.ACCESS_COARSE_LOCATION",
                    "settings put global development_settings_enabled 0"
                ).joinToString(" && ")
                Runtime.getRuntime().exec(arrayOf("su", "-c", cmds)).waitFor()
            } catch (_: Exception) {
            }
        }.start()
    }
}
`,
    },
    {
      path: 'kazi-android-apk/app/src/main/java/com/kazi/gps/RootMockLocationService.kt',
      content: `package com.kazi.gps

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

    @Volatile private var targetLat = ${lat}
    @Volatile private var targetLng = ${lng}
    @Volatile private var targetAccuracy = ${telemetry.accuracyMeters.toFixed(1)}f
    @Volatile private var targetAltitude = ${telemetry.altitudeMeters.toFixed(1)}
    @Volatile private var targetSpeed = ${(telemetry.speedKmh / 3.6).toFixed(2)}f
    @Volatile private var targetBearing = ${telemetry.bearing.toFixed(1)}f
    @Volatile private var jitterEnabled = ${telemetry.jitterEnabled}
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
`,
    },
    {
      path: 'kazi-android-apk/magisk-module/module.prop',
      content: `id=kazi_privapp_gps
name=kazi System GPS Provider
version=v1.0.0
versionCode=1
author=kazi
description=Mounts kazi APK into /system/priv-app with INSTALL_LOCATION_PROVIDER so Developer Options is never required.
`,
    },
    {
      path: 'kazi-android-apk/magisk-module/system/etc/permissions/privapp-permissions-com.kazi.gps.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<permissions>
    <privapp-permissions package="com.kazi.gps">
        <permission name="android.permission.INSTALL_LOCATION_PROVIDER" />
        <permission name="android.permission.ACCESS_MOCK_LOCATION" />
    </privapp-permissions>
</permissions>
`,
    },
    {
      path: 'kazi-android-apk/.github/workflows/build-apk.yml',
      content: `name: Build kazi APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'
      - name: Build Debug APK
        run: gradle assembleDebug
      - name: Upload kazi.apk
        uses: actions/upload-artifact@v4
        with:
          name: kazi-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`,
    },
  ];

  return createZipBlob(entries);
}
