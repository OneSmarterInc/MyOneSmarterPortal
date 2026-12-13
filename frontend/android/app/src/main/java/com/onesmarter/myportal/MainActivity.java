package com.onesmarter.myportal;

import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ImageView;
import android.view.Gravity;
import android.view.ViewGroup.LayoutParams;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean shortcut;
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(PortalDevice.class);
        shortcut = AttendanceWidget.OPEN.equals(getIntent().getAction());
        super.onCreate(state);
        Feedback.channels(this);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                handlePortalBack();
            }
        });
    }
    private boolean backPending;
    private Dialog exitDialog;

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
        exitDialog = decision("Exit MyOneSmarter?", "Your account will stay signed in. You can pick up where you left off.",
            "Stay", "Exit", this::finish);
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable surface(int color, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        return shape;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView label = new TextView(this);
        label.setText(value);
        label.setTextSize(size);
        label.setTextColor(color);
        if (bold) label.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        return label;
    }

    private Dialog decision(String title, String message, String cancel, String action, Runnable proceed) {
        Dialog dialog = new Dialog(this);
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
        boolean night = Feedback.prefs(this).getBoolean("dark",false);
        int ink = night ? Color.WHITE : 0xff172033;
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(surface(night ? 0xff1e293b : Color.WHITE,22));
        card.setPadding(dp(24),dp(24),dp(24),dp(24));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.portal_logo);
        card.addView(logo,dp(42),dp(42));
        TextView heading = text(title,20,ink,true);
        heading.setPadding(0,dp(16),0,dp(8));
        card.addView(heading);
        TextView body = text(message,15,night ? 0xffd4dde9 : 0xff475569,false);
        body.setLineSpacing(dp(3),1);
        body.setPadding(0,0,0,dp(24));
        card.addView(body);
        LinearLayout row = new LinearLayout(this);
        for (boolean primary : new boolean[]{false,true}) {
            TextView choice = text(primary ? action : cancel,15,primary ? Color.WHITE : ink,true);
            choice.setGravity(Gravity.CENTER);
            choice.setMinHeight(dp(48));
            choice.setPadding(dp(4),dp(8),dp(4),dp(8));
            choice.setBackground(surface(primary ? 0xffc7192d : night ? 0xff334155 : 0xffeff2f6,12));
            choice.setFocusable(true);
            choice.setOnClickListener(v -> {
                dialog.dismiss();
                if (primary) proceed.run();
            });
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0,LayoutParams.WRAP_CONTENT,1);
            if (primary) params.setMarginStart(dp(12));
            row.addView(choice,params);
        }
        card.addView(row);
        dialog.setContentView(card);
        dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        dialog.show();
        dialog.getWindow().setLayout(Math.min(dp(380),getResources().getDisplayMetrics().widthPixels-dp(32)),
            LayoutParams.WRAP_CONTENT);
        return dialog;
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
    private Dialog prompt;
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
        if (!Feedback.prefs(this).getBoolean("updates",true) || (exitDialog != null && exitDialog.isShowing())) return;
        prompt = decision("Update available", "MyOneSmarter " + release.name +
            " can download in the background. Android will ask before installing it.",
            "Not now", "Update", () -> PortalUpdate.worker.execute(() -> {
                try {
                    update.start(release);
                    runOnUiThread(() -> message("Downloading update. Check progress in notifications."));
                } catch (Exception ex) {
                    runOnUiThread(() -> message("Unable to start download. Try again when you reopen the app."));
                }
            }));
    }

    private void ready() {
        if (!active || isFinishing() || (prompt != null && prompt.isShowing())) return;
        getSystemService(android.app.NotificationManager.class).cancel(PortalUpdate.NOTICE);
        if (!Feedback.prefs(this).getBoolean("updates",true)) return;
        prompt = decision("Update ready", "MyOneSmarter " + update.state.getString("name", "") +
            " is ready to install." + (allowed() ? "" : " Android will ask for installation permission."),
            "Not now", "Install", this::install);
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
