package com.onesmarter.myportal;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.UUID;

@CapacitorPlugin(name="PortalDevice")
public class PortalDevice extends Plugin {
    @PluginMethod public void info(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences("installation", Context.MODE_PRIVATE);
        String id = prefs.getString("id", null);
        if (id == null) {
            id = UUID.randomUUID().toString();
            prefs.edit().putString("id", id).apply();
        }
        try {
            PackageInfo pkg = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            JSObject data = new JSObject();
            data.put("installation", id);
            data.put("version", pkg.versionName);
            data.put("code", androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(pkg));
            call.resolve(data);
        } catch (Exception e) { call.reject("Could not read app version."); }
    }

    @PluginMethod public void widget(PluginCall call) {
        String session = call.getString("session");
        if (session == null) {
            String id = AttendanceWidget.configure(getContext(), call.getBoolean("manager",false),
                call.getString("token"));
            JSObject response = new JSObject();
            response.put("session", id);
            call.resolve(response);
        } else {
            AttendanceWidget.snapshot(getContext(),session,new WidgetShift(call.getString("now"),
                call.getString("start"),call.getString("end"),call.getString("approval")));
            call.resolve();
        }
    }

    @PluginMethod public void takeShortcut(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject result = new JSObject();
            result.put("open", ((MainActivity)getActivity()).takeShortcut());
            call.resolve(result);
        });
    }
}
