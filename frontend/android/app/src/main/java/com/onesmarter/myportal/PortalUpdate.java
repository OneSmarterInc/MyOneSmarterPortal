package com.onesmarter.myportal;

import android.app.DownloadManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.util.Log;
import androidx.core.content.pm.PackageInfoCompat;
import org.json.JSONObject;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import javax.net.ssl.HttpsURLConnection;

final class PortalUpdate {
    static final ExecutorService worker = Executors.newSingleThreadExecutor();
    static final String BASE = "https://attendanceerpbackend.onesmarter.com/media/android-updates/";
    static final String TAG = "PortalUpdate";
    static final int NOTICE = 904;
    final Context context;
    final SharedPreferences state;
    final DownloadManager downloads;
    final File apk;

    PortalUpdate(Context app) {
        context = app.getApplicationContext();
        state = context.getSharedPreferences("portal_update", Context.MODE_PRIVATE);
        downloads = context.getSystemService(DownloadManager.class);
        apk = new File(context.getCacheDir(), "portal-update.apk");
    }

    static final class Release {
        final int code;
        final String name, hash;
        Release(JSONObject json) throws Exception {
            code = json.getInt("versionCode");
            name = json.getString("versionName");
            hash = json.getString("sha256");
            if (code <= 0 || !name.matches("[A-Za-z0-9._-]{1,32}") || !hash.matches("[0-9a-f]{64}"))
                throw new IOException("Invalid release metadata");
        }
    }

    Release latest() throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection)new URL(BASE + "latest.json").openConnection();
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(5000);
        connection.setUseCaches(false);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (connection.getResponseCode() != 200) return null;
            try (InputStream in = connection.getInputStream()) {
                byte[] data = new byte[4096];
                int n = 0, count;
                while (n < data.length && (count = in.read(data, n, data.length - n)) > 0) n += count;
                if (n == data.length) throw new IOException("Release metadata too large");
                return new Release(new JSONObject(new String(data, 0, n, "UTF-8")));
            }
        } finally { connection.disconnect(); }
    }

    long installed() throws Exception {
        return PackageInfoCompat.getLongVersionCode(context.getPackageManager()
            .getPackageInfo(context.getPackageName(), 0));
    }

    long id() { return state.getLong("id", -1); }

    void clear() {
        if (id() >= 0) downloads.remove(id());
        state.edit().clear().apply();
        apk.delete();
        context.getSystemService(android.app.NotificationManager.class).cancel(NOTICE);
    }

    void start(Release release) {
        clear();
        DownloadManager.Request request = new DownloadManager.Request(
            Uri.parse(BASE + "portal-" + release.code + ".apk"))
            .setTitle("MyOneSmarter " + release.name)
            .setDescription("Downloading app update")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
            .setDestinationInExternalFilesDir(context, null, "portal-" + release.code + ".bin");
        long download = downloads.enqueue(request);
        state.edit().putLong("id", download).putInt("code", release.code)
            .putString("name", release.name).putString("hash", release.hash).commit();
    }

    int status() {
        if (id() < 0) return -1;
        try (Cursor c = downloads.query(new DownloadManager.Query().setFilterById(id()))) {
            if (c == null || !c.moveToFirst()) return DownloadManager.STATUS_FAILED;
            return c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
        }
    }

    // Only expose the private, verified copy to the system installer.
    boolean verify() {
        try {
            int code = state.getInt("code", 0);
            if (code <= installed() || status() != DownloadManager.STATUS_SUCCESSFUL) return false;
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new android.os.ParcelFileDescriptor.AutoCloseInputStream(
                     downloads.openDownloadedFile(id()));
                 OutputStream out = new FileOutputStream(apk)) {
                byte[] buf = new byte[65536];
                int n;
                long size = 0;
                while ((n = in.read(buf)) != -1) {
                    size += n;
                    if (size > 200L * 1024 * 1024) throw new IOException("APK too large");
                    digest.update(buf, 0, n);
                    out.write(buf, 0, n);
                }
            }
            StringBuilder hash = new StringBuilder();
            for (byte b : digest.digest()) hash.append(String.format("%02x", b & 255));
            if (!hash.toString().equals(state.getString("hash", ""))) return false;
            PackageManager pm = context.getPackageManager();
            PackageInfo candidate = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES);
            PackageInfo current = pm.getPackageInfo(context.getPackageName(), PackageManager.GET_SIGNATURES);
            return candidate != null && current.packageName.equals(candidate.packageName)
                && PackageInfoCompat.getLongVersionCode(candidate) == code
                && current.signatures != null && current.signatures.length > 0
                && Arrays.equals(current.signatures, candidate.signatures);
        } catch (Exception ex) {
            Log.w(TAG, "Cannot verify update", ex);
            return false;
        }
    }
}
