package com.madrasat.abdelrahman;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lightweight Capacitor native plugin exposing Android Screen Pinning
 * (startLockTask / stopLockTask) for Child Exit Lock ("قفل خروج الطفل").
 */
@CapacitorPlugin(name = "KioskLock")
public class KioskLockPlugin extends Plugin {

    private boolean isCurrentlyPinned(Activity activity) {
        if (activity == null) return false;
        ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
        if (am == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
        }
        return am.isInLockTaskMode();
    }

    @PluginMethod
    public void enableKioskPinning(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            JSObject ret = new JSObject();
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    if (!isCurrentlyPinned(activity)) {
                        activity.startLockTask();
                    }
                    ret.put("pinned", true);
                    ret.put("supported", true);
                } else {
                    ret.put("pinned", false);
                    ret.put("supported", false);
                }
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("pinned", false);
                ret.put("supported", true);
                ret.put("error", e.getMessage());
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void disableKioskPinning(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            JSObject ret = new JSObject();
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    if (isCurrentlyPinned(activity)) {
                        activity.stopLockTask();
                    }
                }
                ret.put("pinned", false);
                ret.put("supported", true);
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("pinned", false);
                ret.put("supported", true);
                ret.put("error", e.getMessage());
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Activity activity = getActivity();
        JSObject ret = new JSObject();
        ret.put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP);
        ret.put("pinned", isCurrentlyPinned(activity));
        call.resolve(ret);
    }
}
