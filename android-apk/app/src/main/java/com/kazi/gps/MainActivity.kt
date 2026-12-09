package com.kazi.gps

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

        // Grant AppOps & hide Developer Options flag via Root (su)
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

        webView.loadUrl("https://ais-pre-o74clai5bcgkzgjdh62wgx-420825963713.europe-west2.run.app")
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
