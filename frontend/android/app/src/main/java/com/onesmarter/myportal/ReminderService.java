package com.onesmarter.myportal;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public final class ReminderService extends MessagingService {
    static final String CHECK_IN = "com.onesmarter.myportal.REMINDER_IN";
    private static final int ID = 4102;

    @Override public void onMessageReceived(RemoteMessage message) {
        Map<String,String> data = message.getData();
        if (!WidgetShift.IN.equals(data.get("action"))) {
            super.onMessageReceived(message);
            return;
        }
        SharedPreferences p = AttendanceWidget.prefs(this);
        String account = p.getString("account", "");
        String now = AttendanceWidget.now();
        if (account.isEmpty() || !account.equals(data.get("user_id")) ||
                !now.substring(0,10).equals(data.get("day"))) return;
        Intent tap = new Intent(this, AttendanceWidget.class).setAction(CHECK_IN)
            .setData(reminderUri(account, now));
        String channel = data.get("channel");
        tap.putExtra("channel", channel);
        display(this, channel, data.get("title"), data.get("body"), p.contains("credential") ? tap : null);
        super.onMessageReceived(message);
    }

    static Uri reminderUri(String account, String time) {
        return new Uri.Builder().scheme("portal-reminder").authority("checkin")
            .appendPath(account).appendPath(time.substring(0,10)).build();
    }

    static void status(Context c, String channel, String text) {
        display(c, channel, "Check-in", text, null);
    }

    static void clear(Context c) {
        c.getSystemService(NotificationManager.class).cancel(ID);
    }

    private static void display(Context c, String channel, String title, String text, Intent tap) {
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        Intent open = new Intent(c, MainActivity.class).setAction(AttendanceWidget.OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        NotificationCompat.Builder notice = new NotificationCompat.Builder(c,channel)
            .setSmallIcon(R.drawable.portal_alert).setColor(c.getColor(R.color.portal_red))
            .setContentTitle(title).setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(c,ID,open,flags))
            .setAutoCancel(true).setPriority(NotificationCompat.PRIORITY_HIGH)
            .setTimeoutAfter(tap == null ? 60000 : 30*60*1000);
        if (tap != null) {
            PendingIntent action = PendingIntent.getBroadcast(c,ID,tap,flags);
            notice.addAction(new NotificationCompat.Action.Builder(R.drawable.portal_alert,"Check in",action)
                .setAuthenticationRequired(true).build());
        } else notice.setSilent(true);
        c.getSystemService(NotificationManager.class).notify(ID,notice.build());
    }
}
