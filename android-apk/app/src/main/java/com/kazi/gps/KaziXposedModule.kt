package com.kazi.gps

import android.app.AndroidAppHelper
import android.content.ContentResolver
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import de.robv.android.xposed.IXposedHookLoadPackage
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedHelpers
import de.robv.android.xposed.callbacks.XC_LoadPackage
import kotlin.random.Random

class KaziXposedModule : IXposedHookLoadPackage {

    private data class FixData(
        val lat: Double,
        val lng: Double,
        val accuracy: Float,
        val altitude: Double,
        val speed: Float,
        val bearing: Float,
        val jitter: Boolean,
        val active: Boolean,
        val locked: Boolean
    )

    @Volatile
    private var cachedFix: FixData? = null
    @Volatile
    private var lastFetchMs: Long = 0L

    private fun getActiveFix(currentPkg: String): FixData? {
        val now = SystemClock.elapsedRealtime()
        if (now - lastFetchMs < 350L) {
            return cachedFix?.takeIf { it.active }
        }
        lastFetchMs = now
        try {
            val app = AndroidAppHelper.currentApplication() ?: return cachedFix?.takeIf { it.active }
            val targetRaw = Settings.Global.getString(app.contentResolver, "kazi_target_apps")?.trim() ?: ""
            if (targetRaw.isNotEmpty() && targetRaw != "*") {
                val allowed = targetRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toSet()
                if (!allowed.contains(currentPkg)) {
                    cachedFix = null
                    return null
                }
            }
            val raw = Settings.Global.getString(app.contentResolver, "kazi_gps_fix") ?: return null
            val parts = raw.split(",")
            if (parts.size < 8) return null
            val parsed = FixData(
                lat = parts[0].toDouble(),
                lng = parts[1].toDouble(),
                accuracy = parts[2].toFloat(),
                altitude = parts[3].toDouble(),
                speed = parts[4].toFloat(),
                bearing = parts[5].toFloat(),
                jitter = parts[6].toBoolean(),
                active = parts[7].toBoolean(),
                locked = if (parts.size >= 9) parts[8].toBoolean() else false
            )
            cachedFix = parsed
            return parsed.takeIf { it.active }
        } catch (_: Throwable) {
            return cachedFix?.takeIf { it.active }
        }
    }

    override fun handleLoadPackage(lpparam: XC_LoadPackage.LoadPackageParam) {
        if (lpparam.packageName == "com.kazi.gps") return
        val pkg = lpparam.packageName

        // 1. Hide Mock Location & Developer Options flags
        try {
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "isFromMockProvider",
                object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        param.result = false
                    }
                }
            )
        } catch (_: Throwable) {}

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                XposedHelpers.findAndHookMethod(
                    "android.location.Location",
                    lpparam.classLoader,
                    "isMock",
                    object : XC_MethodHook() {
                        override fun beforeHookedMethod(param: MethodHookParam) {
                            param.result = false
                        }
                    }
                )
            } catch (_: Throwable) {}
        }

        try {
            XposedHelpers.findAndHookMethod(
                Settings.Secure::class.java,
                "getString",
                ContentResolver::class.java,
                String::class.java,
                object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (param.args[1] == "mock_location") {
                            param.result = "0"
                        }
                    }
                }
            )
            XposedHelpers.findAndHookMethod(
                Settings.Secure::class.java,
                "getInt",
                ContentResolver::class.java,
                String::class.java,
                Int::class.javaPrimitiveType,
                object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (param.args[1] == "mock_location") {
                            param.result = 0
                        }
                    }
                }
            )
        } catch (_: Throwable) {}

        // 2. Override Location getters directly inside scoped apps & Google Play Services
        try {
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "getLatitude",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val drift = if (fix.jitter && !fix.locked) (Random.nextDouble() - 0.5) * 0.000014 else 0.0
                        param.result = fix.lat + drift
                    }
                }
            )
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "getLongitude",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val drift = if (fix.jitter && !fix.locked) (Random.nextDouble() - 0.5) * 0.000014 else 0.0
                        param.result = fix.lng + drift
                    }
                }
            )
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "getAltitude",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = fix.altitude
                    }
                }
            )
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "getAccuracy",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = fix.accuracy
                    }
                }
            )
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "getBearing",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = fix.bearing
                    }
                }
            )
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                lpparam.classLoader,
                "getSpeed",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = if (fix.locked) 0.0f else fix.speed
                    }
                }
            )
        } catch (_: Throwable) {}

        // 3. Patch Google Play Services LocationResult & LocationManager.getLastKnownLocation
        try {
            XposedHelpers.findAndHookMethod(
                "android.location.LocationManager",
                lpparam.classLoader,
                "getLastKnownLocation",
                String::class.java,
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val loc = param.result as? android.location.Location ?: return
                        loc.latitude = fix.lat
                        loc.longitude = fix.lng
                        loc.altitude = fix.altitude
                        loc.accuracy = fix.accuracy
                        param.result = loc
                    }
                }
            )
        } catch (_: Throwable) {}

        try {
            XposedHelpers.findAndHookMethod(
                "com.google.android.gms.location.LocationResult",
                lpparam.classLoader,
                "getLastLocation",
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val loc = param.result as? android.location.Location ?: return
                        loc.latitude = fix.lat
                        loc.longitude = fix.lng
                        loc.altitude = fix.altitude
                        loc.accuracy = fix.accuracy
                        param.result = loc
                    }
                }
            )
        } catch (_: Throwable) {}
    }
}
