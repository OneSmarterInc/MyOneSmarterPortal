package com.onesmarter.myportal;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;

final class Feedback {
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("feedback", Context.MODE_PRIVATE);
    }

    static void pulse(Context c, String kind) {
        if (!prefs(c).getBoolean("haptics", true)) return;
        try {
            if (Settings.System.getInt(c.getContentResolver(), Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 0) return;
            Vibrator motor = c.getSystemService(Vibrator.class);
            if (motor == null || !motor.hasVibrator()) return;
            long[] pattern;
            switch (kind) {
                case "double": pattern = new long[]{0,22,60,22}; break;
                case "error": pattern = new long[]{0,50,75,35}; break;
                case "firm": pattern = new long[]{0,40}; break;
                case "success": pattern = new long[]{0,25}; break;
                default: pattern = new long[]{0,12};
            }
            if (Build.VERSION.SDK_INT >= 26) motor.vibrate(VibrationEffect.createWaveform(pattern,-1));
            else motor.vibrate(pattern,-1);
        } catch (RuntimeException ignored) { /* Device policy can disable vibrations. */ }
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        for (String kind : new String[]{"silent","sound","vibrate"}) {
            NotificationChannel ch = new NotificationChannel("portal_"+kind,
                "Portal · "+kind, kind.equals("silent") ? NotificationManager.IMPORTANCE_LOW : NotificationManager.IMPORTANCE_HIGH);
            if (!kind.equals("sound")) ch.setSound(null,null);
            ch.enableVibration(kind.equals("vibrate"));
            manager.createNotificationChannel(ch);
        }
    }
}
