package com.kazi.gps

import android.annotation.SuppressLint
import android.content.Context
import java.io.DataOutputStream

object RootHelper {
    @Volatile
    var hasRoot: Boolean = false
        private set

    // Hooked by KaziXposedModule inside com.kazi.gps to return true when LSPosed is active
    @JvmStatic
    fun isXposedActive(): Boolean = false

    @Synchronized
    fun grantPrivilegedPermissionsSync(packageName: String): Boolean {
        return try {
            val process = Runtime.getRuntime().exec("su")
            val os = DataOutputStream(process.outputStream)
            os.writeBytes("cmd appops set $packageName android:mock_location allow 2>/dev/null\n")
            os.writeBytes("appops set $packageName android:mock_location allow 2>/dev/null\n")
            os.writeBytes("appops set $packageName MOCK_LOCATION allow 2>/dev/null\n")
            os.writeBytes("pm grant $packageName android.permission.ACCESS_FINE_LOCATION 2>/dev/null\n")
            os.writeBytes("pm grant $packageName android.permission.ACCESS_COARSE_LOCATION 2>/dev/null\n")
            os.writeBytes("settings put global development_settings_enabled 0 2>/dev/null\n")
            os.writeBytes("settings put secure mock_location 0 2>/dev/null\n")
            os.writeBytes("exit\n")
            os.flush()
            val exitCode = process.waitFor()
            hasRoot = (exitCode == 0)
            hasRoot
        } catch (_: Exception) {
            hasRoot = false
            false
        }
    }

    @SuppressLint("WorldReadableFiles", "ApplySharedPref")
    @Suppress("DEPRECATION")
    fun saveXposedPrefs(
        context: Context,
        lat: Double,
        lng: Double,
        accuracy: Float,
        altitude: Double,
        speed: Float,
        bearing: Float,
        jitter: Boolean,
        active: Boolean,
        locked: Boolean,
        targetAppsCsv: String
    ) {
        try {
            val prefs = try {
                context.getSharedPreferences("kazi_prefs", Context.MODE_WORLD_READABLE)
            } catch (_: SecurityException) {
                context.getSharedPreferences("kazi_prefs", Context.MODE_PRIVATE)
            }
            prefs.edit()
                .putString("lat", lat.toString())
                .putString("lng", lng.toString())
                .putFloat("accuracy", accuracy)
                .putString("altitude", altitude.toString())
                .putFloat("speed", speed)
                .putFloat("bearing", bearing)
                .putBoolean("jitter", jitter)
                .putBoolean("active", active)
                .putBoolean("locked", locked)
                .putString("target_apps", targetAppsCsv.trim())
                .commit()
        } catch (_: Exception) {
        }
    }

    @SuppressLint("WorldReadableFiles", "ApplySharedPref")
    @Suppress("DEPRECATION")
    fun setTempPaused(context: Context, paused: Boolean) {
        try {
            val prefs = try {
                context.getSharedPreferences("kazi_prefs", Context.MODE_WORLD_READABLE)
            } catch (_: SecurityException) {
                context.getSharedPreferences("kazi_prefs", Context.MODE_PRIVATE)
            }
            prefs.edit()
                .putBoolean("temp_paused", paused)
                .commit()
        } catch (_: Exception) {
        }
    }

    @Synchronized
    fun publishGlobalFix(payload: String, targetAppsCsv: String = "") {
        try {
            val process = Runtime.getRuntime().exec("su")
            val os = DataOutputStream(process.outputStream)
            val safeTargets = targetAppsCsv.replace("\"", "").replace(";", "").trim()
            os.writeBytes("settings put global kazi_gps_fix \"$payload\"\n")
            os.writeBytes("settings put global kazi_target_apps \"$safeTargets\"\n")
            os.writeBytes("exit\n")
            os.flush()
            process.waitFor()
        } catch (_: Exception) {
        }
    }
}
