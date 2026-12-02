package com.patrick.termtrail;

import android.app.DownloadManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.speech.SpeechRecognizer;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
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
 *  - registers AppSignIn (Google sign-in in a Custom Tab), AppCalendar (busy times) and, on a
 *    phone with a speech recognizer, AppDictation;
 *  - Back goes back in the web view's own history when it has any, else puts the app in the
 *    background (as Android does for an app opened from the home screen), so the page and anything
 *    half-written in it are still there when she comes back;
 *  - a file the site sends to be saved (the study plan's calendar file) is saved by Android's
 *    download manager into Downloads, with the web view's session so a signed-in file arrives;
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
        if (SpeechRecognizer.isRecognitionAvailable(this)) registerPlugin(AppDictationPlugin.class);
        super.onCreate(savedInstanceState);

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
            bridge.getWebView().setDownloadListener((url, userAgent, contentDisposition, mimeType, length) ->
                download(url, userAgent, contentDisposition, mimeType)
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

    private void download(String url, String userAgent, String contentDisposition, String mimeType) {
        Uri uri = Uri.parse(url);
        String home = bridge.getServerUrl();
        Uri site = home == null ? null : Uri.parse(home);
        // Only the app's own site (https in every real build), with its session. A file the page
        // makes itself (a note as a text file: a blob: address) cannot be handed to the download manager.
        boolean ownSite = site != null && uri.getScheme() != null && uri.getScheme().equalsIgnoreCase(site.getScheme())
            && uri.getHost() != null && uri.getHost().equalsIgnoreCase(site.getHost()) && uri.getPort() == site.getPort();
        if (!ownSite) {
            Toast.makeText(this, getString(R.string.download_unsupported, getString(R.string.app_name)), Toast.LENGTH_LONG).show();
            return;
        }
        String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
        DownloadManager.Request request = new DownloadManager.Request(uri);
        String cookies = CookieManager.getInstance().getCookie(url);
        if (cookies != null) request.addRequestHeader("Cookie", cookies);
        request.addRequestHeader("User-Agent", userAgent);
        request.setMimeType(mimeType);
        request.setTitle(name);
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
        } else {
            // Before Android 10 the shared Downloads folder needs a storage permission the app does not ask for.
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name);
        }
        DownloadManager manager = getSystemService(DownloadManager.class);
        if (manager == null) return;
        manager.enqueue(request);
        Toast.makeText(this, getString(R.string.download_started, name), Toast.LENGTH_SHORT).show();
    }
}
