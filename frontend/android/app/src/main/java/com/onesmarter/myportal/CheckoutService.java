package com.onesmarter.myportal;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.PersistableBundle;

// Android may reclaim the widget process as soon as onReceive returns.
public final class CheckoutService extends JobService {
    private static final int ID = 4183;

    static boolean enqueue(Context c, String id) {
        PersistableBundle args = new PersistableBundle();
        args.putString("id",id);
        JobInfo job = new JobInfo.Builder(ID,new ComponentName(c,CheckoutService.class))
            .setMinimumLatency(10000).setOverrideDeadline(12000).setExtras(args).build();
        return c.getSystemService(JobScheduler.class).schedule(job)==JobScheduler.RESULT_SUCCESS;
    }

    @Override public boolean onStartJob(JobParameters params) {
        return AttendanceWidget.sendCheckout(getApplicationContext(),params.getExtras().getString("id"),
            () -> jobFinished(params,false));
    }

    @Override public boolean onStopJob(JobParameters params) { return false; }
}
