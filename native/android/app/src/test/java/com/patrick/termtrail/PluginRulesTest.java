package com.patrick.termtrail;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.List;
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

    /** A one-time token as the server makes them: 43 base64url characters (server/src/downloadLinks.ts). */
    private static final String T = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";

    @Test
    public void downloadsOnlyTheSitesOneTimeAddresses() {
        assertEquals(43, T.length());
        assertTrue(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T, HOME));
        assertTrue(AppDownloadPlugin.isOneTimeDownload("https://TermTrail.com/api/dl/" + T, HOME));
        assertTrue(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/-_" + T.substring(2), HOME));
        // Under a sub-path, and a debug build showing a local copy on the phone's own localhost.
        assertTrue(AppDownloadPlugin.isOneTimeDownload("https://amsima.com/termtrail/api/dl/" + T, "https://amsima.com/termtrail/"));
        assertTrue(AppDownloadPlugin.isOneTimeDownload("https://amsima.com/termtrail/api/dl/" + T, "https://amsima.com/termtrail"));
        assertTrue(AppDownloadPlugin.isOneTimeDownload("http://localhost:5461/api/dl/" + T, "http://localhost:5461/"));
        assertTrue(AppDownloadPlugin.isOneTimeDownload("http://127.0.0.1:5461/api/dl/" + T, "http://127.0.0.1:5461/"));

        // Anything that would carry her session, or reach somewhere else, or is not exactly a token.
        assertFalse(AppDownloadPlugin.isOneTimeDownload("http://termtrail.com/api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/studyplan/ics", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T + "?x=1", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T + "#x", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T.substring(1), HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T + "x", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T + "/", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T.substring(1) + "=", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://evil.example/api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com.evil.example/api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://evil.example\\@termtrail.com/api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://evil.example@termtrail.com/api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com:8443/api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/x/../api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/%41" + T.substring(1), HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com /api/dl/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://amsima.com/api/dl/" + T, "https://amsima.com/termtrail/"));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("http://localhost:5461/api/dl/" + T, "https://localhost:5461/"));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("http://10.0.2.2:5461/api/dl/" + T, "http://10.0.2.2:5461/"));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("blob:https://termtrail.com/" + T, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("javascript:alert(1)", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("", HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload(null, HOME));
        assertFalse(AppDownloadPlugin.isOneTimeDownload("https://termtrail.com/api/dl/" + T, null));
    }

    @Test
    public void savesOnlyUnderTheServersOwnNames() {
        assertEquals("studyos-plan.ics", AppDownloadPlugin.safeFileName("studyos-plan.ics"));
        assertNull(AppDownloadPlugin.safeFileName("../x.ics"));
        assertNull(AppDownloadPlugin.safeFileName("a/b.ics"));
        assertNull(AppDownloadPlugin.safeFileName(".ics"));
        assertNull(AppDownloadPlugin.safeFileName(".hidden.ics"));
        assertNull(AppDownloadPlugin.safeFileName("a..ics"));
        assertNull(AppDownloadPlugin.safeFileName("plan.ics.exe"));
        assertNull(AppDownloadPlugin.safeFileName("plan.apk"));
        assertNull(AppDownloadPlugin.safeFileName("แผน.ics"));
        assertNull(AppDownloadPlugin.safeFileName(new String(new char[80]).replace('\0', 'a') + ".ics"));
        assertNull(AppDownloadPlugin.safeFileName(""));
        assertNull(AppDownloadPlugin.safeFileName(null));
        assertEquals("text/calendar", AppDownloadPlugin.typeOf("studyos-plan.ics"));
    }

    @Test
    public void cameraCopiesGoOnlyWhenADayOld() throws IOException {
        File dir = Files.createTempDirectory("camera-copies").toFile();
        long now = 1_800_000_000_000L, day = CameraCopies.KEEP_MS;
        File old = touch(dir, "JPEG_20261201_101500_8123456789.jpg", now - day - 60_000);
        File negative = touch(dir, "JPEG_20261201_101500_-12345.jpg", now - 2 * day);
        File thaiDigits = touch(dir, "JPEG_\u0e52\u0e55\u0e56\u0e59_\u0e51\u0e50_77.jpg", now - 3 * day);
        File fresh = touch(dir, "JPEG_20261202_090000_42.jpg", now - day + 60_000);
        File otherName = touch(dir, "note.jpg", now - 5 * day);
        File otherKind = touch(dir, "JPEG_20261201_101500_1.png", now - 5 * day);
        File folder = new File(dir, "JPEG_folder.jpg");
        assertTrue(folder.mkdir());
        assertTrue(folder.setLastModified(now - 5 * day));

        List<File> stale = CameraCopies.stale(dir.listFiles(), now);
        assertEquals(3, stale.size());
        assertTrue(stale.contains(old));
        assertTrue(stale.contains(negative));
        assertTrue(stale.contains(thaiDigits));
        assertTrue(CameraCopies.stale(null, now).isEmpty());

        assertEquals(3, CameraCopies.deleteStale(dir, now));
        assertFalse(old.exists());
        assertFalse(negative.exists());
        assertFalse(thaiDigits.exists());
        assertTrue(fresh.exists());
        assertTrue(otherName.exists());
        assertTrue(otherKind.exists());
        assertTrue(folder.isDirectory());
        assertEquals(0, CameraCopies.deleteStale(null, now));
        assertEquals(0, CameraCopies.deleteStale(new File(dir, "missing"), now));
    }

    @Test
    public void allCameraCopiesGoAtSignOutResetAndDelete() throws IOException {
        File dir = Files.createTempDirectory("camera-copies-all").toFile();
        long now = 1_800_000_000_000L;
        File justTaken = touch(dir, "JPEG_20261202_090000_42.jpg", now);
        File old = touch(dir, "JPEG_20261201_101500_8123456789.jpg", now - 3 * CameraCopies.KEEP_MS);
        File otherName = touch(dir, "note.jpg", now);
        File folder = new File(dir, "JPEG_folder.jpg");
        assertTrue(folder.mkdir());
        assertEquals(2, CameraCopies.deleteAll(dir));
        assertFalse(justTaken.exists());
        assertFalse(old.exists());
        assertTrue(otherName.exists());
        assertTrue(folder.isDirectory());
        assertEquals(0, CameraCopies.deleteAll(null));
        assertTrue(CameraCopies.all(null).isEmpty());
    }

    private static File touch(File dir, String name, long modified) throws IOException {
        File f = new File(dir, name);
        assertTrue(f.createNewFile());
        assertTrue(f.setLastModified(modified));
        return f;
    }
}
