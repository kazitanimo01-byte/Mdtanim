package com.kazi.gps

import android.annotation.SuppressLint
import android.app.AppOpsManager
import android.content.Context
import android.os.Build
import android.os.Process
import java.io.DataOutputStream

object RootHelper {
    @Volatile
    var hasRoot: Boolean = false
        private set

    @Volatile
    private var rootCheckedOnce: Boolean = false

    // Hooked by KaziXposedModule inside com.kazi.gps to return true when LSPosed is active
    @JvmStatic
    fun isXposedActive(): Boolean = false

    fun isMockLocationAppSelected(context: Context): Boolean {
        return try {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_MOCK_LOCATION,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_MOCK_LOCATION,
                    Process.myUid(),
                    context.packageName
                )
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    @Synchronized
    fun grantPrivilegedPermissionsSync(packageName: String, forceRetry: Boolean = false): Boolean {
        if (rootCheckedOnce && !hasRoot && !forceRetry) {
            return false
        }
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
            rootCheckedOnce = true
            hasRoot
        } catch (_: Exception) {
            hasRoot = false
            rootCheckedOnce = true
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
        if (!hasRoot) return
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

    @Synchronized
    fun getOverlayDiagnostics(ownPkg: String): Triple<List<String>, List<String>, List<String>> {
        val activeOverlays = linkedSetOf<String>()
        val allowedPackages = linkedSetOf<String>()
        val accessibilityServices = linkedSetOf<String>()
        val skip = setOf("android", "com.android.systemui", ownPkg, "org.lsposed.manager")

        try {
            val process = Runtime.getRuntime().exec("su")
            val os = DataOutputStream(process.outputStream)
            os.writeBytes("echo __APPOPS__\n")
            os.writeBytes("cmd appops query-op SYSTEM_ALERT_WINDOW allow 2>/dev/null\n")
            os.writeBytes("echo __A11Y__\n")
            os.writeBytes("settings get secure enabled_accessibility_services 2>/dev/null\n")
            os.writeBytes("echo __WINDOWS__\n")
            os.writeBytes("dumpsys window windows 2>/dev/null | grep -E 'Window\\{|ty=|package=|mHasSurface=|isVisible=|mViewVisibility='\n")
            os.writeBytes("exit\n")
            os.flush()

            val output = process.inputStream.bufferedReader().readText()
            process.waitFor()

            var section = ""
            var currentPkg: String? = null
            var isOverlayType = false
            var isVisible = false

            fun flushWindow() {
                val pkg = currentPkg
                if (isOverlayType && isVisible && pkg != null && !skip.contains(pkg)) {
                    activeOverlays.add(pkg)
                }
            }

            for (rawLine in output.lines()) {
                val line = rawLine.trim()
                when (line) {
                    "__APPOPS__" -> { section = "appops"; continue }
                    "__A11Y__" -> { section = "a11y"; continue }
                    "__WINDOWS__" -> { section = "windows"; continue }
                }

                if (section == "appops") {
                    val pkg = line.substringBefore(":").substringAfterLast(" ").trim()
                    if (pkg.contains(".") && !pkg.contains("/") && !skip.contains(pkg)) {
                        allowedPackages.add(pkg)
                    }
                } else if (section == "a11y") {
                    if (line.isNotEmpty() && line != "null") {
                        for (entry in line.split(":")) {
                            val clean = entry.trim()
                            if (clean.isNotEmpty() && clean != "null") {
                                accessibilityServices.add(clean.substringBefore("/"))
                            }
                        }
                    }
                } else if (section == "windows") {
                    if (line.startsWith("Window{")) {
                        flushWindow()
                        currentPkg = null
                        isOverlayType = false
                        isVisible = false
                        val headerPkg = Regex("\\su\\d+\\s+([a-zA-Z0-9._]+)").find(line)
                        if (headerPkg != null) {
                            currentPkg = headerPkg.groupValues[1]
                        }
                    } else {
                        val pkgMatch = Regex("package=([a-zA-Z0-9._]+)").find(line)
                        if (pkgMatch != null) {
                            currentPkg = pkgMatch.groupValues[1]
                        }
                        if (line.contains("ty=APPLICATION_OVERLAY") ||
                            line.contains("ty=2038") ||
                            line.contains("ty=ACCESSIBILITY_OVERLAY") ||
                            line.contains("ty=2032") ||
                            line.contains("ty=SYSTEM_ALERT") ||
                            line.contains("ty=2003") ||
                            line.contains("ty=SYSTEM_OVERLAY") ||
                            line.contains("ty=2006") ||
                            line.contains("ty=2010")
                        ) {
                            isOverlayType = true
                        }
                        if (line.contains("mHasSurface=true") ||
                            line.contains("isVisible=true") ||
                            line.contains("mViewVisibility=0x0")
                        ) {
                            isVisible = true
                        }
                    }
                }
            }
            flushWindow()
        } catch (_: Exception) {
        }
        return Triple(activeOverlays.toList(), allowedPackages.toList(), accessibilityServices.toList())
    }

    @Synchronized
    fun disableOverlayForPackages(packages: List<String>): Boolean {
        return try {
            val process = Runtime.getRuntime().exec("su")
            val os = DataOutputStream(process.outputStream)
            os.writeBytes("settings put global block_untrusted_touches 0 2>/dev/null\n")
            val pkgRegex = Regex("^[a-zA-Z0-9._]+$")
            for (pkg in packages) {
                val clean = pkg.trim()
                if (pkgRegex.matches(clean) && clean != "com.android.systemui" && clean != "android" && clean != "org.lsposed.manager") {
                    os.writeBytes("cmd appops set $clean SYSTEM_ALERT_WINDOW ignore 2>/dev/null\n")
                    os.writeBytes("appops set $clean SYSTEM_ALERT_WINDOW ignore 2>/dev/null\n")
                }
            }
            os.writeBytes("exit\n")
            os.flush()
            process.waitFor() == 0
        } catch (_: Exception) {
            false
        }
    }
}
