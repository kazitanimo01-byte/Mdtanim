package com.kazi.gps

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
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
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile private var isActivityForeground = false
    @Volatile private var pendingServiceExtras: Bundle? = null
    @Volatile private var cachedRealLat: Double? = null
    @Volatile private var cachedRealLng: Double? = null

    companion object {
        private const val TARGET_URL =
            "https://ais-pre-o74clai5bcgkzgjdh62wgx-420825963713.europe-west2.run.app"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        RootHelper.setTempPaused(applicationContext, false)
        requestRuntimePermissions()
        seedRealLocationSnapshot()

        // Request root immediately in background so Magisk dialog appears on first launch
        Thread {
            val ok = RootHelper.grantPrivilegedPermissionsSync(packageName)
            if (ok) {
                val pending = pendingServiceExtras
                if (pending != null && hasLocationPermission()) {
                    mainHandler.post { startSpoofServiceSafely(pending) }
                }
            }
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
        webView.webViewClient = object : WebViewClient() {
            override fun onRenderProcessGone(
                view: WebView?,
                detail: RenderProcessGoneDetail?
            ): Boolean {
                // Recover cleanly if Chromium WebView renderer ever crashes
                mainHandler.post {
                    try {
                        if (!isFinishing && !isDestroyed) {
                            webView.loadUrl(TARGET_URL)
                        }
                    } catch (_: Exception) {
                    }
                }
                return true
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, true, false)
            }
        }
        webView.addJavascriptInterface(KaziNativeBridge(), "KaziNative")

        webView.loadUrl(TARGET_URL)
    }

    override fun onResume() {
        super.onResume()
        isActivityForeground = true
        val pending = pendingServiceExtras
        if (pending != null && hasLocationPermission()) {
            startSpoofServiceSafely(pending)
        } else if (hasLocationPermission()) {
            sendServiceAction(RootMockLocationService.ACTION_REFRESH_PROVIDERS)
        }
        webView.postDelayed({
            try {
                if (!isFinishing && !isDestroyed) {
                    webView.evaluateJavascript("window.__kaziOnResume && window.__kaziOnResume();", null)
                }
            } catch (_: Exception) {
            }
        }, 250L)
    }

    override fun onPause() {
        isActivityForeground = false
        super.onPause()
    }

    override fun onDestroy() {
        RootHelper.setTempPaused(applicationContext, false)
        try {
            webView.destroy()
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 100 && hasLocationPermission()) {
            seedRealLocationSnapshot()
            pendingServiceExtras?.let { startSpoofServiceSafely(it) }
        }
    }

    private fun hasLocationPermission(): Boolean {
        val hasFine = ActivityCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ActivityCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return hasFine || hasCoarse
    }

    private fun startSpoofServiceSafely(extras: Bundle) {
        if (!hasLocationPermission()) {
            pendingServiceExtras = extras
            return
        }
        pendingServiceExtras = null
        val intent = Intent(this, RootMockLocationService::class.java).apply {
            putExtras(extras)
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isActivityForeground) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        } catch (_: Exception) {
            // Do not crash if Android blocks background FGS start; Xposed prefs are already saved
            pendingServiceExtras = extras
        }
    }

    @SuppressLint("MissingPermission")
    private fun seedRealLocationSnapshot() {
        if (!hasLocationPermission()) return
        try {
            val lm = getSystemService(LOCATION_SERVICE) as LocationManager
            val providers = mutableListOf(
                LocationManager.NETWORK_PROVIDER,
                LocationManager.PASSIVE_PROVIDER,
                LocationManager.GPS_PROVIDER
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                providers.add(0, LocationManager.FUSED_PROVIDER)
            }
            for (p in providers) {
                try {
                    val loc = lm.getLastKnownLocation(p)
                    if (loc != null && !loc.isFromMockProvider) {
                        cachedRealLat = loc.latitude
                        cachedRealLng = loc.longitude
                        return
                    }
                } catch (_: Exception) {
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun sendServiceAction(action: String) {
        if (!hasLocationPermission()) return
        val intent = Intent(this, RootMockLocationService::class.java).apply {
            this.action = action
        }
        try {
            startService(intent)
        } catch (_: Exception) {
        }
    }

    private fun deliverRealLocationToWeb(lat: Double?, lng: Double?) {
        if (isFinishing || isDestroyed) return
        webView.post {
            try {
                val js = if (lat != null && lng != null) {
                    "window.__kaziOnRealLocation && window.__kaziOnRealLocation($lat, $lng);"
                } else {
                    "window.__kaziOnRealLocation && window.__kaziOnRealLocation(null, null);"
                }
                webView.evaluateJavascript(js, null)
            } catch (_: Exception) {
            }
        }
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
                put("mockAppSelected", RootHelper.isMockLocationAppSelected(applicationContext))
                put("providersReady", RootMockLocationService.providersActive)
            }.toString()
        }

        @JavascriptInterface
        fun getOverlayDiagnosticsJson(): String {
            val (active, allowed, a11y) = RootHelper.getOverlayDiagnostics(packageName)
            return JSONObject().apply {
                put("active", JSONArray(active))
                put("allowed", JSONArray(allowed))
                put("accessibility", JSONArray(a11y))
            }.toString()
        }

        @JavascriptInterface
        fun fixObscuringOverlaysJson(csvPackages: String): String {
            val (currentActive, currentAllowed, _) = RootHelper.getOverlayDiagnostics(packageName)
            val requested = csvPackages.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            val merged = (requested + currentActive + currentAllowed).distinct()
            val ok = RootHelper.disableOverlayForPackages(merged)
            val (afterActive, afterAllowed, afterA11y) = RootHelper.getOverlayDiagnostics(packageName)
            return JSONObject().apply {
                put("ok", ok)
                put("disabledCount", merged.size)
                put("active", JSONArray(afterActive))
                put("allowed", JSONArray(afterAllowed))
                put("accessibility", JSONArray(afterA11y))
            }.toString()
        }

        @JavascriptInterface
        fun openAndroidSettings(kind: String) {
            mainHandler.post {
                try {
                    val action = when (kind) {
                        "developer" -> Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS
                        "overlay" -> Settings.ACTION_MANAGE_OVERLAY_PERMISSION
                        "device" -> Settings.ACTION_DEVICE_INFO_SETTINGS
                        else -> Settings.ACTION_SETTINGS
                    }
                    startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (_: Exception) {
                    if (kind == "developer") {
                        try {
                            startActivity(
                                Intent(Settings.ACTION_DEVICE_INFO_SETTINGS)
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            )
                        } catch (_: Exception) {
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun getInstalledAppsJson(): String {
            return try {
                val pm = packageManager
                val apps = pm.getInstalledApplications(0)
                val items = apps.filter { it.packageName != packageName }
                    .map { info ->
                        val isSystem = (info.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                        val label = try {
                            pm.getApplicationLabel(info)?.toString() ?: info.packageName
                        } catch (_: Exception) {
                            info.packageName
                        }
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
            seedRealLocationSnapshot()
            val lat = cachedRealLat
            val lng = cachedRealLng
            return if (lat != null && lng != null) "$lat,$lng" else ""
        }

        @SuppressLint("MissingPermission")
        @JavascriptInterface
        fun requestRealLocation() {
            if (!hasLocationPermission()) {
                mainHandler.post { requestRuntimePermissions() }
                deliverRealLocationToWeb(cachedRealLat, cachedRealLng)
                return
            }

            // Pause BOTH Xposed hooks and RootMockLocationService test providers temporarily
            RootHelper.setTempPaused(applicationContext, true)
            sendServiceAction(RootMockLocationService.ACTION_TEMP_PAUSE)

            mainHandler.postDelayed({
                val lm = getSystemService(LOCATION_SERVICE) as LocationManager
                var finished = false
                var activeListener: LocationListener? = null
                val signals = mutableListOf<CancellationSignal>()

                fun finish(lat: Double?, lng: Double?) {
                    if (finished) return
                    finished = true
                    for (sig in signals) {
                        try {
                            sig.cancel()
                        } catch (_: Exception) {}
                    }
                    activeListener?.let {
                        try {
                            lm.removeUpdates(it)
                        } catch (_: Exception) {}
                    }
                    RootHelper.setTempPaused(applicationContext, false)
                    sendServiceAction(RootMockLocationService.ACTION_TEMP_RESUME)
                    if (lat != null && lng != null) {
                        cachedRealLat = lat
                        cachedRealLng = lng
                    }
                    deliverRealLocationToWeb(lat ?: cachedRealLat, lng ?: cachedRealLng)
                }

                val providers = mutableListOf(
                    LocationManager.NETWORK_PROVIDER,
                    LocationManager.GPS_PROVIDER
                )
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    providers.add(0, LocationManager.FUSED_PROVIDER)
                }

                val listener = object : LocationListener {
                    override fun onLocationChanged(location: Location) {
                        if (!location.isFromMockProvider) {
                            finish(location.latitude, location.longitude)
                        }
                    }
                    @Deprecated("Deprecated in Java")
                    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
                    override fun onProviderEnabled(provider: String) {}
                    override fun onProviderDisabled(provider: String) {}
                }
                activeListener = listener

                var requestedAny = false
                for (p in providers) {
                    try {
                        if (lm.isProviderEnabled(p)) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                                val sig = CancellationSignal()
                                signals.add(sig)
                                lm.getCurrentLocation(
                                    p,
                                    sig,
                                    mainExecutor
                                ) { loc ->
                                    if (loc != null && !loc.isFromMockProvider) {
                                        finish(loc.latitude, loc.longitude)
                                    }
                                }
                                requestedAny = true
                            }
                            lm.requestLocationUpdates(p, 0L, 0f, listener, Looper.getMainLooper())
                            requestedAny = true
                        }
                    } catch (_: Exception) {
                    }
                }

                if (!requestedAny) {
                    seedRealLocationSnapshot()
                    finish(cachedRealLat, cachedRealLng)
                    return@postDelayed
                }

                mainHandler.postDelayed({
                    seedRealLocationSnapshot()
                    finish(cachedRealLat, cachedRealLng)
                }, 5000L)
            }, 350L)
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
            // Write immediately to XSharedPreferences for instant LSPosed hook pickup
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

            val extras = Bundle().apply {
                putDouble("lat", lat)
                putDouble("lng", lng)
                putFloat("accuracy", accuracy)
                putDouble("altitude", altitude)
                putFloat("speed", speedMs)
                putFloat("bearing", bearing)
                putBoolean("jitter", jitter)
                putBoolean("active", active)
                putBoolean("locked", locked)
                putString("targetApps", targets)
            }
            startSpoofServiceSafely(extras)
        }
    }
}
