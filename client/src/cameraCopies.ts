/**
 * The Android app's own copies of photos taken with the camera for notes (they may carry where they
 * were taken): all deleted, whatever their age, by the app's AppDeviceData plugin
 * (native/android/.../AppDeviceDataPlugin.java). Called at sign-out (signOut.ts) and by
 * forgetThisDevice (Reset and Delete account, deviceData.ts). Nothing to do in a browser or the
 * iPhone app. Pure (no React): the server's tests import signOut.ts.
 */
type AppDeviceDataPlugin = { forget: () => Promise<{ deleted: number }> };

/** Never throws. */
export async function forgetCameraCopies(): Promise<void> {
  try {
    const plugin = (globalThis as { Capacitor?: { Plugins?: { AppDeviceData?: AppDeviceDataPlugin } } }).Capacitor?.Plugins?.AppDeviceData;
    if (plugin?.forget) await plugin.forget();
  } catch { /* an older app without it: the day-old clean-up at its next start still runs */ }
}
