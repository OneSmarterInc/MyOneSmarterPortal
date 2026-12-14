package com.onesmarter.myportal;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import java.lang.ref.WeakReference;

public final class AttendanceTile extends TileService {
    private static WeakReference<AttendanceTile> visible = new WeakReference<>(null);
    private Uri displayed;

    static void changed() {
        new Handler(Looper.getMainLooper()).post(() -> {
            AttendanceTile service = visible.get();
            if (service != null) service.draw();
        });
    }

    @Override public void onStartListening() {
        super.onStartListening();
        visible = new WeakReference<>(this);
        draw();
    }

    @Override public void onStopListening() {
        if (visible.get() == this) visible.clear();
        super.onStopListening();
    }

    private void draw() {
        Tile tile = getQsTile();
        if (tile == null) return;
        SharedPreferences prefs = AttendanceWidget.prefs(this);
        String now = AttendanceWidget.now();
        boolean signed = prefs.contains("credential");
        boolean busy = AttendanceWidget.busy();
        displayed = signed && !busy ? AttendanceWidget.target(prefs,now) : null;
        String action = AttendanceWidget.action(prefs,now);
        boolean undo = AttendanceWidget.undoable(prefs);
        boolean out = WidgetShift.OUT.equals(action);
        String label = !signed ? "OneSmarter" : busy ? "Syncing…" :
            undo ? "Undo" : out ? "Check out" : WidgetShift.IN.equals(action) ? "Check in" : "Refresh";
        String status = !signed ? "Staff sign-in required" : undo ? "Cancel checkout" : prefs.contains("error") ? "Sync needed" :
            now.startsWith(prefs.getString("day","-")) ? prefs.getString("title","Attendance") : "Attendance";
        tile.setLabel(label);
        tile.setContentDescription("OneSmarter " + label + ". " + status);
        if (Build.VERSION.SDK_INT >= 29) tile.setSubtitle(status);
        tile.setState(displayed == null ? Tile.STATE_UNAVAILABLE : out ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        tile.updateTile();
    }

    @Override public void onClick() {
        super.onClick();
        Uri expected = displayed;
        if (expected == null) return;
        Runnable submit = () -> {
            if (!isLocked() && expected.equals(AttendanceWidget.target(AttendanceWidget.prefs(this),AttendanceWidget.now()))) {
                sendBroadcast(new Intent(this,AttendanceWidget.class).setAction(AttendanceWidget.TAP).setData(expected));
            } else draw();
        };
        if (isLocked()) unlockAndRun(submit); else submit.run();
    }
}
