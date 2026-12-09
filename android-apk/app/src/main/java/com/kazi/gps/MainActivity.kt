package com.kazi.gps

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        requestRuntimePermissions()

        // Request root immediately in background so Magisk dialog appears on first launch
        Thread {
            RootHelper.grantPrivilegedPermissionsSync(packageName)
        }.start()

        webView = WebView(this)
        setContentView(webView)

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            setGeolocationEnabled(true)
        }
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, true, false)
            }
        }
        webView.addJavascriptInterface(KaziNativeBridge(), "KaziNative")

        webView.loadUrl("https://ais-pre-o74clai5bcgkzgjdh62wgx-420825963713.europe-west2.run.app")
    }

    private fun requestRuntimePermissions() {
        val perms = mutableListOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = perms.filter {
            ActivityCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), 100)
        }
    }

    inner class KaziNativeBridge {
        @JavascriptInterface
        fun getRootStatusJson(): String {
            return if (RootHelper.hasRoot) "granted" else "denied"
        }

        @JavascriptInterface
        fun getBridgeDiagnosticsJson(): String {
            return JSONObject().apply {
                put("root", RootHelper.hasRoot)
                put("xposed", RootHelper.isXposedActive())
            }.toString()
        }

        @JavascriptInterface
        fun getInstalledAppsJson(): String {
            return try {
                val pm = packageManager
                val apps = pm.getInstalledApplications(PackageManager.GET_META_DATA)
                val items = apps.filter { it.packageName != packageName }
                    .map { info ->
                        val isSystem = (info.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                        val label = pm.getApplicationLabel(info).toString()
                        Triple(label, info.packageName, isSystem)
                    }
                    .filter { (_, pkg, isSystem) ->
                        !isSystem || pkg.contains("maps") || pkg.contains("location")
                    }
                    .sortedWith(compareBy<Triple<String, String, Boolean>> { it.third }.thenBy { it.first.lowercase() })

                val arr = JSONArray()
                for ((name, pkg, isSystem) in items) {
                    arr.put(JSONObject().apply {
                        put("name", name)
                        put("pkg", pkg)
                        put("system", isSystem)
                    })
                }
                arr.toString()
            } catch (_: Exception) {
                "[]"
            }
        }

        @JavascriptInterface
        fun getRealLocationJson(): String {
            return try {
                val lm = getSystemService(LOCATION_SERVICE) as android.location.LocationManager
                val hasFine = ActivityCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_FINE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                val hasCoarse = ActivityCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                if (!hasFine && !hasCoarse) return ""

                val providers = listOf(
                    android.location.LocationManager.NETWORK_PROVIDER,
                    android.location.LocationManager.PASSIVE_PROVIDER,
                    android.location.LocationManager.GPS_PROVIDER
                )
                for (p in providers) {
                    val loc = lm.getLastKnownLocation(p)
                    if (loc != null && !loc.isFromMockProvider) {
                        return "${loc.latitude},${loc.longitude}"
                    }
                }
                ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun updateSpoofLocation(
            lat: Double,
            lng: Double,
            accuracy: Float,
            altitude: Double,
            speedMs: Float,
            bearing: Float,
            jitter: Boolean,
            active: Boolean,
            locked: Boolean,
            targetAppsCsv: String? = ""
        ) {
            val targets = targetAppsCsv ?: ""
            // Write immediately to XSharedPreferences for instant LSPosed hook pickup (no su lag)
            RootHelper.saveXposedPrefs(
                context = applicationContext,
                lat = lat,
                lng = lng,
                accuracy = accuracy,
                altitude = altitude,
                speed = speedMs,
                bearing = bearing,
                jitter = jitter,
                active = active,
                locked = locked,
                targetAppsCsv = targets
            )

            val intent = Intent(this@MainActivity, RootMockLocationService::class.java).apply {
                putExtra("lat", lat)
                putExtra("lng", lng)
                putExtra("accuracy", accuracy)
                putExtra("altitude", altitude)
                putExtra("speed", speedMs)
                putExtra("bearing", bearing)
                putExtra("jitter", jitter)
                putExtra("active", active)
                putExtra("locked", locked)
                putExtra("targetApps", targets)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        }
    }
}
