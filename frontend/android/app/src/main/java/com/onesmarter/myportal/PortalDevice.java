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
    @PluginMethod public void feedback(PluginCall call) {
        Context c = getContext();
        if (call.getString("kind") != null) {
            Feedback.pulse(c, call.getString("kind"));
        } else {
            Feedback.prefs(c).edit()
                .putBoolean("dark",call.getBoolean("dark",false))
                .putBoolean("updates",call.getBoolean("updates",true))
                .putBoolean("haptics",call.getBoolean("haptics",true)).apply();
        }
        call.resolve();
    }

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
                call.getString("token"),call.getString("account"));
            JSObject response = new JSObject();
            response.put("session", id);
            call.resolve(response);
        } else if (call.getString("themes") != null) {
            AttendanceWidget.schedule(getContext(),session,call.getString("themes"));
            call.resolve();
        } else {
            AttendanceWidget.snapshot(getContext(),session,new WidgetShift(call.getString("now"),
                call.getString("start"),call.getString("end"),call.getString("approval")));
            call.resolve();
        }
    }

    @PluginMethod public void savedAccount(PluginCall call) {
        String id = call.getString("id", "");
        if (!id.matches("[0-9]+")) { call.reject("Invalid account"); return; }
        SharedPreferences saved = getContext().getSharedPreferences("saved_accounts", Context.MODE_PRIVATE);
        JSObject result = new JSObject();
        try {
            if (call.getBoolean("remove",false)) {
                saved.edit().remove(id).apply();
            } else if (call.getString("token") != null) {
                saved.edit().putString(id,WidgetKey.seal(call.getString("token"))).apply();
            } else if (saved.contains(id)) {
                result.put("token",WidgetKey.open(saved.getString(id,"")));
            }
            call.resolve(result);
        } catch (Exception e) { call.reject("Unlock the device and try again."); }
    }

    @PluginMethod public void takeShortcut(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject result = new JSObject();
            result.put("open", ((MainActivity)getActivity()).takeShortcut());
            call.resolve(result);
        });
    }
}
