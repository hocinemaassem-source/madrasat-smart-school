package com.madrasat.abdelrahman;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lightweight Capacitor native plugin exposing:
 * - Android Screen Pinning (startLockTask / stopLockTask) for Child Exit Lock
 * - External system browser launch (openExternalUrl) for Force Update downloads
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

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String url = call.getString("url");
        Activity activity = getActivity();
        if (url == null || url.trim().isEmpty() || activity == null) {
            call.reject("Invalid URL or Activity");
            return;
        }

        activity.runOnUiThread(() -> {
            JSObject ret = new JSObject();
            try {
                // Release screen pinning first so the external browser can open freely
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && isCurrentlyPinned(activity)) {
                    activity.stopLockTask();
                }
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                ret.put("opened", true);
                call.resolve(ret);
            } catch (Exception e) {
                ret.put("opened", false);
                ret.put("error", e.getMessage());
                call.resolve(ret);
            }
        });
    }
}
