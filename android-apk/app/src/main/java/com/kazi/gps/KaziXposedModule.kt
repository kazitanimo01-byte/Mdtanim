package com.kazi.gps

import android.app.AndroidAppHelper
import android.content.ContentResolver
import android.content.Context
import android.location.Location
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import de.robv.android.xposed.IXposedHookLoadPackage
import de.robv.android.xposed.IXposedHookZygoteInit
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XSharedPreferences
import de.robv.android.xposed.XposedBridge
import de.robv.android.xposed.XposedHelpers
import de.robv.android.xposed.callbacks.XC_LoadPackage
import java.lang.reflect.Modifier
import kotlin.random.Random

class KaziXposedModule : IXposedHookZygoteInit, IXposedHookLoadPackage {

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
    private var xPrefs: XSharedPreferences? = null
    @Volatile
    private var cachedFix: FixData? = null
    @Volatile
    private var cachedTargets: Set<String> = emptySet()
    @Volatile
    private var lastFetchMs: Long = 0L

    override fun initZygote(startupParam: IXposedHookZygoteInit.StartupParam?) {
        try {
            xPrefs = XSharedPreferences("com.kazi.gps", "kazi_prefs").apply {
                makeWorldReadable()
            }
        } catch (_: Throwable) {
        }
    }

    private fun resolveContentResolver(): ContentResolver? {
        AndroidAppHelper.currentApplication()?.contentResolver?.let { return it }
        return try {
            val atClass = XposedHelpers.findClassIfExists("android.app.ActivityThread", null) ?: return null
            val at = XposedHelpers.callStaticMethod(atClass, "currentActivityThread") ?: return null
            val ctx = XposedHelpers.callMethod(at, "getSystemContext") as? Context
            ctx?.contentResolver
        } catch (_: Throwable) {
            null
        }
    }

    private fun refreshStateIfNeeded() {
        val now = SystemClock.elapsedRealtime()
        if (now - lastFetchMs < 300L) return
        lastFetchMs = now

        // 1. Primary: XSharedPreferences (works instantly without su)
        try {
            val prefs = xPrefs ?: XSharedPreferences("com.kazi.gps", "kazi_prefs").also {
                it.makeWorldReadable()
                xPrefs = it
            }
            if (prefs.hasFileChanged()) {
                prefs.reload()
            }
            val latStr = prefs.getString("lat", null)
            val lngStr = prefs.getString("lng", null)
            if (!latStr.isNullOrBlank() && !lngStr.isNullOrBlank()) {
                val targetRaw = prefs.getString("target_apps", "")?.trim() ?: ""
                cachedTargets = if (targetRaw.isEmpty() || targetRaw == "*") {
                    emptySet()
                } else {
                    targetRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toSet()
                }
                cachedFix = FixData(
                    lat = latStr.toDouble(),
                    lng = lngStr.toDouble(),
                    accuracy = prefs.getFloat("accuracy", 3.5f),
                    altitude = prefs.getString("altitude", "14.0")?.toDoubleOrNull() ?: 14.0,
                    speed = prefs.getFloat("speed", 0f),
                    bearing = prefs.getFloat("bearing", 0f),
                    jitter = prefs.getBoolean("jitter", true),
                    active = prefs.getBoolean("active", false),
                    locked = prefs.getBoolean("locked", false)
                )
                return
            }
        } catch (_: Throwable) {
        }

        // 2. Fallback: Settings.Global written by su
        try {
            val cr = resolveContentResolver() ?: return
            val targetRaw = Settings.Global.getString(cr, "kazi_target_apps")?.trim() ?: ""
            cachedTargets = if (targetRaw.isEmpty() || targetRaw == "*") {
                emptySet()
            } else {
                targetRaw.split(",").map { it.trim() }.filter { it.isNotEmpty() }.toSet()
            }

            val raw = Settings.Global.getString(cr, "kazi_gps_fix") ?: return
            val parts = raw.split(",")
            if (parts.size < 8) return
            cachedFix = FixData(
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
        } catch (_: Throwable) {
        }
    }

    private fun shouldSpoofPackage(pkg: String?): Boolean {
        if (pkg.isNullOrBlank() || pkg == "com.kazi.gps") return false
        val targets = cachedTargets
        if (targets.isEmpty()) return true
        return targets.contains(pkg)
    }

    private fun getActiveFix(currentPkg: String? = null): FixData? {
        refreshStateIfNeeded()
        val fix = cachedFix ?: return null
        if (!fix.active) return null
        if (currentPkg != null && !shouldSpoofPackage(currentPkg)) return null
        return fix
    }

    private fun buildFakeLocation(original: Location?, fix: FixData, fallbackProvider: String = "gps"): Location {
        val driftLat = if (fix.jitter && !fix.locked) (Random.nextDouble() - 0.5) * 0.000014 else 0.0
        val driftLng = if (fix.jitter && !fix.locked) (Random.nextDouble() - 0.5) * 0.000014 else 0.0
        val loc = Location(original?.provider ?: fallbackProvider)
        loc.latitude = fix.lat + driftLat
        loc.longitude = fix.lng + driftLng
        loc.altitude = fix.altitude
        loc.accuracy = fix.accuracy
        loc.bearing = fix.bearing
        loc.speed = if (fix.locked) 0.0f else fix.speed
        loc.time = System.currentTimeMillis()
        loc.elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            loc.bearingAccuracyDegrees = 2.0f
            loc.speedAccuracyMetersPerSecond = 0.5f
            loc.verticalAccuracyMeters = 2.0f
        }
        return loc
    }

    override fun handleLoadPackage(lpparam: XC_LoadPackage.LoadPackageParam) {
        if (lpparam.packageName == "com.kazi.gps") {
            try {
                XposedHelpers.findAndHookMethod(
                    "com.kazi.gps.RootHelper",
                    lpparam.classLoader,
                    "isXposedActive",
                    object : XC_MethodHook() {
                        override fun beforeHookedMethod(param: MethodHookParam) {
                            param.result = true
                        }
                    }
                )
            } catch (_: Throwable) {}
            return
        }

        if (lpparam.packageName == "android") {
            installSystemServerHooks(lpparam.classLoader)
            return
        }

        if (lpparam.packageName == "com.android.phone") {
            installPhoneServiceHooks(lpparam.classLoader)
            return
        }

        installAppProcessHooks(lpparam.classLoader, lpparam.packageName)
    }

    private fun installPhoneServiceHooks(classLoader: ClassLoader) {
        val phoneMgr = XposedHelpers.findClassIfExists("com.android.phone.PhoneInterfaceManager", classLoader) ?: return
        try {
            XposedBridge.hookAllMethods(phoneMgr, "getCellLocation", object : XC_MethodHook() {
                override fun beforeHookedMethod(param: MethodHookParam) {
                    val fix = getActiveFix() ?: return
                    val callerPkg = extractPackageFromArgs(param.args)
                    if (callerPkg != null && !shouldSpoofPackage(callerPkg)) return
                    if (fix.active) param.result = null
                }
            })
        } catch (_: Throwable) {}
        try {
            XposedBridge.hookAllMethods(phoneMgr, "getAllCellInfo", object : XC_MethodHook() {
                override fun beforeHookedMethod(param: MethodHookParam) {
                    val fix = getActiveFix() ?: return
                    val callerPkg = extractPackageFromArgs(param.args)
                    if (callerPkg != null && !shouldSpoofPackage(callerPkg)) return
                    if (fix.active) param.result = emptyList<Any>()
                }
            })
        } catch (_: Throwable) {}
    }

    private fun installSystemServerHooks(classLoader: ClassLoader) {
        val lmsClass = XposedHelpers.findClassIfExists(
            "com.android.server.location.LocationManagerService",
            classLoader
        ) ?: XposedHelpers.findClassIfExists(
            "com.android.server.LocationManagerService",
            classLoader
        )

        if (lmsClass != null) {
            try {
                XposedBridge.hookAllMethods(lmsClass, "getLastLocation", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix() ?: return
                        val callerPkg = extractPackageFromArgs(param.args)
                        if (callerPkg != null && !shouldSpoofPackage(callerPkg)) return
                        val orig = param.result as? Location
                        param.result = buildFakeLocation(orig, fix)
                    }
                })
            } catch (_: Throwable) {}

            try {
                XposedBridge.hookAllMethods(lmsClass, "getCurrentLocation", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix() ?: return
                        val callerPkg = extractPackageFromArgs(param.args)
                        if (callerPkg != null && !shouldSpoofPackage(callerPkg)) return
                        param.result = null
                    }
                })
            } catch (_: Throwable) {}
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val lpmClass = XposedHelpers.findClassIfExists(
                "com.android.server.location.provider.LocationProviderManager",
                classLoader
            )
            if (lpmClass != null) {
                for (inner in lpmClass.declaredClasses) {
                    val hasAccept = inner.declaredMethods.any {
                        it.name == "acceptLocationChange" && !Modifier.isAbstract(it.modifiers)
                    }
                    if (!hasAccept) continue
                    try {
                        XposedBridge.hookAllMethods(inner, "acceptLocationChange", object : XC_MethodHook() {
                            override fun beforeHookedMethod(param: MethodHookParam) {
                                val fix = getActiveFix() ?: return
                                val regPkg = extractRegistrationPackage(param.thisObject)
                                if (regPkg != null && !shouldSpoofPackage(regPkg)) return
                                val origResult = param.args.firstOrNull() ?: return
                                val fakeResult = rebuildLocationResult(origResult, fix) ?: return
                                param.args[0] = fakeResult
                            }
                        })
                    } catch (_: Throwable) {}
                }
            }
        }

        val receiverClass = XposedHelpers.findClassIfExists(
            "com.android.server.location.LocationManagerService\$Receiver",
            classLoader
        ) ?: XposedHelpers.findClassIfExists(
            "com.android.server.LocationManagerService\$Receiver",
            classLoader
        )
        if (receiverClass != null) {
            try {
                XposedBridge.hookAllMethods(receiverClass, "callLocationChangedLocked", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix() ?: return
                        val callerPkg = extractIdentityPackage(param.thisObject)
                        if (callerPkg != null && !shouldSpoofPackage(callerPkg)) return
                        for (i in param.args.indices) {
                            val arg = param.args[i]
                            if (arg is Location) {
                                param.args[i] = buildFakeLocation(arg, fix)
                                break
                            }
                        }
                    }
                })
            } catch (_: Throwable) {}
        }

        // Xiaomi / HyperOS / MIUI blurry location hooks
        val miuiClass = XposedHelpers.findClassIfExists(
            "com.android.server.location.MiuiBlurLocationManagerImpl",
            classLoader
        ) ?: XposedHelpers.findClassIfExists(
            "com.android.server.location.MiuiBlurLocationManager",
            classLoader
        )
        if (miuiClass != null) {
            try {
                XposedBridge.hookAllMethods(miuiClass, "getBlurryCellInfos", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix() != null) param.result = emptyList<Any>()
                    }
                })
                XposedBridge.hookAllMethods(miuiClass, "getBlurryCellLocation", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix() != null) param.result = null
                    }
                })
            } catch (_: Throwable) {}
        }
    }

    private fun extractRegistrationPackage(registration: Any?): String? {
        if (registration == null) return null
        return try {
            val identity = XposedHelpers.callMethod(registration, "getIdentity")
            XposedHelpers.callMethod(identity, "getPackageName") as? String
        } catch (_: Throwable) {
            extractIdentityPackage(registration)
        }
    }

    private fun extractIdentityPackage(obj: Any?): String? {
        if (obj == null) return null
        return try {
            val callerIdentity = XposedHelpers.getObjectField(obj, "mCallerIdentity")
            XposedHelpers.getObjectField(callerIdentity, "mPackageName") as? String
        } catch (_: Throwable) {
            null
        }
    }

    private fun extractPackageFromArgs(args: Array<Any?>?): String? {
        if (args == null) return null
        for (arg in args) {
            if (arg is String && arg.contains(".")) return arg
            if (arg != null) {
                try {
                    val pkg = XposedHelpers.callMethod(arg, "getPackageName") as? String
                    if (!pkg.isNullOrBlank()) return pkg
                } catch (_: Throwable) {}
                try {
                    val pkg = XposedHelpers.getObjectField(arg, "mPackageName") as? String
                    if (!pkg.isNullOrBlank()) return pkg
                } catch (_: Throwable) {}
            }
        }
        return null
    }

    private fun rebuildLocationResult(locationResult: Any, fix: FixData): Any? {
        return try {
            val mLocations = XposedHelpers.getObjectField(locationResult, "mLocations") as? List<*>
            val orig = mLocations?.firstOrNull() as? Location
            val fake = buildFakeLocation(orig, fix)
            locationResult.javaClass.getMethod("wrap", List::class.java).invoke(null, listOf(fake))
        } catch (_: Throwable) {
            null
        }
    }

    private fun installAppProcessHooks(classLoader: ClassLoader, pkg: String) {
        // 1. Hide Mock Location & Developer Options flags
        try {
            XposedHelpers.findAndHookMethod(
                "android.location.Location",
                classLoader,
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
                    classLoader,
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

        // 2. Override Location getters directly inside target apps & Google Play Services
        try {
            val locClass = XposedHelpers.findClassIfExists("android.location.Location", classLoader)
            if (locClass != null) {
                XposedHelpers.findAndHookMethod(locClass, "getLatitude", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val drift = if (fix.jitter && !fix.locked) (Random.nextDouble() - 0.5) * 0.000014 else 0.0
                        param.result = fix.lat + drift
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "getLongitude", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val drift = if (fix.jitter && !fix.locked) (Random.nextDouble() - 0.5) * 0.000014 else 0.0
                        param.result = fix.lng + drift
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "getAltitude", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = fix.altitude
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "getAccuracy", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = fix.accuracy
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "getBearing", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = fix.bearing
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "getSpeed", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        param.result = if (fix.locked) 0.0f else fix.speed
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "hasSpeed", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) param.result = true
                    }
                })
                XposedHelpers.findAndHookMethod(locClass, "hasBearing", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) param.result = true
                    }
                })
            }
        } catch (_: Throwable) {}

        // 3. Hook LocationManager.getLastKnownLocation & GMS LocationResult
        try {
            XposedHelpers.findAndHookMethod(
                "android.location.LocationManager",
                classLoader,
                "getLastKnownLocation",
                String::class.java,
                object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val provider = param.args.firstOrNull() as? String ?: "gps"
                        param.result = buildFakeLocation(param.result as? Location, fix, provider)
                    }
                }
            )
        } catch (_: Throwable) {}

        try {
            val gmsResultClass = XposedHelpers.findClassIfExists(
                "com.google.android.gms.location.LocationResult",
                classLoader
            )
            if (gmsResultClass != null) {
                XposedHelpers.findAndHookMethod(gmsResultClass, "getLastLocation", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val orig = param.result as? Location ?: return
                        param.result = buildFakeLocation(orig, fix)
                    }
                })
                XposedHelpers.findAndHookMethod(gmsResultClass, "getLocations", object : XC_MethodHook() {
                    override fun afterHookedMethod(param: MethodHookParam) {
                        val fix = getActiveFix(pkg) ?: return
                        val origList = param.result as? List<*> ?: return
                        val first = origList.firstOrNull() as? Location ?: return
                        param.result = listOf(buildFakeLocation(first, fix))
                    }
                })
            }
        } catch (_: Throwable) {}

        // 4. Prevent Wi-Fi & Cell Tower triangulation from overriding GPS (like AppWifiHooks)
        try {
            val wifiMgr = XposedHelpers.findClassIfExists("android.net.wifi.WifiManager", classLoader)
            if (wifiMgr != null) {
                XposedBridge.hookAllMethods(wifiMgr, "getScanResults", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) {
                            param.result = emptyList<Any>()
                        }
                    }
                })
            }
            val wifiInfo = XposedHelpers.findClassIfExists("android.net.wifi.WifiInfo", classLoader)
            if (wifiInfo != null) {
                XposedHelpers.findAndHookMethod(wifiInfo, "getBSSID", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) {
                            param.result = "02:00:00:00:00:00"
                        }
                    }
                })
                XposedHelpers.findAndHookMethod(wifiInfo, "getSSID", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) {
                            param.result = "<unknown ssid>"
                        }
                    }
                })
            }
        } catch (_: Throwable) {}

        try {
            val tm = XposedHelpers.findClassIfExists("android.telephony.TelephonyManager", classLoader)
            if (tm != null) {
                XposedBridge.hookAllMethods(tm, "getAllCellInfo", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) {
                            param.result = emptyList<Any>()
                        }
                    }
                })
                XposedBridge.hookAllMethods(tm, "getCellLocation", object : XC_MethodHook() {
                    override fun beforeHookedMethod(param: MethodHookParam) {
                        if (getActiveFix(pkg) != null) {
                            param.result = null
                        }
                    }
                })
            }
        } catch (_: Throwable) {}
    }
}
