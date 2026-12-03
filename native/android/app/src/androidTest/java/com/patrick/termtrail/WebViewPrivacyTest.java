package com.patrick.termtrail;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * The web view's privacy settings in the app as built (owner 2026-12-02, decision 4(g)), on an
 * emulator or phone: what the source checks in server/test/androidWebView.test.ts cannot see, such
 * as a library's manifest or a Capacitor version that turns third-party cookies back on later.
 *
 * Run it on a build pointed at a LOCAL copy of the site, never the live one:
 * `./gradlew connectedDebugAndroidTest -PlocalServer` in native/android, with an emulator running
 * (docs/ANDROID_APP.md). Run it before every Play release.
 */
@RunWith(AndroidJUnit4.class)
public class WebViewPrivacyTest {

    @Test
    public void theMergedManifestOptsOutOfWebViewMetrics() throws PackageManager.NameNotFoundException {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        ApplicationInfo info = context.getPackageManager().getApplicationInfo(context.getPackageName(), PackageManager.GET_META_DATA);
        assertNotNull(info.metaData);
        assertTrue(info.metaData.getBoolean("android.webkit.WebView.MetricsOptOut", false));
        assertEquals(0, info.flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
    }

    @Test
    public void theAppsWebViewRefusesThirdPartyCookiesAndMixedContent() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            AtomicReference<Boolean> thirdParty = new AtomicReference<>();
            AtomicReference<Integer> mixed = new AtomicReference<>();
            scenario.onActivity((activity) -> {
                WebView web = activity.getBridge().getWebView();
                thirdParty.set(CookieManager.getInstance().acceptThirdPartyCookies(web));
                mixed.set(web.getSettings().getMixedContentMode());
            });
            assertFalse(thirdParty.get());
            assertEquals(Integer.valueOf(WebSettings.MIXED_CONTENT_NEVER_ALLOW), mixed.get());
            // ...and still after the app comes back to the front (a later Capacitor could turn them on again).
            scenario.moveToState(androidx.lifecycle.Lifecycle.State.CREATED);
            scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED);
            scenario.onActivity((activity) -> thirdParty.set(CookieManager.getInstance().acceptThirdPartyCookies(activity.getBridge().getWebView())));
            assertFalse(thirdParty.get());
        }
    }
}
