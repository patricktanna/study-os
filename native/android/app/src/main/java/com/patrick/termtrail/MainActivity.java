package com.patrick.termtrail;

import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.Environment;
import android.speech.SpeechRecognizer;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

/**
 * The app's one screen: Capacitor's web view showing the site (capacitor.config.json server.url),
 * plus the app's own plugins. The Android twin of the iOS app's MainViewController.
 *
 * What a plain Capacitor activity does not do, and this one does:
 *  - registers AppSignIn (Google sign-in in a Custom Tab), AppCalendar (busy times), AppDownload
 *    (saving the site's files, below) and, on a phone with a speech recognizer, AppDictation;
 *  - Back goes back in the web view's own history when it has any, else puts the app in the
 *    background (as Android does for an app opened from the home screen), so the page and anything
 *    half-written in it are still there when she comes back;
 *  - a file the site makes for her to save (the study plan's calendar file) is saved by the
 *    AppDownload plugin from a one-time address the page asked for, with NO cookie
 *    (AppDownloadPlugin.java, server/src/downloadLinks.ts): Android's download manager is another
 *    app and never gets her sign-in. The web view's own download listener refuses every download;
 *  - third-party cookies are off in the web view (Capacitor turns them on: see onCreate), and the
 *    web view sends Google no usage or diagnostic data (MetricsOptOut in AndroidManifest.xml);
 *  - the camera's copies of note photos in the app's own Pictures folder are deleted once they are
 *    a day old (CameraCopies.java);
 *  - the web view is told when the connection comes and goes. Android's web view does not notice
 *    by itself (navigator.onLine stays true in airplane mode), so without this the "cannot connect"
 *    page never retries by itself and the web app never shows that it is offline.
 */
public class MainActivity extends BridgeActivity {

    private ConnectivityManager.NetworkCallback networkCallback;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(AppSignInPlugin.class);
        registerPlugin(AppCalendarPlugin.class);
        registerPlugin(AppDownloadPlugin.class);
        registerPlugin(AppDeviceDataPlugin.class);
        if (SpeechRecognizer.isRecognitionAvailable(this)) registerPlugin(AppDictationPlugin.class);
        super.onCreate(savedInstanceState);
        // Capacitor's Cordova layer turns third-party cookies ON while it builds the bridge
        // (CapacitorCordovaCookieManager, made in Bridge.Builder.create, inside super.onCreate).
        // Nothing in the app needs them: Google sign-in runs in a Custom Tab with its own cookies,
        // and Google's map in the walking-directions sheet works with its key alone. Put back
        // Android's default, off, before the page can load anything from another site (the page
        // itself, first-party, is the only request that can already be under way).
        if (bridge != null) CookieManager.getInstance().setAcceptThirdPartyCookies(bridge.getWebView(), false);

        // The camera's copies of note photos, a day old or more (CameraCopies.java), away from the
        // main thread. Only here, at a fresh start: the page starts again too, so no copy is in use.
        new Thread(() -> CameraCopies.deleteStale(getExternalFilesDir(Environment.DIRECTORY_PICTURES), System.currentTimeMillis()), "camera-copies").start();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = bridge == null ? null : bridge.getWebView();
                if (web != null && web.canGoBack()) {
                    web.goBack();
                    return;
                }
                moveTaskToBack(true);
            }
        });

        if (bridge != null) {
            // Every file the site makes is saved through AppDownload from a one-time address. The web
            // view has already requested an address by the time this listener runs (so a one-time
            // address would be spent here), and the old way handed her sign-in cookie to the download
            // manager. A file the page makes itself (a note as a text file, a blob: address) cannot
            // be saved from the app yet either: say so.
            bridge.getWebView().setDownloadListener((url, userAgent, contentDisposition, mimeType, length) ->
                Toast.makeText(this, getString(R.string.download_unsupported, getString(R.string.app_name)), Toast.LENGTH_LONG).show()
            );
            followNetwork(bridge.getWebView());
        }
    }

    /** Online means a network Android has checked reaches the internet, not merely Wi-Fi joined. */
    private static boolean usable(NetworkCapabilities caps) {
        return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private void followNetwork(WebView web) {
        ConnectivityManager connectivity = getSystemService(ConnectivityManager.class);
        if (connectivity == null) return;
        web.setNetworkAvailable(usable(connectivity.getNetworkCapabilities(connectivity.getActiveNetwork())));
        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                boolean online = usable(caps);
                web.post(() -> web.setNetworkAvailable(online));
            }

            @Override
            public void onLost(Network network) {
                web.post(() -> web.setNetworkAvailable(false));
            }
        };
        connectivity.registerDefaultNetworkCallback(networkCallback);
    }

    @Override
    public void onDestroy() {
        ConnectivityManager connectivity = getSystemService(ConnectivityManager.class);
        if (connectivity != null && networkCallback != null) connectivity.unregisterNetworkCallback(networkCallback);
        networkCallback = null;
        super.onDestroy();
    }
}
