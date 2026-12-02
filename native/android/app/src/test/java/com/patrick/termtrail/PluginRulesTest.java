package com.patrick.termtrail;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.TimeZone;
import org.junit.Test;

/**
 * The plugins' rules that need no phone: run with `./gradlew testDebugUnitTest` in native/android
 * (native/scripts/android-debug.sh runs it before every build).
 */
public class PluginRulesTest {

    private static final String HOME = "https://termtrail.com/";

    @Test
    public void signInOpensOnlyTheAppsOwnSite() {
        // What the login page asks for (client/src/screens/Login.tsx).
        assertTrue(AppSignInPlugin.isOwnSite("https://termtrail.com/api/auth/google?app=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG", HOME));
        assertTrue(AppSignInPlugin.isOwnSite("https://TermTrail.com/api/auth/google", HOME));
        assertTrue(AppSignInPlugin.isOwnSite("https://termtrail.com/", HOME));

        assertFalse(AppSignInPlugin.isOwnSite("http://termtrail.com/api/auth/google", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://evil.example/api/auth/google", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://termtrail.com.evil.example/", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://evil.example\\@termtrail.com/", HOME)); // android.net.Uri would say termtrail.com
        assertFalse(AppSignInPlugin.isOwnSite("https://evil.example@termtrail.com/", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://user:pw@termtrail.com/", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://termtrail.com:8443/", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://termtrail.com /", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("javascript:alert(1)", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("com.patrick.termtrail://signin?code=x", HOME));
        assertFalse(AppSignInPlugin.isOwnSite("", HOME));
        assertFalse(AppSignInPlugin.isOwnSite(null, HOME));
        assertFalse(AppSignInPlugin.isOwnSite("https://termtrail.com/", null));
        assertFalse(AppSignInPlugin.isOwnSite("https://termtrail.com/", "http://termtrail.com/"));

        // A site under a sub-path keeps the app inside it.
        String sub = "https://amsima.com/termtrail/";
        assertTrue(AppSignInPlugin.isOwnSite("https://amsima.com/termtrail/api/auth/google", sub));
        assertFalse(AppSignInPlugin.isOwnSite("https://amsima.com/other/", sub));
        assertFalse(AppSignInPlugin.isOwnSite("https://amsima.com/termtrail/../other/", sub));
        assertFalse(AppSignInPlugin.isOwnSite("https://amsima.com/termtrail/%2e%2e/other/", sub));
        assertFalse(AppSignInPlugin.isOwnSite("https://amsima.com/termtrail/%2E%2E/other/", sub));
        assertFalse(AppSignInPlugin.isOwnSite("https://amsima.com/termtrailer/", sub));
    }

    @Test
    public void busyTimesReadJavaScriptDates() {
        long expected = 1763226000000L; // 2025-11-15T17:00:00Z
        assertEquals(Long.valueOf(expected), AppCalendarPlugin.parseDate("2025-11-15T17:00:00.000Z"));
        assertEquals(Long.valueOf(expected), AppCalendarPlugin.parseDate("2025-11-15T17:00:00Z"));
        assertEquals(Long.valueOf(expected), AppCalendarPlugin.parseDate("2025-11-16T00:00:00+07:00"));
        assertNull(AppCalendarPlugin.parseDate("2025-11-15"));
        assertNull(AppCalendarPlugin.parseDate("yesterday"));
        assertNull(AppCalendarPlugin.parseDate(null));
        assertEquals("2025-11-15T17:00:00Z", AppCalendarPlugin.iso(expected));
    }

    @Test
    public void anAllDayEventIsHerOwnDay() {
        // Android keeps 16 Nov as 16 Nov 00:00 UTC; in Bangkok that day starts at 15 Nov 17:00 UTC.
        TimeZone bangkok = TimeZone.getTimeZone("Asia/Bangkok");
        long utcMidnight = AppCalendarPlugin.parseDate("2025-11-16T00:00:00Z");
        assertEquals("2025-11-15T17:00:00Z", AppCalendarPlugin.iso(AppCalendarPlugin.localMidnightOfUtcDate(utcMidnight, bangkok)));
        assertEquals("2025-11-16T00:00:00Z", AppCalendarPlugin.iso(AppCalendarPlugin.localMidnightOfUtcDate(utcMidnight, TimeZone.getTimeZone("UTC"))));
    }
}
