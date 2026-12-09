package com.kazi.gps

import java.io.DataOutputStream

object RootHelper {
    @Volatile
    var hasRoot: Boolean = false
        private set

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
