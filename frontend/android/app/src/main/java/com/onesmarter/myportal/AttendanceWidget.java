package com.onesmarter.myportal;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public final class AttendanceWidget extends AppWidgetProvider {
    static final String OPEN = "com.onesmarter.myportal.OPEN_WIDGET";

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context);
    }

    static void render(Context context) {
        SharedPreferences snapshot = context.getSharedPreferences("widget", Context.MODE_PRIVATE);
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.attendance_widget);
        SimpleDateFormat date = new SimpleDateFormat("yyyy-MM-dd HH", Locale.US);
        date.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
        String now = date.format(new Date());
        boolean manager = snapshot.getBoolean("manager", false);
        boolean sameDay = now.substring(0,10).equals(snapshot.getString("day",""));
        String title = "My attendance", detail = "Sign in to view your shift", action = "Open";
        if (manager) {
            title = "Live workforce";
            detail = "View today’s team attendance";
        } else if (sameDay) {
            title = snapshot.getString("title", title);
            detail = snapshot.getString("detail", detail);
            action = snapshot.getString("action", action);
            if (Integer.parseInt(now.substring(11)) >= 21 && !"Open".equals(action)) {
                title = "Shift closed";
                detail = "Open to sync today’s attendance";
                action = "Open";
            }
        } else if (snapshot.contains("day")) {
            detail = "Tap to refresh today’s attendance";
        }
        view.setTextViewText(R.id.widget_status, title);
        view.setTextViewText(R.id.widget_action, action + "  ›");
        view.setTextViewText(R.id.widget_time, detail);
        Intent open = new Intent(context, MainActivity.class).setAction(OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        view.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 16, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        AppWidgetManager.getInstance(context).updateAppWidget(new ComponentName(context, AttendanceWidget.class), view);
    }
}
