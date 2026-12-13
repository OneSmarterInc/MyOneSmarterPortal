package com.onesmarter.myportal;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.SystemClock;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public final class AttendanceWidget extends AppWidgetProvider {
    static final String OPEN = "com.onesmarter.myportal.OPEN_WIDGET";
    static final String TAP = "com.onesmarter.myportal.WIDGET_TAP";
    private static final ScheduledExecutorService pool = Executors.newScheduledThreadPool(2);
    private static Job current;
    private static long lastPunch;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("widget",Context.MODE_PRIVATE);
    }

    static synchronized String configure(Context c, boolean manager, String token, String account) {
        String session = UUID.randomUUID().toString();
        SharedPreferences.Editor edit = prefs(c).edit().clear().putBoolean("manager",manager);
        if (account != null) {
            edit.putString("account",account);
            if (account.equals(prefs(c).getString("account",null))) {
                SharedPreferences old = prefs(c);
                edit.putString("themes",old.getString("themes","{}"));
                for (int id : AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c,AttendanceWidget.class)))
                    edit.putInt("page"+id,old.getInt("page"+id,0));
                edit.putString("summary",old.getString("summary","{}")).putLong("fetched",old.getLong("fetched",0));
            }
        }
        if (manager) edit.putString("session",session);
        if (token != null && !token.isEmpty()) {
            try {
                edit.putString(manager ? "summaryCredential" : "credential",WidgetKey.seal(token)).putString("session",session);
            } catch (Exception e) {
                edit.putString("error","Unlock phone and reopen the app");
            }
        }
        edit.apply();
        lastPunch = 0;
        render(c);
        WidgetPages.refresh(c,null,AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c,AttendanceWidget.class)));
        return session;
    }

    static synchronized void schedule(Context c, String session, String themes) {
        SharedPreferences p = prefs(c);
        if (!session.equals(p.getString("session",null)) || themes.equals(p.getString("themes",""))) return;
        p.edit().putString("themes",themes).apply();
        render(c);
    }

    static synchronized void snapshot(Context c, String session, WidgetShift shift) {
        if (current != null || !session.equals(prefs(c).getString("session",""))) return;
        prefs(c).edit().putString("day",shift.day).putString("title",shift.title)
            .putString("detail",shift.detail).putString("action",shift.action).remove("error").apply();
        render(c);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context);
        WidgetPages.refresh(context, this, ids);
    }

    @Override public void onDeleted(Context c, int[] ids) {
        SharedPreferences.Editor editor = prefs(c).edit();
        for (int id : ids) editor.remove("page"+id);
        editor.apply();
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager manager, int id, Bundle options) {
        render(c);
    }

    static String now() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH",Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
        return fmt.format(new Date());
    }

    static String action(SharedPreferences p, String time) {
        if (p.contains("error") || Integer.parseInt(time.substring(11)) >= 21) return WidgetShift.REFRESH;
        if (!time.startsWith(p.getString("day","-"))) return WidgetShift.IN;
        return p.getString("action",WidgetShift.REFRESH);
    }

    static Uri target(SharedPreferences p, String time) {
        return new Uri.Builder().scheme("portal-widget").authority("attendance")
            .appendPath(p.getString("session","")).appendPath(time.substring(0,10))
            .appendPath(action(p,time)).build();
    }

    static synchronized void render(Context c) {
        SharedPreferences p = prefs(c);

        String time = now();
        // Pre-2.4 schedules could include a colleague's birthday.
        String schedule = p.contains("account") ? p.getString("themes","{}") : "{}";
        String day = time.substring(0,10);
        String festival = BrandIcon.festival(c,day);
        BrandIcon.update(c,festival);
        String theme = BrandIcon.widgetTheme(schedule,day,festival);
        String title, detail, label;
        PendingIntent button;
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        if (!p.contains("credential")) {
            boolean manager = p.getBoolean("manager",false);
            title = manager ? "Live workforce" : "My attendance";
            detail = manager ? "View today’s team attendance" : p.getString("error","Sign in to enable the widget");
            label = manager ? "Open" : "Sign in";
            Intent open = new Intent(c, MainActivity.class).setAction(OPEN)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            button = PendingIntent.getActivity(c,16,open,flags);
        } else {
            boolean today = time.startsWith(p.getString("day","-"));
            String next = action(p,time);
            label = WidgetShift.IN.equals(next) ? "Check in" : WidgetShift.OUT.equals(next) ? "Check out" : "Refresh";
            title = today ? p.getString("title","My attendance") : "My attendance";
            detail = today ? p.getString("detail","") : "Tap to verify today’s attendance";
            if (Integer.parseInt(time.substring(11)) >= 21 && !"Checked out".equals(title)) {
                title = "Shift closed";
                detail = "9 PM IST cutoff · Tap Refresh";
            }
            if (p.contains("error")) {
                title = "Sync needed";
                detail = p.getString("error","");
            }
            if (current != null && current.session.equals(p.getString("session",""))) {
                label = "Wait…";
                title = "Syncing attendance…";
                detail = "Waiting for the portal";
            }
            Intent event = new Intent(c,AttendanceWidget.class).setAction(TAP).setData(target(p,time));
            button = PendingIntent.getBroadcast(c,17,event,flags);
        }
        AttendanceTile.changed();
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        for (int id : manager.getAppWidgetIds(new ComponentName(c,AttendanceWidget.class))) {
            if (WidgetPages.show(c,manager,id,theme,day)) continue;
            Bundle options = manager.getAppWidgetOptions(id);
            int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 230);
            int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110);
            int layout = width < 226 ? R.layout.widget_compact :
                width >= 318 && height >= 136 ? R.layout.widget_large : R.layout.attendance_widget;
            RemoteViews view = new RemoteViews(c.getPackageName(), layout);
            int actionWidth = width - 16 - (layout == R.layout.widget_compact ? 0 :
                layout == R.layout.widget_large ? 116 : 80);
            WidgetTheme.apply(c,view,theme,actionWidth);
            WidgetPages.arrows(c,view,id);
            view.setTextViewText(R.id.widget_status,title);
            view.setTextViewText(R.id.widget_action,label);
            if (layout != R.layout.widget_compact) view.setTextViewText(R.id.widget_time,detail);
            else view.setContentDescription(R.id.widget_status,title + ". " + detail);
            // Clear the legacy whole-card shortcut when the launcher reuses its view.
            view.setOnClickPendingIntent(R.id.widget_root,p.contains("credential") ? null : button);
            view.setOnClickPendingIntent(R.id.widget_action,button);
            manager.updateAppWidget(id,view);
        }
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (WidgetPages.PAGE.equals(intent.getAction())) {
            WidgetPages.move(context,this,intent);
            return;
        }
        if (!TAP.equals(intent.getAction())) {
            super.onReceive(context,intent);
            return;
        }
        synchronized (AttendanceWidget.class) {
            Context c = context.getApplicationContext();
            SharedPreferences p = prefs(c);
            String time = now();
            if (current != null || !p.contains("credential") || !target(p,time).equals(intent.getData())) {
                render(c);
                return;
            }
            long elapsed = SystemClock.elapsedRealtime();
            if (lastPunch != 0 && elapsed-lastPunch < 3000) return;
            Job job = new Job(c,p,time,goAsync());
            current = job;
            render(c);
            pool.schedule(() -> job.finish(null,false), 8500, TimeUnit.MILLISECONDS);
            pool.execute(job);
        }
    }

    static synchronized boolean busy() { return current != null; }

    private static final class Job implements Runnable {
        final Context context;
        final String session, sealed, day, requested;
        final PendingResult result;
        final long started = SystemClock.elapsedRealtime();
        Job(Context c, SharedPreferences p, String time, PendingResult pending) {
            context = c;
            result = pending;
            session = p.getString("session","");
            sealed = p.getString("credential","");
            day = time.substring(0,10);
            requested = action(p,time);
        }
        boolean valid() {
            return session.equals(prefs(context).getString("session",null));
        }
        @Override public void run() {
            String token;
            try { token = WidgetKey.open(sealed); }
            catch (Exception e) { finish(null,true); return; }
            try {
                WidgetShift shift = WidgetApi.fetch(token,null);
                if (shift.accepts(day,requested)) {
                    synchronized (AttendanceWidget.class) {
                        if (current != this || !valid() || SystemClock.elapsedRealtime()-started > 5500) {
                            finish(null,false);
                            return;
                        }
                    }
                    shift = WidgetApi.fetch(token,requested);
                    if (valid()) Feedback.pulse(context, WidgetShift.OUT.equals(requested) ? "double" : "success");
                }
                finish(shift,false);
            } catch (WidgetApi.Expired e) { finish(null,true); }
            catch (Exception e) { finish(null,false); }
        }
        void finish(WidgetShift shift, boolean expired) {
            synchronized (AttendanceWidget.class) {
                if (current != this) return;
                current = null;
                try {
                    if (!valid()) { render(context); return; }
                    if (expired) {
                        prefs(context).edit().clear().putString("error","Session expired · Sign in again").apply();
                    } else if (shift == null) {
                        Feedback.pulse(context,"error");
                        prefs(context).edit().putString("error","Unconfirmed · Refresh to check").apply();
                    } else {
                        if (!WidgetShift.REFRESH.equals(requested)) lastPunch = SystemClock.elapsedRealtime();
                        snapshot(context,session,shift);
                        return;
                    }
                    render(context);
                } finally { result.finish(); }
            }
        }
    }
}
