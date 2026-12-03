package com.patrick.termtrail;

import android.os.Environment;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * What the Android app itself keeps for her, cleared when the page clears its own (owner
 * 2026-12-02, decision 4(a) and the camera copies of area F): at sign-out, Reset account and Delete
 * account (client/src/deviceData.ts forgetCameraCopies, called by forgetThisDevice and signOut).
 *
 * {@code Capacitor.Plugins.AppDeviceData.forget()} deletes EVERY camera copy of a note photo in the
 * app's own Pictures folder (CameraCopies.java), whatever its age: they may carry where the photo
 * was taken, and the page already holds its own copy (the note draft) of any photo still in use.
 * Answers {@code { deleted }} (a count). Android-only; the page calls it only when it is there.
 */
@CapacitorPlugin(name = "AppDeviceData")
public class AppDeviceDataPlugin extends Plugin {

    @PluginMethod
    public void forget(PluginCall call) {
        File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        new Thread(() -> {
            JSObject result = new JSObject();
            result.put("deleted", CameraCopies.deleteAll(dir));
            call.resolve(result);
        }, "camera-copies-forget").start();
    }
}
