package com.patrick.termtrail;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

/**
 * Busy times from the calendars on the phone (Google, Exchange, Samsung or any other account the
 * phone's calendar shows), so the term preview can show when she is already busy: the iOS app's
 * AppCalendar.swift, on Android, read through Android's CalendarContract.
 *
 * Only start and end times leave this file: never an event's title, place, notes or people. An
 * event marked "free" is left out (Google Calendar marks an all-day event free unless she changes
 * it); a cancelled event and an invitation she declined are left out. The page calls
 *   Capacitor.Plugins.AppCalendar.status()            -> { status: "granted" | "denied" | "notDetermined" }
 *   Capacitor.Plugins.AppCalendar.request()           -> { granted }   (the system's own permission prompt)
 *   Capacitor.Plugins.AppCalendar.busy({ from, to })  -> { blocks: [{ start, end }] }   (ISO 8601, UTC)
 * Nothing is stored here; the page does not send the times to the server either.
 */
@CapacitorPlugin(name = "AppCalendar", permissions = { @Permission(strings = { Manifest.permission.READ_CALENDAR }, alias = "calendar") })
public class AppCalendarPlugin extends Plugin {

    private static final long DAY_MS = 24L * 3600 * 1000;
    /** The longest range one call may ask for, as on iOS. */
    private static final long MAX_RANGE_MS = 62L * DAY_MS;
    /** Google's "Birthdays" calendar, which Android lists like any other. */
    private static final String GOOGLE_BIRTHDAYS = "#contacts@group.v.calendar.google.com";

    /** "denied" only once Android will not ask again; before that the page may ask. */
    private String statusName() {
        PermissionState state = getPermissionState("calendar");
        if (state == PermissionState.GRANTED) return "granted";
        if (state == PermissionState.DENIED) return "denied";
        return "notDetermined";
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("status", statusName());
        call.resolve(result);
    }

    @PluginMethod
    public void request(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) {
            answered(call);
            return;
        }
        requestPermissionForAlias("calendar", call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", getPermissionState("calendar") == PermissionState.GRANTED);
        call.resolve(result);
    }

    /** "2026-11-15T17:00:00.000Z" (JavaScript's toISOString) or without the milliseconds. */
    static Long parseDate(String text) {
        if (text == null) return null;
        for (String pattern : new String[] { "yyyy-MM-dd'T'HH:mm:ss.SSSX", "yyyy-MM-dd'T'HH:mm:ssX" }) {
            SimpleDateFormat format = new SimpleDateFormat(pattern, Locale.US);
            format.setLenient(false);
            try {
                return format.parse(text).getTime();
            } catch (ParseException e) {
                // try the next pattern
            }
        }
        return null;
    }

    static String iso(long ms) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(ms);
    }

    /**
     * Android keeps an all-day event as midnight to midnight in UTC. She means her own days: the
     * same dates from midnight where the phone is.
     */
    static long localMidnightOfUtcDate(long utcMs, TimeZone local) {
        Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US);
        utc.setTimeInMillis(utcMs);
        Calendar day = Calendar.getInstance(local, Locale.US);
        day.clear();
        day.set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH), 0, 0, 0);
        return day.getTimeInMillis();
    }

    /**
     * The calendars to read: every one except Google's Birthdays and her own Termtrail feed
     * (server/src/calendarFeed.ts names it after the app, "Termtrail · …"): those are her classes,
     * not her busy time. Android has no event address to check, as iOS does, so the name decides.
     */
    private Set<Long> calendarsToSkip(ContentResolver resolver) {
        Set<Long> skip = new HashSet<>();
        String appName = getContext().getString(R.string.app_name);
        String[] columns = { CalendarContract.Calendars._ID, CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, CalendarContract.Calendars.OWNER_ACCOUNT };
        try (Cursor c = resolver.query(CalendarContract.Calendars.CONTENT_URI, columns, null, null, null)) {
            if (c == null) return skip;
            while (c.moveToNext()) {
                String name = c.getString(1), owner = c.getString(2);
                if ((name != null && !appName.isEmpty() && name.startsWith(appName)) || (owner != null && owner.endsWith(GOOGLE_BIRTHDAYS))) {
                    skip.add(c.getLong(0));
                }
            }
        }
        return skip;
    }

    @PluginMethod
    public void busy(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            call.reject("not allowed", "NOT_ALLOWED");
            return;
        }
        Long from = parseDate(call.getString("from")), to = parseDate(call.getString("to"));
        if (from == null || to == null || to <= from || to - from > MAX_RANGE_MS) {
            call.reject("bad range", "BAD_RANGE");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        Set<Long> skip;
        try {
            skip = calendarsToSkip(resolver);
        } catch (SecurityException e) {
            call.reject("not allowed", "NOT_ALLOWED");
            return;
        }
        // A day wider on each side: all-day events are stored in UTC and moved to her days below.
        Uri.Builder range = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(range, from - DAY_MS);
        ContentUris.appendId(range, to + DAY_MS);
        String[] columns = {
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
            CalendarContract.Instances.AVAILABILITY,
            CalendarContract.Instances.STATUS,
            CalendarContract.Instances.SELF_ATTENDEE_STATUS,
            CalendarContract.Instances.CALENDAR_ID,
        };
        TimeZone local = TimeZone.getDefault();
        JSArray blocks = new JSArray();
        try (Cursor c = resolver.query(range.build(), columns, null, null, null)) {
            while (c != null && c.moveToNext()) {
                if (skip.contains(c.getLong(6))) continue;
                // Not busy: a cancelled event, an invitation she declined, time marked free.
                if (!c.isNull(4) && c.getInt(4) == CalendarContract.Events.STATUS_CANCELED) continue;
                if (!c.isNull(5) && c.getInt(5) == CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED) continue;
                if (!c.isNull(3) && c.getInt(3) == CalendarContract.Events.AVAILABILITY_FREE) continue;
                long start = c.getLong(0), end = c.getLong(1);
                if (c.getInt(2) == 1) {
                    start = localMidnightOfUtcDate(start, local);
                    end = localMidnightOfUtcDate(end, local);
                }
                if (end <= start || end <= from || start >= to) continue;
                JSObject block = new JSObject();
                block.put("start", iso(start));
                block.put("end", iso(end));
                blocks.put(block);
            }
        } catch (SecurityException e) {
            call.reject("not allowed", "NOT_ALLOWED");
            return;
        }
        JSObject result = new JSObject();
        result.put("blocks", blocks);
        call.resolve(result);
    }
}
