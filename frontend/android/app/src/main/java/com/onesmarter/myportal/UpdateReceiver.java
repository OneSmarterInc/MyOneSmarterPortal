package com.onesmarter.myportal;

import android.app.*;
import android.content.*;
import android.util.Log;
import androidx.core.app.NotificationCompat;

public class UpdateReceiver extends BroadcastReceiver {
    static final String READY = "com.onesmarter.myportal.UPDATE_READY";

    @Override public void onReceive(Context context, Intent intent) {
        if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
        long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
        if (id < 0) return;
        PendingResult result = goAsync();
        PortalUpdate.worker.execute(() -> {
            try {
                PortalUpdate update = new PortalUpdate(context);
                if (id != update.id()) return;
                int status = update.status();
                if (status != DownloadManager.STATUS_SUCCESSFUL && status != DownloadManager.STATUS_FAILED) return;
                boolean ok = update.verify();
                if (!ok) update.clear();
                if (!Feedback.prefs(context).getBoolean("updates",true)) return;
                Feedback.pulse(context,ok ? "success" : "error");
                NotificationManager manager = context.getSystemService(NotificationManager.class);
                if (android.os.Build.VERSION.SDK_INT >= 26)
                    manager.createNotificationChannel(new NotificationChannel("updates",
                        "App updates", NotificationManager.IMPORTANCE_DEFAULT));
                Intent open = new Intent(context, MainActivity.class).setAction(READY);
                PendingIntent click = PendingIntent.getActivity(context, PortalUpdate.NOTICE, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                manager.notify(PortalUpdate.NOTICE, new NotificationCompat.Builder(context, "updates")
                    .setSmallIcon(R.drawable.portal_alert)
                    .setContentTitle(ok ? "MyOneSmarter update ready" : "Update failed")
                    .setContentText(ok ? "Tap to install the update" : "Reopen MyOneSmarter to try again")
                    .setAutoCancel(true).setContentIntent(click).build());
                if (ok) MainActivity.downloaded(id);
            } catch (Exception ex) { Log.w(PortalUpdate.TAG, "Update notification unavailable", ex); }
            finally { result.finish(); }
        });
    }
}
