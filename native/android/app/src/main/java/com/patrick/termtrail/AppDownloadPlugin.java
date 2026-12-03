package com.patrick.termtrail;

import android.app.DownloadManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.regex.Pattern;

/**
 * Saving a file the site makes (the study plan's calendar file) without handing her sign-in to
 * another app (owner 2026-12-02, decision 4(m)). Android-only: the iPhone app has no counterpart,
 * and the page offers this only when the plugin is there (client/src/appDownload.ts).
 *
 * Android's download manager is a separate app. Before this, the app gave it the web view's
 * cookies, her 30-day sign-in, to fetch the file. Now the page asks the server for a one-time
 * address (one file, once, for two minutes: server/src/downloadLinks.ts) and calls
 * {@code Capacitor.Plugins.AppDownload.save({ url, name })}; this hands the download manager that
 * address and NOTHING else: no cookie, no header. It answers {@code { name, where }}, where is
 * "downloads" (the shared Downloads folder, Android 10 and later) or "app" (the app's own folder,
 * before Android 10, which would need a storage permission for Downloads), or an error with code
 * BAD_URL, BAD_NAME or FAILED.
 *
 * The web view itself must never fetch the address (it would spend it): MainActivity's download
 * listener refuses every download.
 */
@CapacitorPlugin(name = "AppDownload")
public class AppDownloadPlugin extends Plugin {

    /** A one-time token: 32 random bytes, base64url (server/src/downloadLinks.ts). */
    static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_-]{43}");
    /** A plain file name we chose on the server: never a path, never a dot file. */
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,75}\\.ics");

    /**
     * Is this one of the app's own one-time download addresses, {@code <server.url>api/dl/<token>}
     * and nothing more? Read with java.net.URI (never android.net.Uri, which reads
     * "https://evil.example\@termtrail.com/" as termtrail.com; see AppSignInPlugin.isOwnSite).
     * Plain http only when the app itself shows a local copy on this phone's localhost (a debug
     * build made with android-debug.sh --server http://localhost:…): the download manager is
     * another app, so the app's own ban on plain http does not cover it.
     */
    static boolean isOneTimeDownload(String text, String homeText) {
        if (text == null || homeText == null) return false;
        // No user name, no backslash, no encoded characters, no query, no fragment.
        if (text.contains("@") || text.contains("\\") || text.contains("%") || text.contains("?") || text.contains("#")) return false;
        URI url, home;
        try {
            url = new URI(text);
            home = new URI(homeText);
        } catch (URISyntaxException e) {
            return false;
        }
        String scheme = url.getScheme(), homeScheme = home.getScheme();
        if (scheme == null || homeScheme == null || !scheme.equalsIgnoreCase(homeScheme)) return false;
        String host = url.getHost(), homeHost = home.getHost();
        if (host == null || homeHost == null || !host.equalsIgnoreCase(homeHost)) return false;
        boolean https = "https".equalsIgnoreCase(scheme);
        boolean loopback = "http".equalsIgnoreCase(scheme) && ("localhost".equalsIgnoreCase(homeHost) || "127.0.0.1".equals(homeHost));
        if (!https && !loopback) return false;
        if (url.getPort() != home.getPort() || url.getRawUserInfo() != null) return false;
        if (url.getRawQuery() != null || url.getRawFragment() != null) return false;
        String base = home.getRawPath() == null || home.getRawPath().isEmpty() ? "/" : home.getRawPath();
        if (!base.endsWith("/")) base += "/";
        String rawPath = url.getRawPath();
        String prefix = base + "api/dl/";
        if (rawPath == null || !rawPath.startsWith(prefix)) return false;
        return TOKEN.matcher(rawPath.substring(prefix.length())).matches();
    }

    /** The name to save under, or null when it is not one of ours. */
    static String safeFileName(String name) {
        if (name == null || name.contains("..") || !NAME.matcher(name).matches()) return null;
        return name;
    }

    /** The file's type, from its name (a new kind of file adds its type here). */
    static String typeOf(String name) {
        return "text/calendar";
    }

    @PluginMethod
    public void save(PluginCall call) {
        String url = call.getString("url");
        if (!isOneTimeDownload(url, getBridge().getServerUrl())) {
            call.reject("Not a one-time download address of this app's site.", "BAD_URL");
            return;
        }
        String name = safeFileName(call.getString("name"));
        if (name == null) {
            call.reject("Not a file name the app saves.", "BAD_NAME");
            return;
        }
        DownloadManager manager = getContext().getSystemService(DownloadManager.class);
        if (manager == null) {
            call.reject("No download manager.", "FAILED");
            return;
        }
        // No Cookie, no other header: the address is the only key, and it works once.
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setMimeType(typeOf(name));
        request.setTitle(name);
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        String where;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                where = "downloads";
            } else {
                // Before Android 10 the shared Downloads folder needs a storage permission the app does not ask for.
                request.setDestinationInExternalFilesDir(getContext(), Environment.DIRECTORY_DOWNLOADS, name);
                where = "app";
            }
            manager.enqueue(request);
        } catch (RuntimeException e) {
            // The download manager switched off, or no storage to save to.
            call.reject("The download manager refused the file.", "FAILED");
            return;
        }
        JSObject result = new JSObject();
        result.put("name", name);
        result.put("where", where);
        call.resolve(result);
    }
}
