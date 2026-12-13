package com.onesmarter.myportal;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetPages {
    static final String PAGE = "com.onesmarter.myportal.WIDGET_PAGE";
    private static final String[] KEYS = {"", "leave", "holidays", "birthdays"};
    private static final String[] LABELS = {"Attendance", "Leave balance", "Holidays", "Birthdays"};
    private static volatile String loading;

    static int step(int from, int direction) {
        return (from + direction + KEYS.length) % KEYS.length;
    }

    private static PendingIntent change(Context c, int id, int direction) {
        Intent event = new Intent(c, AttendanceWidget.class).setAction(PAGE)
            .setData(Uri.parse("portal-widget://pages/" + id + "/" + direction))
            .putExtra("id", id).putExtra("direction", direction);
        return PendingIntent.getBroadcast(c, 23, event, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void arrows(Context c, RemoteViews view, int id) {
        view.setOnClickPendingIntent(R.id.widget_previous, change(c,id,-1));
        view.setOnClickPendingIntent(R.id.widget_next, change(c,id,1));
    }

    static void move(Context c, AttendanceWidget receiver, Intent event) {
        int id = event.getIntExtra("id", -1);
        if (id < 0) return;
        if (!AttendanceWidget.prefs(c).contains("session")) return;
        SharedPreferences prefs = AttendanceWidget.prefs(c);
        if (event.getIntExtra("direction",0) != 0) Feedback.pulse(c,"tick");
        int next = step(prefs.getInt("page"+id,0), event.getIntExtra("direction",0));
        prefs.edit().putInt("page"+id,next).apply();
        AttendanceWidget.render(c);
        refresh(c,receiver,new int[]{id});
    }

    static boolean show(Context c, AppWidgetManager manager, int id, String theme, String day) {
        SharedPreferences p = AttendanceWidget.prefs(c);
        int page = p.getInt("page"+id,0);
        if (page == 0 || !p.contains("session")) return false;
        RemoteViews view = new RemoteViews(c.getPackageName(), R.layout.widget_summary);
        WidgetTheme.apply(c,view,theme,0);
        arrows(c,view,id);
        String first = p.getString("summaryError","Tap to load");
        String second = "Tap to refresh";
        try {
            JSONObject data = new JSONObject(p.getString("summary","{}"));
            long age = System.currentTimeMillis()-p.getLong("fetched",0);
            if (day.equals(data.optString("day")) && age >= 0 && age < 3600000L) {
                JSONArray rows = data.getJSONArray(KEYS[page]);
                first = rows.getString(0);
                second = rows.optString(1,second);
            }
        } catch (Exception ignored) { first = "Tap to retry"; }
        view.setTextViewText(R.id.widget_brand,LABELS[page]);
        view.setTextViewText(R.id.widget_status,first);
        view.setTextViewText(R.id.widget_time,second);
        view.setOnClickPendingIntent(R.id.widget_root,change(c,id,0));
        manager.updateAppWidget(id,view);
        return true;
    }

    static void refresh(Context context, AttendanceWidget receiver, int[] ids) {
        Context c = context.getApplicationContext();
        SharedPreferences p = AttendanceWidget.prefs(c);
        String session = p.getString("session",null);
        boolean visible = false;
        for (int id : ids) if (p.getInt("page"+id,0) != 0) visible = true;
        if (!visible || session == null || session.equals(loading)) return;
        String sealed = p.getString("credential",p.getString("summaryCredential",""));
        loading = session;
        BroadcastReceiver.PendingResult pending = receiver == null ? null : receiver.goAsync();
        new Thread(() -> {
            SharedPreferences.Editor update = p.edit();
            try {
                JSONObject data = WidgetApi.summary(WidgetKey.open(sealed));
                update.putString("summary",data.toString()).putLong("fetched",System.currentTimeMillis())
                    .remove("summaryError");
            } catch (WidgetApi.Expired e) {
                update.remove("summary").putString("summaryError","Sign in again");
            } catch (Exception e) {
                update.remove("summary").putString("summaryError","Could not sync");
            } finally {
                try {
                    synchronized (AttendanceWidget.class) {
                        if (session.equals(loading)) loading = null;
                        if (session.equals(p.getString("session",null))) {
                            update.apply();
                            AttendanceWidget.render(c);
                        }
                    }
                } finally { if (pending != null) pending.finish(); }
            }
        }, "portal-summary").start();
    }
}
