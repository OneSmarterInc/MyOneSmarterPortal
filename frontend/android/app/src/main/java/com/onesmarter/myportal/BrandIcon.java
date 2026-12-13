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

    static void update(Context c, String schedule, String day) {
        try {
            JSONObject dates = new JSONObject(schedule);
            String key = dates.optString(day, "default").replace('-', '_');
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
            if (dates.keys().hasNext() && java.util.Collections.max(names(dates)).compareTo(day)>=0)
                alarms.setAndAllowWhileIdle(AlarmManager.RTC,next.getTimeInMillis(),action);
            else alarms.cancel(action);
        } catch (Exception e) {
            android.util.Log.w("Portal","Launcher theme unavailable",e);
        }
    }

    private static List<String> names(JSONObject dates) {
        List<String> keys = new java.util.ArrayList<>();
        java.util.Iterator<String> it = dates.keys();
        while (it.hasNext()) keys.add(it.next());
        return keys;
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
