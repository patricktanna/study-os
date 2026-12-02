package com.patrick.termtrail;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/**
 * Signing in with Google from the Android app: the iOS app's AppSignIn.swift, on Android.
 *
 * Google refuses a sign-in inside an app's web view. This opens the site's sign-in address in a
 * Custom Tab (the phone's own browser, usually Chrome, with its cookies: someone already signed in
 * to Google there only taps their account) and hands the page back the address the tab returned
 * to. That address carries a one-time code, which the page exchanges for its own session
 * (server/src/appSignIn.ts); the code is bound to a verifier only the page knows.
 *
 * The page calls {@code Capacitor.Plugins.AppSignIn.start({ url })} and gets {@code { url }} back,
 * or an error with code CANCELLED (she closed the tab), BAD_URL or FAILED.
 *
 * Two limits, the same as on iOS, because the page in the web view comes from a server:
 *  - the tab only opens an https address under the app's own site (server.url);
 *  - only the app's own scheme, its application id, comes back ({@code <applicationId>://signin?…},
 *    the intent filter in AndroidManifest.xml), and only while a sign-in is waiting.
 */
@CapacitorPlugin(name = "AppSignIn")
public class AppSignInPlugin extends Plugin {

    /** The host of the return address: {@code com.patrick.termtrail://signin?code=…}. */
    static final String RETURN_HOST = "signin";

    private PluginCall pending;
    /** The app went to the background after the tab opened: coming back without the address means she closed it. */
    private boolean leftForTab;
    private final Handler main = new Handler(Looper.getMainLooper());

    /**
     * Is this an address of the app's own site? Read with java.net.URI, which refuses what a
     * browser would read differently (a backslash, a space), never with android.net.Uri, which
     * accepts "https://evil.example\@termtrail.com/" and calls its host termtrail.com.
     */
    static boolean isOwnSite(String text, String homeText) {
        if (text == null || homeText == null) return false;
        if (text.contains("@") || text.contains("\\")) return false;
        URI url, home;
        try {
            url = new URI(text);
            home = new URI(homeText);
        } catch (URISyntaxException e) {
            return false;
        }
        if (!"https".equalsIgnoreCase(url.getScheme()) || !"https".equalsIgnoreCase(home.getScheme())) return false;
        String host = url.getHost(), homeHost = home.getHost();
        if (host == null || homeHost == null || !host.equalsIgnoreCase(homeHost)) return false;
        if (url.getPort() != home.getPort() || url.getRawUserInfo() != null) return false;
        // No "/../" that would climb out of the app's own part of the site, spelt out or encoded.
        String rawPath = url.getRawPath() == null ? "" : url.getRawPath();
        if (rawPath.contains("..") || text.toLowerCase(Locale.ROOT).contains("%2e")) return false;
        String base = home.getRawPath() == null || home.getRawPath().isEmpty() ? "/" : home.getRawPath();
        if (!base.endsWith("/")) base += "/";
        return rawPath.startsWith(base);
    }

    /** Is this the app's own return address, {@code <applicationId>://signin?…}? */
    static boolean isReturn(Uri data, String applicationId) {
        return data != null && applicationId.equalsIgnoreCase(data.getScheme()) && RETURN_HOST.equals(data.getHost());
    }

    @PluginMethod
    public void start(PluginCall call) {
        String text = call.getString("url");
        if (!isOwnSite(text, getBridge().getServerUrl())) {
            call.reject("Not an address of this app's site.", "BAD_URL");
            return;
        }
        main.post(() -> {
            // A second tap replaces the first, as on iOS.
            finish(null, "CANCELLED", "Cancelled.");
            pending = call;
            leftForTab = false;
            CustomTabsIntent tab = new CustomTabsIntent.Builder()
                .setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder().setToolbarColor(0xFF4F46E5).build())
                .setShowTitle(true)
                .setShareState(CustomTabsIntent.SHARE_STATE_OFF)
                .build();
            try {
                tab.launchUrl(getActivity(), Uri.parse(text));
            } catch (ActivityNotFoundException e) {
                finish(null, "FAILED", "There is no browser to sign in with.");
            }
        });
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri data = intent.getData();
        if (!isReturn(data, getContext().getPackageName())) return;
        // Nothing waiting: a stray or replayed link does nothing.
        finish(data.toString(), null, null);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (pending != null) leftForTab = true;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // The return address arrives (onNewIntent) before the app resumes. Still waiting once it has
        // resumed means she closed the tab or switched back without signing in.
        if (pending == null || !leftForTab) return;
        PluginCall waiting = pending;
        main.postDelayed(() -> {
            if (pending == waiting) finish(null, "CANCELLED", "Cancelled.");
        }, 300);
    }

    private void finish(String url, String code, String message) {
        PluginCall call = pending;
        pending = null;
        leftForTab = false;
        if (call == null) return;
        if (url != null) {
            JSObject result = new JSObject();
            result.put("url", url);
            call.resolve(result);
        } else {
            call.reject(message, code);
        }
    }
}
