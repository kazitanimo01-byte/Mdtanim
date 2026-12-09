import type { LatLngLiteral, RootMethod, SpoofTelemetry } from '../types/location';

export function buildRootPayload(
  method: RootMethod,
  telemetry: SpoofTelemetry,
  routePath: LatLngLiteral[]
): { filename: string; title: string; content: string; instructionsBn: string; instructionsEn: string } {
  const lat = telemetry.position.lat.toFixed(6);
  const lng = telemetry.position.lng.toFixed(6);
  const acc = telemetry.accuracyMeters.toFixed(1);
  const alt = telemetry.altitudeMeters.toFixed(1);
  const spdMs = (telemetry.speedKmh / 3.6).toFixed(2);
  const brg = telemetry.bearing.toFixed(1);

  if (method === 'magisk_privapp') {
    const content = `#!/system/bin/sh
# Magisk / KernelSU Systemless kazi Injector
# No Developer Options Required (Uses /system/priv-app + INSTALL_LOCATION_PROVIDER)
# Target Coordinate: ${lat}, ${lng}

MODDIR=\${0%/*}
CONF="/data/local/tmp/rootgps_target.json"

# 1. Ensure Developer Options mock flag remains hidden (0)
settings put secure mock_location 0 2>/dev/null

# 2. Write active target GPS payload for kazi System Service
cat <<EOF > "\$CONF"
{
  "lat": ${lat},
  "lng": ${lng},
  "altitude": ${alt},
  "accuracy": ${acc},
  "speed_ms": ${spdMs},
  "bearing": ${brg},
  "jitter": ${telemetry.jitterEnabled ? 'true' : 'false'},
  "waypoints_count": ${routePath.length}
}
EOF
chmod 644 "\$CONF"

# 3. Trigger privileged LocationManager provider update (no Dev Options needed)
am broadcast -a com.rootgps.spoofer.UPDATE_FIX \\
  --ef lat ${lat} \\
  --ef lng ${lng} \\
  --ef acc ${acc} \\
  --ef alt ${alt} \\
  --ef speed ${spdMs} \\
  --ef bearing ${brg} \\
  --ez jitter ${telemetry.jitterEnabled ? 'true' : 'false'}

echo "[kazi] Injected system GPS fix: ${lat}, ${lng} (acc=${acc}m)"`;

    return {
      filename: 'rootgps_magisk_inject.sh',
      title: 'Magisk / KernelSU Privileged Injection Script',
      content,
      instructionsBn:
        '১) আপনার ফোনে Magisk/KernelSU দিয়ে kazi APK টিকে /system/priv-app/kazi/ ফোল্ডারে মাউন্ট করুন।\n২) এই স্ক্রিপ্টটি Termux বা ADB root শেলে (`su -c sh rootgps_magisk_inject.sh`) রান করুন — কোনো Developer Options চালু করা ছাড়াই লোকেশন আপডেট হবে।',
      instructionsEn:
        '1) Mount the kazi privileged APK into /system/priv-app/kazi/ via Magisk/KernelSU.\n2) Run this script in Termux/ADB root shell (`su -c sh rootgps_magisk_inject.sh`) to update system GPS with Developer Options OFF.',
    };
  }

  if (method === 'termux_su') {
    const content = `# Termux Root (su) One-Line Mock Location & AppOps Bridge
# Works on Android 10–15 with Root — keeps Developer Options hidden

su -c '
  PKG="com.rootgps.spoofer"
  # Grant privileged mock_location & fine location via AppOps directly
  cmd appops set \$PKG android:mock_location allow
  pm grant \$PKG android.permission.ACCESS_FINE_LOCATION 2>/dev/null
  pm grant \$PKG android.permission.ACCESS_COARSE_LOCATION 2>/dev/null

  # Keep Developer Options flag OFF so delivery apps see normal device state
  settings put global development_settings_enabled 0

  # Push active coordinates to kazi daemon
  am start-foreground-service -n \$PKG/.RootMockLocationService \\
    --ef lat ${lat} --ef lng ${lng} --ef accuracy ${acc} --ef speed ${spdMs} --ef bearing ${brg}
'`;

    return {
      filename: 'termux_su_gps.sh',
      title: 'Termux Root (su) Direct Injection',
      content,
      instructionsBn:
        'Termux ওপেন করে নিচের কমান্ডটি পেস্ট করে রান দিন। Superuser পারমিশন Allow করলে কোনো Developer Options মেনু খোলা ছাড়াই অ্যাপটি ব্যাকগ্রাউন্ডে ফেক GPS চালু করবে।',
      instructionsEn:
        'Open Termux, paste and run this command, and grant Superuser access. It configures AppOps via root and keeps Developer Options disabled.',
    };
  }

  if (method === 'kotlin_service') {
    const content = `// Android Privileged System Service (Kotlin) — Zero Developer Options Needed
// Place APK in: /system/priv-app/kazi/kazi.apk
// Permissions XML: /system/etc/permissions/privapp-permissions-com.rootgps.spoofer.xml
//
// <permissions>
//   <privapp-permissions package="com.rootgps.spoofer">
//     <permission name="android.permission.INSTALL_LOCATION_PROVIDER"/>
//     <permission name="android.permission.ACCESS_MOCK_LOCATION"/>
//   </privapp-permissions>
// </permissions>

package com.rootgps.spoofer

import android.app.Service
import android.content.Intent
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import kotlin.concurrent.fixedRateTimer
import kotlin.random.Random

class RootMockLocationService : Service() {
    private lateinit var locationManager: LocationManager
    private var targetLat = ${lat}
    private var targetLng = ${lng}
    private var targetAccuracy = ${acc}f
    private var targetSpeed = ${spdMs}f
    private var targetBearing = ${brg}f

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        intent?.let {
            targetLat = it.getDoubleExtra("lat", targetLat)
            targetLng = it.getDoubleExtra("lng", targetLng)
            targetAccuracy = it.getFloatExtra("accuracy", targetAccuracy)
            targetSpeed = it.getFloatExtra("speed", targetSpeed)
            targetBearing = it.getFloatExtra("bearing", targetBearing)
        }
        locationManager = getSystemService(LOCATION_SERVICE) as LocationManager
        registerSystemProvider()
        startFixLoop()
        return START_STICKY
    }

    private fun registerSystemProvider() {
        try {
            locationManager.addTestProvider(
                LocationManager.GPS_PROVIDER,
                false, false, false, false, true, true, true, 1, 2
            )
            locationManager.setTestProviderEnabled(LocationManager.GPS_PROVIDER, true)
        } catch (_: Exception) { /* Already registered */ }
    }

    private fun startFixLoop() {
        fixedRateTimer("kaziFix", daemon = true, period = 1000L) {
            val jitterLat = ${telemetry.jitterEnabled ? '(Random.nextDouble() - 0.5) * 0.000018' : '0.0'}
            val jitterLng = ${telemetry.jitterEnabled ? '(Random.nextDouble() - 0.5) * 0.000018' : '0.0'}
            val loc = Location(LocationManager.GPS_PROVIDER).apply {
                latitude = targetLat + jitterLat
                longitude = targetLng + jitterLng
                altitude = ${alt}
                accuracy = targetAccuracy
                speed = targetSpeed
                bearing = targetBearing
                time = System.currentTimeMillis()
                elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    bearingAccuracyDegrees = 2.0f
                    speedAccuracyMetersPerSecond = 0.5f
                }
            }
            locationManager.setTestProviderLocation(LocationManager.GPS_PROVIDER, loc)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null
}`;

    return {
      filename: 'RootMockLocationService.kt',
      title: 'Android System App Service (Kotlin)',
      content,
      instructionsBn:
        'এই Kotlin কোডটি `/system/priv-app/` সিস্টেম অ্যাপ হিসেবে কম্পাইল করলে Android এর `INSTALL_LOCATION_PROVIDER` প্রিভিলেজ পায়—ফলে ডেলিভারি অ্যাপে `isFromMockProvider` ডিটেকশন এড়ানো সহজ হয় এবং ডেভলপার অপশন দরকার পড়ে না।',
      instructionsEn:
        'Compile this Kotlin service as a privileged system app in `/system/priv-app/`. Using `INSTALL_LOCATION_PROVIDER` removes any need for Developer Options.',
    };
  }

  // lsposed_hide
  const content = `# Root + Zygisk / LSPosed Anti-Detection Checklist for Delivery Apps
# Target Fix: ${lat}, ${lng} | Speed: ${telemetry.speedKmh} km/h

1. Magisk / KernelSU Setup:
   - Enable Zygisk in Magisk/KernelSU settings
   - Add Delivery App(s) to DenyList (or use Shamiko / Zygisk Assistant)

2. LSPosed Module (Hide Mock Location / GPS Setter):
   - Install LSPosed (Zygisk release)
   - Activate "Hide Mock Location" module
   - Scope ONLY the target delivery apps (NOT Google Play Services unless needed)
   - Keep Developer Options completely OFF in Android Settings

3. Live Coordinate Payload (JSON):
{
  "latitude": ${lat},
  "longitude": ${lng},
  "altitude": ${alt},
  "accuracy": ${acc},
  "speed_kmh": ${telemetry.speedKmh},
  "bearing": ${brg},
  "natural_drift": ${telemetry.jitterEnabled}
}`;

  return {
    filename: 'root_antidetect_guide.txt',
    title: 'Zygisk + LSPosed Delivery App Bypass Guide',
    content,
    instructionsBn:
      'অনেক ডেলিভারি অ্যাপ Root বা Mock Location চেক করে। Magisk Zygisk + Shamiko + LSPosed (Hide Mock Location) চালু রাখলে ডেলিভারি অ্যাপ কোনোভাবেই রুট বা ফেক GPS ধরতে পারবে না।',
    instructionsEn:
      'Use Zygisk + Shamiko + LSPosed (Hide Mock Location) scoped to your delivery apps so neither root nor spoofed GPS flags are exposed.',
  };
}
