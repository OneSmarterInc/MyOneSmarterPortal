package com.onesmarter.myportal;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;
import org.json.JSONObject;

public final class BrandIcon extends BroadcastReceiver {
    private static final List<String> NAMES = Arrays.asList(
        "default",
        "achievement",
        "anniversary",
        "birthday",
        "christmas",
        "diwali",
        "general",
        "gratitude",
        "halloween",
        "holi",
        "independence",
        "navratri",
        "new_year",
        "onam",
        "republic",
        "welcome");

    @Override public void onReceive(Context context, Intent intent) {
        AttendanceWidget.render(context);
    }

    private static JSONObject calendar;

    static String widgetTheme(String schedule, String day, String festival) {
        try {
            String personal = new JSONObject(schedule).optString(day, "");
            switch (personal) {
                case "birthday": case "achievement": case "anniversary":
                case "gratitude": case "welcome": return personal;
            }
        } catch (org.json.JSONException ignored) {
            // A stale schedule must not affect the calendar.
        }
        return festival;
    }

    static String festival(Context c, String day) {
        try {
            if (calendar == null) {
                try (java.util.Scanner in = new java.util.Scanner(c.getResources()
                        .openRawResource(R.raw.festivals), "UTF-8")) {
                    calendar = new JSONObject(in.useDelimiter("\\A").next());
                }
            }
            java.text.SimpleDateFormat iso = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));
            long start = iso.parse(day).getTime();
            for (int i=0; i<=20; i++) {
                String date = iso.format(new java.util.Date(start + i*86400000L));
                String key = calendar.optString(date, calendar.optString(date.substring(5),""));
                if (!key.isEmpty()) return key;
            }
        } catch (Exception e) {
            android.util.Log.w("Portal","Calendar unavailable",e);
        }
        return "default";
    }

    static void update(Context c, String theme) {
        try {
            String key = theme.replace('-', '_');
            if (!NAMES.contains(key)) key = "default";
            PackageManager pm = c.getPackageManager();
            // Enable the new entry before retiring the old one. Never disable MainActivity.
            set(pm,c,key,true);
            for (String name : NAMES) if (!key.equals(name)) set(pm,c,name,false);

            AlarmManager alarms = (AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
            PendingIntent action = PendingIntent.getBroadcast(c,24,new Intent(c,BrandIcon.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Calendar next = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
            next.add(Calendar.DAY_OF_MONTH,1);
            next.set(Calendar.HOUR_OF_DAY,0);
            next.set(Calendar.MINUTE,0);
            next.set(Calendar.SECOND,0);
            next.set(Calendar.MILLISECOND,0);
            alarms.setAndAllowWhileIdle(AlarmManager.RTC,next.getTimeInMillis(),action);
        } catch (Exception e) {
            android.util.Log.w("Portal","Launcher theme unavailable",e);
        }
    }

    private static void set(PackageManager pm, Context c, String name, boolean enabled) {
        ComponentName component = new ComponentName(c,c.getPackageName()+".Launch_"+name);
        int state = pm.getComponentEnabledSetting(component);
        boolean active = state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
            ? name.equals("default") : state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
        if (active != enabled) pm.setComponentEnabledSetting(component,
            enabled ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED :
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,PackageManager.DONT_KILL_APP);
    }
}
