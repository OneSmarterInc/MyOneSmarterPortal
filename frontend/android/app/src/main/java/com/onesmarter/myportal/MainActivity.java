package com.onesmarter.myportal;

import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AlertDialog;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean shortcut;
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(PortalDevice.class);
        shortcut = AttendanceWidget.OPEN.equals(getIntent().getAction());
        super.onCreate(state);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                handlePortalBack();
            }
        });
    }
    private boolean backPending;
    private AlertDialog exitDialog;

    private void handlePortalBack() {
        if (backPending || !active || isFinishing()) return;
        if (bridge == null || bridge.getWebView() == null) {
            confirmExit();
            return;
        }
        backPending = true;
        // dispatchEvent returns false when the workspace consumed the press.
        bridge.getWebView().evaluateJavascript(
            "window.dispatchEvent(new Event('portalBack', {cancelable:true}))",
            result -> {
                backPending = false;
                if (!"false".equals(result)) confirmExit();
            });
    }

    private void confirmExit() {
        if (!active || isFinishing() || isDestroyed() ||
            (exitDialog != null && exitDialog.isShowing())) return;
        exitDialog = new AlertDialog.Builder(this)
            .setTitle("Exit MyOneSmarter?")
            .setMessage("Do you want to close the app?")
            .setNegativeButton("Stay", null)
            .setPositiveButton("Exit", (dialog, which) -> finish())
            .show();
    }

    boolean takeShortcut() {
        boolean open = shortcut;
        shortcut = false;
        return open;
    }

    private static java.lang.ref.WeakReference<MainActivity> foreground = new java.lang.ref.WeakReference<>(null);

    static void downloaded(long id) {
        new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
            MainActivity screen = foreground.get();
            if (screen != null && screen.active && screen.update.id() == id) screen.ready();
        });
    }

    private PortalUpdate update;
    private AlertDialog prompt;
    private boolean active, openingSettings;
    private int session;

    @Override public void onStart() {
        super.onStart();
        foreground = new java.lang.ref.WeakReference<>(this);
        active = true;
        int current = ++session;
        if (update == null) update = new PortalUpdate(this);
        if (openingSettings) {
            openingSettings = false;
            if (allowed()) install();
            else message("Update postponed. You can install it next time.");
            return;
        }
        PortalUpdate.worker.execute(() -> {
            try {
                if (update.id() >= 0) {
                    if (update.state.getInt("code", 0) <= update.installed()) update.clear();
                    else {
                        int status = update.status();
                        if (status == DownloadManager.STATUS_SUCCESSFUL && update.verify()) {
                            runOnUiThread(() -> { if (current == session) ready(); });
                            return;
                        }
                        if (status != DownloadManager.STATUS_FAILED &&
                            status != DownloadManager.STATUS_SUCCESSFUL) return;
                        update.clear();
                    }
                }
                PortalUpdate.Release latest = update.latest();
                if (latest != null && latest.code > update.installed())
                    runOnUiThread(() -> { if (current == session) offer(latest); });
            } catch (Exception ex) { Log.w(PortalUpdate.TAG, "Update check unavailable", ex); }
        });
    }

    @Override public void onStop() {
        if (foreground.get() == this) foreground.clear();
        active = false;
        ++session;
        if (prompt != null) prompt.dismiss();
        if (exitDialog != null) exitDialog.dismiss();
        super.onStop();
    }

    private void offer(PortalUpdate.Release release) {
        if (!active || isFinishing()) return;
        prompt = new AlertDialog.Builder(this)
            .setTitle("Update available")
            .setMessage("MyOneSmarter " + release.name + " is available. Download it in the background? Android will ask you to confirm installation.")
            .setNegativeButton("Remind later", null)
            .setPositiveButton("Update now", (dialog, which) -> PortalUpdate.worker.execute(() -> {
                try {
                    update.start(release);
                    runOnUiThread(() -> message("Downloading update. Check progress in notifications."));
                } catch (Exception ex) {
                    runOnUiThread(() -> message("Unable to start download. Try again when you reopen the app."));
                }
            })).show();
    }

    private void ready() {
        if (!active || isFinishing() || (prompt != null && prompt.isShowing())) return;
        getSystemService(android.app.NotificationManager.class).cancel(PortalUpdate.NOTICE);
        prompt = new AlertDialog.Builder(this)
            .setTitle("Update ready")
            .setMessage("MyOneSmarter " + update.state.getString("name", "") + " has downloaded." +
                (allowed() ? "" : " Android will ask you to allow installs from MyOneSmarter."))
            .setNegativeButton("Remind later", null)
            .setPositiveButton("Install now", (dialog, which) -> install()).show();
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
    }

    private void install() {
        try {
            if (!allowed()) {
                openingSettings = true;
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())));
                return;
            }
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", update.apk);
            startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (Exception ex) {
            openingSettings = false;
            message("Could not open the installer. Check your device settings.");
        }
    }

    @Override public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (AttendanceWidget.OPEN.equals(intent.getAction())) {
            shortcut = true;
            if (bridge != null) bridge.triggerWindowJSEvent("portalShortcut");
        }
        if (active && update != null && UpdateReceiver.READY.equals(intent.getAction())) checkReady();
    }

    private void checkReady() {
        PortalUpdate.worker.execute(() -> {
            if (update.verify()) runOnUiThread(this::ready);
        });
    }

    private void message(String text) {
        if (active) Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }
}
