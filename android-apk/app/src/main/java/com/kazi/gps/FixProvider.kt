package com.kazi.gps

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri

class FixProvider : ContentProvider() {

    companion object {
        val COLUMNS = arrayOf(
            "lat",
            "lng",
            "accuracy",
            "altitude",
            "speed",
            "bearing",
            "jitter",
            "active",
            "locked",
            "temp_paused",
            "target_apps"
        )
    }

    override fun onCreate(): Boolean = true

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ): Cursor? {
        val ctx = context ?: return null
        val prefs = try {
            @Suppress("DEPRECATION")
            ctx.getSharedPreferences("kazi_prefs", Context.MODE_WORLD_READABLE)
        } catch (_: SecurityException) {
            ctx.getSharedPreferences("kazi_prefs", Context.MODE_PRIVATE)
        }

        val cursor = MatrixCursor(COLUMNS)
        val lat = prefs.getString("lat", null)
        val lng = prefs.getString("lng", null)
        if (!lat.isNullOrBlank() && !lng.isNullOrBlank()) {
            cursor.addRow(
                arrayOf<Any?>(
                    lat,
                    lng,
                    prefs.getFloat("accuracy", 3.5f),
                    prefs.getString("altitude", "14.0") ?: "14.0",
                    prefs.getFloat("speed", 0f),
                    prefs.getFloat("bearing", 0f),
                    if (prefs.getBoolean("jitter", true)) 1 else 0,
                    if (prefs.getBoolean("active", false)) 1 else 0,
                    if (prefs.getBoolean("locked", false)) 1 else 0,
                    if (prefs.getBoolean("temp_paused", false)) 1 else 0,
                    prefs.getString("target_apps", "") ?: ""
                )
            )
        }
        return cursor
    }

    override fun getType(uri: Uri): String = "vnd.android.cursor.item/vnd.com.kazi.gps.fix"

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?
    ): Int = 0
}
