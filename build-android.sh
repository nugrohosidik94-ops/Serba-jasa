#!/usr/bin/env bash
# SERBA JASA: APK/AAB seperti PWABuilder (mesin Chrome) + layanan lokasi saat HP terkunci
set -euo pipefail
HOST=serba-jasa.web.app
PKG=id.serbajasa.app
rm -rf twa && mkdir -p twa/app/src/main/{java/id/serbajasa/app,res/values,res/drawable}
cd twa
M=app/src/main
J=$M/java/id/serbajasa/app

cat > settings.gradle <<'EOF'
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
include ':app'
EOF
echo "android.useAndroidX=true" > gradle.properties

cat > app/build.gradle <<'EOF'
plugins { id 'com.android.application' version '8.10.1' }
android {
  namespace 'id.serbajasa.app'
  compileSdk 36
  defaultConfig {
    applicationId 'id.serbajasa.app'
    minSdk 23
    targetSdk 36
    versionCode 100 + (System.getenv('GITHUB_RUN_NUMBER') ?: '1').toInteger()
    versionName "2.0.${System.getenv('GITHUB_RUN_NUMBER') ?: '1'}"
  }
  signingConfigs {
    release {
      storeFile file(System.getenv('KS_FILE') ?: 'none')
      storePassword System.getenv('KS_PASS')
      keyAlias System.getenv('KS_ALIAS')
      keyPassword System.getenv('KEY_PASS') ?: System.getenv('KS_PASS')
    }
  }
  buildTypes { release { signingConfig signingConfigs.release; minifyEnabled false } }
  lint { checkReleaseBuilds false; abortOnError false }
}
dependencies { implementation 'com.google.androidbrowserhelper:androidbrowserhelper:2.6.2' }
EOF

cat > $M/AndroidManifest.xml <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET"/>
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION"/>
  <uses-permission android:name="android.permission.WAKE_LOCK"/>
  <uses-feature android:name="android.hardware.location.gps" android:required="false"/>

  <application android:label="Serba Jasa" android:icon="@mipmap/ic_launcher" android:allowBackup="false">
    <meta-data android:name="asset_statements" android:resource="@string/asset_statements"/>

    <activity android:name="com.google.androidbrowserhelper.trusted.LauncherActivity" android:exported="true">
      <meta-data android:name="android.support.customtabs.trusted.DEFAULT_URL" android:value="https://serba-jasa.web.app/"/>
      <meta-data android:name="android.support.customtabs.trusted.STATUS_BAR_COLOR" android:resource="@color/utama"/>
      <meta-data android:name="android.support.customtabs.trusted.NAVIGATION_BAR_COLOR" android:resource="@color/utama"/>
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
      <intent-filter android:autoVerify="true">
        <action android:name="android.intent.action.VIEW"/>
        <category android:name="android.intent.category.DEFAULT"/>
        <category android:name="android.intent.category.BROWSABLE"/>
        <data android:scheme="https" android:host="serba-jasa.web.app"/>
      </intent-filter>
    </activity>

    <service android:name="com.google.androidbrowserhelper.trusted.DelegationService" android:exported="true" android:enabled="true">
      <meta-data android:name="android.support.customtabs.trusted.SMALL_ICON" android:resource="@drawable/ic_notif"/>
      <intent-filter>
        <action android:name="android.support.customtabs.trusted.TRUSTED_WEB_ACTIVITY_SERVICE"/>
        <category android:name="android.intent.category.DEFAULT"/>
      </intent-filter>
    </service>

    <activity android:name=".LacakActivity" android:exported="true" android:taskAffinity="" android:excludeFromRecents="true"
        android:theme="@android:style/Theme.DeviceDefault.Light.Dialog.NoActionBar">
      <intent-filter>
        <action android:name="android.intent.action.VIEW"/>
        <category android:name="android.intent.category.DEFAULT"/>
        <category android:name="android.intent.category.BROWSABLE"/>
        <data android:scheme="serbajasa" android:host="lacak"/>
      </intent-filter>
    </activity>

    <service android:name=".LacakService" android:exported="false" android:foregroundServiceType="location"/>
  </application>
</manifest>
EOF

cat > $M/res/values/nilai.xml <<'EOF'
<resources>
  <color name="utama">#0B47C2</color>
  <string name="asset_statements">[{\"relation\":[\"delegate_permission/common.handle_all_urls\"],\"target\":{\"namespace\":\"web\",\"site\":\"https://serba-jasa.web.app\"}}]</string>
</resources>
EOF

cat > $M/res/drawable/ic_notif.xml <<'EOF'
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFFFF" android:pathData="M12,2C8.13,2 5,5.13 5,9c0,5.25 7,13 7,13s7,-7.75 7,-13c0,-3.87 -3.13,-7 -7,-7zM12,11.5a2.5,2.5 0 1,1 0,-5a2.5,2.5 0 0,1 0,5z"/>
</vector>
EOF

cat > $J/LacakActivity.java <<'EOF'
package id.serbajasa.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;
import java.util.ArrayList;

public class LacakActivity extends Activity {
  private String kunci;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    Uri u = getIntent() == null ? null : getIntent().getData();
    kunci = u == null ? null : u.getQueryParameter("k");
    if (kunci == null || kunci.length() > 1000) { finish(); return; }
    new AlertDialog.Builder(this)
      .setTitle("Bagikan lokasi saat HP terkunci?")
      .setMessage("Lokasi Anda dikirim ke pemesan selama pesanan ini aktif, termasuk saat layar mati. Bisa dihentikan dari notifikasi. Lanjutkan hanya jika Anda baru menekan tombol lacak di Serba Jasa.")
      .setPositiveButton("Bagikan", (d, w) -> minta())
      .setNegativeButton("Batal", (d, w) -> finish())
      .setOnCancelListener(d -> finish())
      .show();
  }

  private boolean boleh(String p) {
    return Build.VERSION.SDK_INT < 23 || checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
  }

  private void minta() {
    ArrayList<String> perlu = new ArrayList<>();
    if (!boleh(Manifest.permission.ACCESS_FINE_LOCATION)) {
      perlu.add(Manifest.permission.ACCESS_FINE_LOCATION);
      perlu.add(Manifest.permission.ACCESS_COARSE_LOCATION);
    }
    if (Build.VERSION.SDK_INT >= 33 && !boleh(Manifest.permission.POST_NOTIFICATIONS)) perlu.add(Manifest.permission.POST_NOTIFICATIONS);
    if (perlu.isEmpty()) mulai(); else requestPermissions(perlu.toArray(new String[0]), 1);
  }

  @Override public void onRequestPermissionsResult(int kode, String[] p, int[] hasil) {
    if (boleh(Manifest.permission.ACCESS_FINE_LOCATION)) mulai();
    else { Toast.makeText(this, "Izin lokasi presisi ditolak", Toast.LENGTH_LONG).show(); finish(); }
  }

  private void mulai() {
    Intent i = new Intent(this, LacakService.class).putExtra("k", kunci);
    if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
    Toast.makeText(this, "Lacak aktif, HP boleh dikunci", Toast.LENGTH_LONG).show();
    finish();
  }
}
EOF

cat > $J/LacakService.java <<'EOF'
package id.serbajasa.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LacakService extends Service implements LocationListener {
  private static final String ALAMAT = "https://serba-jasa-push.nugrohosidik94.workers.dev/lacak/kirim";
  private static final long BATAS = 4L * 60 * 60 * 1000;
  private final ExecutorService kirim = Executors.newSingleThreadExecutor();
  private final Handler utama = new Handler(Looper.getMainLooper());
  private final Runnable habis = () -> stopSelf();
  private LocationManager lm;
  private PowerManager.WakeLock kunciCpu;
  private volatile String kunci;
  private long terakhir;
  private float akurasiTerakhir;

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (i == null || "STOP".equals(i.getAction()) || i.getStringExtra("k") == null) { stopSelf(); return START_NOT_STICKY; }
    kunci = i.getStringExtra("k");
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel c = new NotificationChannel("lacak", "Lacak lokasi", NotificationManager.IMPORTANCE_LOW);
      getSystemService(NotificationManager.class).createNotificationChannel(c);
    }
    PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, LacakService.class).setAction("STOP"),
        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder n = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "lacak") : new Notification.Builder(this);
    n.setSmallIcon(R.drawable.ic_notif).setContentTitle("SERBA JASA")
     .setContentText("Lokasi sedang dibagikan untuk pesanan aktif").setOngoing(true)
     .addAction(new Notification.Action.Builder(null, "Berhenti", stop).build());
    try {
      if (Build.VERSION.SDK_INT >= 29) startForeground(7, n.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
      else startForeground(7, n.build());
      if (kunciCpu == null) {
        kunciCpu = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "serbajasa:lacak");
        kunciCpu.acquire(BATAS);
      }
      lm = (LocationManager) getSystemService(LOCATION_SERVICE);
      lm.removeUpdates(this);
      for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER})
        if (lm.getAllProviders().contains(p)) lm.requestLocationUpdates(p, 10000, 0, this, Looper.getMainLooper());
    } catch (SecurityException e) { stopSelf(); }
    utama.removeCallbacks(habis);
    utama.postDelayed(habis, BATAS);
    return START_NOT_STICKY;
  }

  @Override public void onLocationChanged(Location l) {
    long t = System.currentTimeMillis();
    // Lewati kiriman terlalu rapat, juga posisi jaringan yang lebih kasar dari GPS baru saja
    if (t - terakhir < 9000) return;
    if (l.getAccuracy() > 100 && akurasiTerakhir <= 100 && t - terakhir < 45000) return;
    terakhir = t;
    akurasiTerakhir = l.getAccuracy();
    final String isi = "{\"k\":\"" + kunci.replaceAll("[^A-Za-z0-9_.-]", "") + "\",\"la\":" + l.getLatitude() + ",\"lo\":" + l.getLongitude() + "}";
    kirim.execute(() -> {
      HttpURLConnection h = null;
      try {
        h = (HttpURLConnection) new URL(ALAMAT).openConnection();
        h.setRequestMethod("POST");
        h.setConnectTimeout(10000);
        h.setReadTimeout(10000);
        h.setDoOutput(true);
        h.setRequestProperty("Content-Type", "application/json");
        try (OutputStream o = h.getOutputStream()) { o.write(isi.getBytes("UTF-8")); }
        if (h.getResponseCode() == 200) {
          try (InputStream in = h.getInputStream(); Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            if (s.hasNext() && s.next().contains("\"stop\":true")) utama.post(this::stopSelf);
          }
        }
      } catch (Exception ignored) {
      } finally { if (h != null) h.disconnect(); }
    });
  }

  @Override public void onProviderEnabled(String p) { }
  @Override public void onProviderDisabled(String p) { }
  @Override public void onStatusChanged(String p, int s, Bundle b) { }

  @Override public void onDestroy() {
    utama.removeCallbacks(habis);
    if (lm != null) lm.removeUpdates(this);
    if (kunciCpu != null && kunciCpu.isHeld()) kunciCpu.release();
    kirim.shutdown();
    super.onDestroy();
  }
}
EOF

# Ikon aplikasi
curl -fsSL "https://$HOST/icon-512.png" -o ikon.png
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  mkdir -p $M/res/mipmap-${d%:*}
  convert ikon.png -resize ${d#*:}x${d#*:} $M/res/mipmap-${d%:*}/ic_launcher.png
done
