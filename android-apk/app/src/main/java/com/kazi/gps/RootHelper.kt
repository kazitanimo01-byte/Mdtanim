package com.kazi.gps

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
