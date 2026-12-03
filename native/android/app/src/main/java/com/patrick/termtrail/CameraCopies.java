package com.patrick.termtrail;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * The camera's copies of note photos, deleted once they are a day old (owner 2026-12-02: "go with
 * yours" on area F's camera-copy question).
 *
 * When she takes a photo for a note, Capacitor's file chooser (BridgeWebChromeClient.createImageFile
 * in native/node_modules/@capacitor/android) has the camera app write it to
 * {@code JPEG_<date>_<time>_<random>.jpg} in the app's own Pictures folder, and never deletes it.
 * The photo may carry where it was taken. The page has its own copy (the note draft, in the web
 * view's storage) and the server stores a cleaned one, so this copy is not needed once the page
 * has read it.
 *
 * MainActivity calls this when the activity is created fresh: the page then starts again and uses
 * the draft's own copies, so nothing in use is deleted; a photo she has just taken is younger than
 * a day. And at sign-out, Reset and Delete account every copy goes, whatever its age
 * (AppDeviceDataPlugin.forget). Only that folder, only those names, only regular files.
 */
final class CameraCopies {

    static final long KEEP_MS = 24L * 60 * 60 * 1000;
    /**
     * Capacitor's name: "JPEG_" + a date and time formatted in the phone's locale (whose digits may
     * not be 0-9), "_", then File.createTempFile's random number (which may be negative), ".jpg".
     * So anything between the fixed start and end, with no path in it.
     */
    static final Pattern NAME = Pattern.compile("JPEG_[^/\\\\]+\\.jpg");

    private CameraCopies() {}

    /** The camera copies among these files that are more than a day old. */
    static List<File> stale(File[] files, long now) {
        List<File> out = new ArrayList<>();
        if (files == null) return out;
        for (File f : files) {
            if (f == null || !f.isFile()) continue;
            if (!NAME.matcher(f.getName()).matches()) continue;
            long modified = f.lastModified();
            // 0 means unknown: leave it (a file we cannot date is not known to be old).
            if (modified > 0 && now - modified > KEEP_MS) out.add(f);
        }
        return out;
    }

    /** Every camera copy among these files, whatever its age (sign-out, Reset, Delete: AppDeviceDataPlugin). */
    static List<File> all(File[] files) {
        List<File> out = new ArrayList<>();
        if (files == null) return out;
        for (File f : files) {
            if (f != null && f.isFile() && NAME.matcher(f.getName()).matches()) out.add(f);
        }
        return out;
    }

    /** Delete every camera copy in this folder (the app's own Pictures folder). Returns how many went. */
    static int deleteAll(File dir) {
        if (dir == null) return 0;
        int n = 0;
        for (File f : all(dir.listFiles())) if (f.delete()) n++;
        return n;
    }

    /** Delete the stale camera copies in this folder (the app's own Pictures folder). Returns how many went. */
    static int deleteStale(File dir, long now) {
        if (dir == null) return 0;
        int n = 0;
        for (File f : stale(dir.listFiles(), now)) if (f.delete()) n++;
        return n;
    }
}
