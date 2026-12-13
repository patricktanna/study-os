import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useRef, useState } from "react";
import { LanguageProvider, useT } from "./i18n.tsx";
import { getJSON, postJSON, reloadIfOtherPolicy, NOTICE_REQUIRED, SIGNED_OUT } from "./api.ts";
import { setDraftOwner } from "./noteDraft.ts";
import { setBusyOwner } from "./busyTimes.ts";
import { forgetOfflineCopy, setOfflineOwner } from "./offlineCopy.ts";
import { withBase } from "./base.ts";
import { ConfirmDialog, LayoutContext, Loading, ThemeProvider, ThemeToggle, useOnline, type Layout } from "./components/ui.tsx";
import { unsavedReason } from "./unsaved.ts";
import { syncPush } from "./push.ts";
import { addSharedToDraft, offerUpload, requestNoteForm, sortShared, takeShared, takeSharedFiles } from "./shareIntake.ts";
import { SubscriptionProvider } from "./components/SubscriptionGate.tsx";
import { AiConsentProvider } from "./components/AiConsent.tsx";
import { AndroidBetaPrompt } from "./components/AndroidBetaPrompt.tsx";
import Icon from "./components/Icon.tsx";
import Logo from "./components/Logo.tsx";
import Login from "./screens/Login.tsx";
import PrivacyNotice from "./components/PrivacyNotice.tsx";
import PolicyBanner from "./components/PolicyBanner.tsx";
import AppUpdatePrompt from "./components/AppUpdatePrompt.tsx";
import { JUST_ONBOARDED } from "./components/TermCourses.tsx";
import { AccountContext, AccountMenu } from "./components/Account.tsx";
import { type TourMode } from "./components/TermieTour.tsx";
import { FIRST_TOUR_PENDING_KEY, tourAnnouncedKey, tourSeenKey } from "./tourScripts.ts";
import { SpotProvider, useSpot } from "./components/spot/SpotContext.tsx";
import { SpotHeaderPill, SpotToast } from "./components/spot/SpotChrome.tsx";

// Heavy decorative scenery + Spot pet + pouch + interactive tour chunks are lazy-loaded
// so login, first paint, and idle sessions pay zero initial bundle cost.
const TermieTour = lazy(() => import("./components/TermieTour.tsx"));
const SceneryBackdrop = lazy(() => import("./components/SceneryBackdrop.tsx").then((m) => ({ default: m.SceneryBackdrop })));
const SpotPetOverlay = lazy(() => import("./components/spot/SpotPetOverlay.tsx").then((m) => ({ default: m.SpotPetOverlay })));
const SpotPouchDrawer = lazy(() => import("./components/spot/SpotPouchDrawer.tsx").then((m) => ({ default: m.SpotPouchDrawer })));

const Onboarding = lazy(() => import("./screens/Onboarding.tsx"));
const Settings = lazy(() => import("./screens/Settings.tsx"));
import { SECTIONS, destination, sectionOf, pageNamed, NAVIGATE_EVENT, OPEN_SETTINGS_EVENT, type DestId, type SectionId } from "./destinations.tsx";
import { useReminderAlerts } from "./reminderAlerts.ts";
import { setDone, REMINDERS_CHANGED } from "./components/Reminders.tsx";
import { CourseChip } from "./components/CourseTitle.tsx";
import { formatTime } from "./format.ts";
import { clearLectureLink, readLectureLink, rememberLectureLink } from "./lectureLink.ts";
import { affectsCurrentCourses, usePlanningChanged } from "./planningChanges.ts";

/** What the main area shows: one of the pages, or Settings. */
type Tab = DestId | "settings";

/**
 * Which frame the app wears. Chosen by HEIGHT as well as width, so a phone on
 * its side does not get a wide sidebar on a 375px-tall screen:
 * - "sidebar": at least 1024 wide and 500 tall — full sidebar with every screen;
 * - "rail":    tablets upright, and any short landscape screen — slim icon rail;
 * - "phone":   everything else — top bar and bottom tabs.
 */
const SIDEBAR_QUERY = "(min-width: 1024px) and (min-height: 500px)";
const RAIL_QUERY = "(min-width: 768px), (min-width: 560px) and (max-height: 500px)";
// Kept at module level so the media-query objects (and their listeners) live as
// long as the page does.
const layoutQueries = [window.matchMedia(SIDEBAR_QUERY), window.matchMedia(RAIL_QUERY)];
const readLayout = (): Layout => (layoutQueries[0].matches ? "sidebar" : layoutQueries[1].matches ? "rail" : "phone");
function useLayout(): Layout {
  const [layout, setLayout] = useState<Layout>(readLayout);
  useEffect(() => {
    const onChange = () => setLayout(readLayout());
    layoutQueries.forEach((q) => q.addEventListener("change", onChange));
    // Belt and braces: resizing or turning the device always re-checks.
    window.addEventListener("resize", onChange);
    window.addEventListener("orientationchange", onChange);
    onChange();
    return () => {
      layoutQueries.forEach((q) => q.removeEventListener("change", onChange));
      window.removeEventListener("resize", onChange);
      window.removeEventListener("orientationchange", onChange);
    };
  }, []);
  return layout;
}

/**
 * Pull down from the top of a screen to load it again. Only a touch that starts
 * with the page at the very top, moves mostly downwards, and is not inside
 * something with its own scrolling or drawing (a sheet, the hour grid, the
 * drawing pad, a text field) counts. Returns how far the page is pulled (0–1+)
 * and whether a refresh has just been asked for, for the indicator.
 */
const PULL_AT = 64;
function usePullToRefresh(onRefresh: () => void) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  useEffect(() => {
    let from: { x: number; y: number } | null = null;
    let pulled = 0;
    const blocked = (target: EventTarget | null) => {
      for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
        if (el.matches("canvas, input, textarea, select, [role=dialog], [role=alertdialog], .timegrid-scroll, [data-annotation-surface=summary], .lecture-tray-reader")) return true;
        if (el.scrollTop > 0) return true;
      }
      return false;
    };
    const onStart = (e: TouchEvent) => {
      from = e.touches.length === 1 && window.scrollY <= 0 && !blocked(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      pulled = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!from) return;
      const dy = e.touches[0].clientY - from.y;
      const dx = e.touches[0].clientX - from.x;
      if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0) { from = dy <= 0 ? from : null; pulled = 0; setPull(0); return; }
      pulled = Math.min(110, dy * 0.5); // the page resists: half the finger's travel
      setPull(pulled);
    };
    const onEnd = () => {
      if (from && pulled >= PULL_AT) {
        setRefreshing(true);
        refresh.current();
        window.setTimeout(() => setRefreshing(false), 700);
      }
      from = null;
      pulled = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);
  return { pull, refreshing };
}

const StatsOwnerContext = createContext(false);

const ACTIVE_TAB_KEY = "studyos.activeTab";
function readSavedTab(): Tab {
  try {
    const saved = sessionStorage.getItem(ACTIVE_TAB_KEY);
    if (saved === "settings") return "settings";
    return pageNamed(saved) ?? "today";
  } catch {
    return "today";
  }
}

function Shell() {
  const canViewStats = useContext(StatsOwnerContext);
  const currentUser = useContext(AccountContext);
  const { state: spotState, pouchOpen, dismissedForSession } = useSpot();
  const { t, lang } = useT();
  const [tab, setTab] = useState<Tab>(() => (readLectureLink() ? "library" : readSavedTab()));
  const [tourMode, setTourMode] = useState<TourMode | null>(null);
  // Defer decorative scenery + Spot pet chunks until after first paint / browser idle
  const [idleReady, setIdleReady] = useState(false);
  const [petChunkMounted, setPetChunkMounted] = useState(false);
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(() => setIdleReady(true), { timeout: 450 });
      return () => win.cancelIdleCallback?.(id);
    }
    const tmr = window.setTimeout(() => setIdleReady(true), 180);
    return () => window.clearTimeout(tmr);
  }, []);
  const shouldMountPet =
    idleReady &&
    Boolean(spotState?.available) &&
    (petChunkMounted || (spotState!.enabled && !dismissedForSession) || tab === "settings");
  useEffect(() => {
    if (shouldMountPet && !petChunkMounted) setPetChunkMounted(true);
  }, [shouldMountPet, petChunkMounted]);
  // Remember the active screen in this tab so hitting browser Refresh stays on the exact same page.
  useEffect(() => {
    try { sessionStorage.setItem(ACTIVE_TAB_KEY, tab); } catch { /* storage blocked */ }
  }, [tab]);
  // The library reads the same target on its first render, before this effect consumes the link.
  useEffect(clearLectureLink, []);
  // The page each section was last left on: coming back to a section returns there.
  const [last, setLast] = useState<Partial<Record<SectionId, DestId>>>({});

  const alerts = useReminderAlerts();
  const layout = useLayout();
  const online = useOnline();

  // The university's key dates (e-Testing registration, …) as reminders in her own list, in the
  // language she reads the app in (server/src/universityReminders.ts). Asked on start, when the
  // language changes, and after course/exam/retake edits; screens reload if anything changed.
  const syncUniversityReminders = useCallback(() => {
    postJSON<{ changed: number }>("/api/reminders/university", { lang })
      .then((r) => { if (r.changed > 0) window.dispatchEvent(new Event(REMINDERS_CHANGED)); })
      .catch(() => { /* offline: asked again next time */ });
  }, [lang]);
  useEffect(() => { syncUniversityReminders(); }, [syncUniversityReminders]);
  usePlanningChanged((change) => {
    if (!change.external && affectsCurrentCourses(change)) syncUniversityReminders();
  });

  // Screens can ask to open another screen (see navigateTo / openSettings in destinations.tsx).
  const pendingSettingsSection = useRef<string | null>(null);
  useEffect(() => {
    // (an unknown screen name is ignored rather than opening nothing and breaking the page)
    const onNavigate = (e: Event) => {
      const id = pageNamed((e as CustomEvent).detail);
      if (id) open(id);
    };
    const onOpenSettings = (e: Event) => {
      const section = (e as CustomEvent<string | undefined>).detail;
      pendingSettingsSection.current = typeof section === "string" ? section : null;
      open("settings");
      if (tabRef.current === "settings" && pendingSettingsSection.current) {
        const target = pendingSettingsSection.current;
        pendingSettingsSection.current = null;
        requestAnimationFrame(() => document.getElementById(`settings-${target}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }
    };
    window.addEventListener(NAVIGATE_EVENT, onNavigate);
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpenSettings);
    return () => {
      window.removeEventListener(NAVIGATE_EVENT, onNavigate);
      window.removeEventListener(OPEN_SETTINGS_EVENT, onOpenSettings);
    };
  }, []);
  useEffect(() => {
    if (tab !== "settings" || !pendingSettingsSection.current) return;
    const target = pendingSettingsSection.current;
    pendingSettingsSection.current = null;
    requestAnimationFrame(() => document.getElementById(`settings-${target}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [tab]);

  const section = tab === "settings" ? null : sectionOf(tab);
  const Screen = tab === "settings" ? Settings : destination(tab).Screen;
  useEffect(() => { if (section && tab !== "settings") setLast((l) => (l[section.id] === tab ? l : { ...l, [section.id]: tab })); }, [tab, section]);
  // Opening a section goes back to the page it was left on; tapping the section you are in goes to its first page.
  const openSection = (id: SectionId) => {
    const s = SECTIONS.find((x) => x.id === id)!;
    open(section?.id === id ? s.pages[0] : last[id] ?? s.pages[0]);
  };

  // Keep this device's closed-app notifications tied to the account signed in now.
  // (again when the language changes: the closed-app notifications are worded in it)
  useEffect(() => { void syncPush(); }, [lang]);

  // Something was shared into StudyOS from another app: start a note with it.
  useEffect(() => {
    const shared = takeShared();
    if (!shared) return;
    void (async () => {
      const { photos, documents } = sortShared(shared.files ? await takeSharedFiles() : []);
      const forNote = !!(shared.title || shared.text || shared.url || photos.length);
      // Text, links and photos start a note (kept as its draft either way).
      if (forNote) await addSharedToDraft(shared, photos);
      if (documents.length > 0) {
        // A document goes to the Library, which asks which course it is for.
        offerUpload(documents[0]);
        setTab("library");
      } else if (forNote) {
        requestNoteForm();
        setTab("notes");
      }
      setReloads((n) => n + 1); // if that screen is already open, show the form now
    })();
  }, []);

  // Pull down to reload the screen's data. Not while leaving would lose work.
  const [reloads, setReloads] = useState(0);
  const puller = usePullToRefresh(() => { if (!unsavedReason()) setReloads((n) => n + 1); });

  // Leaving a screen that holds work which cannot be kept: ask first.
  const [leaving, setLeaving] = useState<{ to: Tab; reason: string } | null>(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  function open(id: Tab) {
    const reason = id === tabRef.current ? null : unsavedReason();
    if (reason) setLeaving({ to: id, reason });
    else setTab(id);
  }
  // The same question when the page itself is being closed or reloaded.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!unsavedReason()) return;
      e.preventDefault();
      e.returnValue = ""; // older browsers need this to show their prompt
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // First sign-in vs existing users after deploy:
  // - Brand-new user (just completed Onboarding): auto-run Termie's chronological full tour once.
  // - Existing user (first visit after this deploy): show a quick 1-bubble Termie popup pointing
  //   to the new "?" Help icon (no auto full tour).
  useEffect(() => {
    const uid = currentUser?.id;
    if (!uid) return;
    let pendingFirstRun = false;
    let seenFirstRun = false;
    let seenAnnounce = false;
    try {
      pendingFirstRun = sessionStorage.getItem(FIRST_TOUR_PENDING_KEY) === "1";
      seenFirstRun = localStorage.getItem(tourSeenKey(uid)) === "1";
      seenAnnounce = localStorage.getItem(tourAnnouncedKey(uid)) === "1";
    } catch { /* storage blocked */ }

    const nextMode: TourMode | null =
      pendingFirstRun && !seenFirstRun
        ? { kind: "first-run" }
        : !pendingFirstRun && !seenFirstRun && !seenAnnounce
          ? { kind: "announce-help" }
          : null;
    if (!nextMode) return;

    const tryStart = () => {
      // Wait quietly while any modal dialog (privacy notice, initial course picker) is on screen.
      const modalOpen = !!document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]');
      if (modalOpen) return false;
      try {
        sessionStorage.removeItem(FIRST_TOUR_PENDING_KEY);
        localStorage.setItem(tourAnnouncedKey(uid), "1");
        if (nextMode.kind === "first-run") localStorage.setItem(tourSeenKey(uid), "1");
      } catch { /* ok */ }
      setTourMode(nextMode);
      return true;
    };

    let pollRef: number | null = null;
    const delay = window.setTimeout(() => {
      if (tryStart()) return;
      pollRef = window.setInterval(() => {
        if (tryStart() && pollRef != null) {
          window.clearInterval(pollRef);
          pollRef = null;
        }
      }, 400);
    }, 900);
    return () => {
      window.clearTimeout(delay);
      if (pollRef != null) window.clearInterval(pollRef);
    };
  }, [currentUser?.id]);

  const sideItem = (id: Tab) => {
    const current = tab === id || (id === "notes" && section?.id === "study");
    const label = id === "notes" ? "nav.lectureNotes" : id === "settings" ? "nav.settings" : destination(id).label;
    return <button
      key={id}
      onClick={() => open(id)}
      aria-current={current ? (tab === id ? "page" : "true") : undefined}
      className="w-full flex items-center gap-3 px-3 py-1.5 rounded-xl text-sm font-medium transition-all min-h-11 text-left"
      style={{
        backgroundColor: current ? "var(--accent-light)" : "transparent",
        color: current ? "var(--accent-text)" : "var(--text-secondary)",
        boxShadow: current ? "inset 3px 0 0 var(--accent-2, var(--accent))" : "none",
      }}
    >
      <Icon name={id === "settings" ? "settings" : destination(id).icon} size={20} className="shrink-0" />
      <span className="min-w-0 leading-snug">{t(label)}</span>
    </button>;
  };
  const helpTourBtn = (
    <button
      type="button"
      data-tour="help-tour-btn"
      onClick={() =>
        setTourMode((cur) =>
          cur?.kind === "overview" && cur.tab === tab ? null : { kind: "overview", tab },
        )
      }
      aria-label={lang === "en" ? "Screen guide with Termie" : "คู่มือใช้งานหน้านี้กับน้องเทอม"}
      title={lang === "en" ? "How to use this screen" : "แนะนำวิธีใช้งานหน้านี้"}
      aria-pressed={tourMode !== null}
      className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center rounded-full transition-colors"
      style={{
        color: tourMode ? "var(--accent-text)" : "var(--text-secondary)",
        backgroundColor: tourMode ? "var(--accent-light)" : "transparent",
      }}
    >
      <Icon name="helpCircle" size={20} />
    </button>
  );
  const gear = (
    <button
      onClick={() => open("settings")}
      aria-label={t("nav.settings")}
      title={t("nav.settings")}
      aria-current={tab === "settings" ? "page" : undefined}
      className="w-11 h-11 flex items-center justify-center rounded-full"
      style={{ color: tab === "settings" ? "var(--accent-text)" : "var(--text-secondary)" }}
    >
      <Icon name="settings" size={20} />
    </button>
  );
  // Who is signed in, and signing out: the first letter of her email, at the far right (Account.tsx).
  const accountMenu = (up = false) => <AccountMenu onSettings={() => open("settings")} up={up} showStats={canViewStats} />;

  return (
    <div data-layout={layout} className="min-h-dvh flex flex-col" style={{ backgroundColor: "var(--bg-base)" }}>
      {/* Study's two pages share the Lecture notes entry in the wide sidebar. */}
      {layout === "sidebar" && (
        <aside
          className="flex flex-col w-60 fixed inset-y-0 left-0 z-20 border-r"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-light)",
            paddingTop: "env(safe-area-inset-top)",
          }}
        >
          {/* Two-colour stripe of the chosen palette or school (absent otherwise) */}
          <div style={{ height: 4, background: "var(--brand-bar, transparent)" }} />
          <div className="px-5 py-4 flex items-center gap-2">
            <Logo size={26} accent="var(--accent-2, var(--accent-text))" style={{ color: "var(--accent-text)" }} />
            <span className="font-bold text-lg" style={{ color: "var(--accent-text)" }}>
              {t("app.name")}
            </span>
          </div>
          <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-3">
            {SECTIONS.map((s) => (
              <div key={s.id} data-tour={`nav-${s.id}`} role="group" aria-label={t(s.label)} className="space-y-0.5">
                <p className="px-3 pt-3 pb-1 text-xs font-semibold" style={{ color: "var(--text-tertiary)" }}>{t(s.label)}</p>
                {s.id === "study" ? sideItem("notes") : s.pages.map(sideItem)}
              </div>
            ))}
            <div className="pt-2 mt-3 border-t" style={{ borderColor: "var(--border-light)" }}>
              {sideItem("settings")}
            </div>
          </nav>
          <SpotHeaderPill variant="sidebar" />
        </aside>
      )}

      {/* A phone on its side, or a tablet upright: a slim rail of icons, so the
          content keeps the width (and, on a short screen, the height). */}
      {layout === "rail" && (
        <aside
          className="flex flex-col fixed inset-y-0 left-0 z-20 border-r"
          style={{
            width: "calc(4.5rem + env(safe-area-inset-left))",
            paddingLeft: "env(safe-area-inset-left)",
            paddingTop: "env(safe-area-inset-top)",
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-light)",
          }}
        >
          <div style={{ height: 4, background: "var(--brand-bar, transparent)" }} />
          <nav className="flex-1 min-h-0 overflow-y-auto py-1 flex flex-col items-stretch">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                data-tour={`nav-${s.id}`}
                onClick={() => openSection(s.id)}
                aria-current={section?.id === s.id ? "true" : undefined}
                className="relative shrink-0 flex flex-col items-center justify-center gap-0.5 min-h-14 px-1 text-xs font-medium transition-colors"
                style={{ color: section?.id === s.id ? "var(--accent-text)" : "var(--text-tertiary)" }}
              >
                {section?.id === s.id && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-full" style={{ backgroundColor: "var(--accent-2, var(--accent))" }} />
                )}
                <Icon name={s.icon} size={22} />
                <span className="max-w-full truncate leading-[1.6]">{t(s.label)}</span>
              </button>
            ))}
            <div className="mt-auto pt-1 flex flex-col items-center">
              <SpotHeaderPill variant="rail" />
              {gear}
            </div>
          </nav>
        </aside>
      )}

      {/* Main area */}
      <div
        className="flex-1 flex flex-col relative"
        style={{ marginLeft: layout === "sidebar" ? "15rem" : layout === "rail" ? "calc(4.5rem + env(safe-area-inset-left))" : 0 }}
      >
        {/* Cozy Thai day/night atmospheric backdrop (lazy-loaded after first paint; independent of Spot toggle) */}
        {idleReady && spotState?.available && (
          <Suspense fallback={null}>
            <SceneryBackdrop tab={tab} enabled />
          </Suspense>
        )}

        {/* Top bar — phone */}
        {layout === "phone" && (
          <header
            className="sticky top-0 z-10 backdrop-blur-md border-b"
            style={{
              backgroundColor: "color-mix(in srgb, var(--bg-surface) 85%, transparent)",
              borderColor: "var(--border-light)",
              paddingTop: "env(safe-area-inset-top)",
            }}
          >
            <div style={{ height: 4, background: "var(--brand-bar, transparent)" }} />
            <div className="max-w-3xl mx-auto flex justify-between items-center pl-5 pr-3 py-1.5">
              <div className="flex items-center gap-2">
                <Logo size={24} accent="var(--accent-2, var(--accent-text))" style={{ color: "var(--accent-text)" }} />
                <span className="font-bold" style={{ color: "var(--accent-text)" }}>{t("app.name")}</span>
              </div>
              <div className="flex items-center">
                {helpTourBtn}
                {gear}
                <ThemeToggle />
                {accountMenu()}
              </div>
            </div>
          </header>
        )}

        {/* Sidebar and rail: a slim top bar like the phone's, with language, theme and her account button
            (the account menu) at the far right. */}
        {layout !== "phone" && (
          <header
            className="sticky top-0 z-10 backdrop-blur-md border-b"
            style={{ backgroundColor: "color-mix(in srgb, var(--bg-surface) 85%, transparent)", borderColor: "var(--border-light)", paddingTop: "env(safe-area-inset-top)" }}
          >
            <div
              className={`flex justify-end items-center ${layout === "sidebar" ? "px-6 py-1" : "px-3 py-0.5"}`}
              style={{ paddingRight: layout === "sidebar" ? "max(1.5rem, env(safe-area-inset-right))" : "max(0.75rem, env(safe-area-inset-right))" }}
            >
              {helpTourBtn}
              <ThemeToggle />
              {accountMenu()}
            </div>
          </header>
        )}

        {/* No connection: say so once, here, instead of every save failing without a reason. */}
        {!online && (
          <div
            role="status"
            className="sticky z-10 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-center"
            style={{ top: layout === "phone" ? "calc(3.75rem + env(safe-area-inset-top))" : "calc(3rem + env(safe-area-inset-top))", backgroundColor: "var(--warning)", color: "#1f1300" }}
          >
            <Icon name="wifiOff" size={16} className="shrink-0" />
            {t("status.offlineBanner")}
          </div>
        )}

        {/* A privacy policy change announced ahead of its date (components/PolicyBanner.tsx). */}
        <PolicyBanner />

        {/* Screen content. Wide screens get generous room on desktop; reading/form screens stay comfortably wide instead of cramped. */}
        <main
          data-tour="screen-root"
          data-has-scenery={spotState?.available && tab !== "trail" && tab !== "settings" ? "true" : undefined}
          className={`relative z-[1] flex-1 w-full mx-auto ${
            layout === "sidebar"
              ? "px-8 py-7"
              : layout === "rail"
                ? "px-6 py-5"
                : "px-5 py-5 pb-[calc(10rem+env(safe-area-inset-bottom))]"
          } ${
            layout === "sidebar"
              ? (tab === "settings" || destination(tab).narrow ? "max-w-5xl" : "max-w-7xl")
              : "max-w-3xl"
          }`}
          style={{ paddingRight: layout === "sidebar" ? "max(2rem, env(safe-area-inset-right))" : layout === "rail" ? "max(1.5rem, env(safe-area-inset-right))" : "max(1.25rem, env(safe-area-inset-right))" }}
        >
          <LayoutContext.Provider value={layout}>
            {section && section.pages.length > 1 && (layout !== "sidebar" || section.id === "study") && (
              <div
                role="tablist"
                aria-label={t(section.label)}
                className={`section-tabs flex gap-1 overflow-x-auto border-b ${
                  layout === "sidebar" ? "-mx-8 px-7 mb-6" : layout === "rail" ? "-mx-6 px-5 mb-5" : "-mx-5 px-4 mb-4"
                }`}
                style={{ borderColor: "var(--border-light)", marginTop: layout === "sidebar" ? "-1rem" : "-0.75rem" }}
              >
                {section.pages.map((id) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => open(id)}
                    className="shrink-0 px-3 min-h-11 text-sm whitespace-nowrap transition-colors"
                    style={{
                      color: tab === id ? "var(--accent-text)" : "var(--text-tertiary)",
                      fontWeight: tab === id ? 600 : 500,
                      boxShadow: tab === id ? "inset 0 -3px 0 var(--accent-2, var(--accent))" : "none",
                    }}
                  >
                    {t(destination(id).label)}
                  </button>
                ))}
              </div>
            )}
            <div className="animate-fade-in">
              {layout === "phone" && <SpotHeaderPill variant="inline" />}
              <Suspense fallback={<Loading>{t("status.loading")}</Loading>}>
                <Screen key={`${tab}:${reloads}`} />
              </Suspense>
            </div>
          </LayoutContext.Provider>
        </main>

        {/* Bottom nav — phone */}
        {layout === "phone" && (
          <nav
            className="fixed bottom-0 inset-x-0 border-t flex justify-around max-w-3xl mx-auto z-10 backdrop-blur-md"
            style={{
              backgroundColor: "color-mix(in srgb, var(--bg-surface) 90%, transparent)",
              borderColor: "var(--border-light)",
              paddingBottom: "env(safe-area-inset-bottom)",
            }}
          >
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                data-tour={`nav-${s.id}`}
                onClick={() => openSection(s.id)}
                aria-current={section?.id === s.id ? "true" : undefined}
                className="relative flex-1 min-w-0 flex flex-col items-center py-2 text-xs gap-0.5 min-h-12 justify-center font-medium transition-colors"
                style={{ color: section?.id === s.id ? "var(--accent-text)" : "var(--text-tertiary)" }}
              >
                <Icon name={s.icon} size={20} />
                {/* Taller line box: truncate clips Thai tone marks stacked above a vowel (นี้) at the default height. */}
                <span className="max-w-full truncate px-0.5 leading-[1.6]">{t(s.label)}</span>
                {section?.id === s.id && (
                  <span className="absolute top-0 w-8 h-1 rounded-full" style={{ backgroundColor: "var(--accent-2, var(--accent))" }} />
                )}
              </button>
            ))}
          </nav>
        )}
      </div>

      {/* Pull-to-refresh indicator: follows the finger, turns solid when letting go will reload */}
      {(puller.pull > 0 || puller.refreshing) && (
        <div className="fixed inset-x-0 z-30 flex justify-center pointer-events-none" style={{ top: "calc(0.5rem + env(safe-area-inset-top))" }}>
          <div
            role="status"
            aria-label={t("status.refreshing")}
            className={`w-10 h-10 rounded-full border flex items-center justify-center ${puller.refreshing ? "animate-spin" : ""}`}
            style={{
              transform: puller.refreshing ? undefined : `translateY(${puller.pull}px) rotate(${puller.pull * 3}deg)`,
              marginTop: puller.refreshing ? PULL_AT : 0,
              backgroundColor: puller.pull >= PULL_AT || puller.refreshing ? "var(--accent)" : "var(--bg-surface)",
              borderColor: "var(--border)",
              color: puller.pull >= PULL_AT || puller.refreshing ? "#fff" : "var(--text-secondary)",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            <Icon name="refresh" size={18} />
          </div>
        </div>
      )}

      {tourMode !== null && (
        <Suspense fallback={null}>
          <TermieTour
            mode={tourMode}
            currentTab={tab}
            layout={layout}
            userId={currentUser?.id}
            onNavigate={(next) => open(next)}
            onChangeMode={setTourMode}
          />
        </Suspense>
      )}

      {shouldMountPet && (
        <Suspense fallback={null}>
          <SpotPetOverlay tab={tab} layout={layout} suppressed={tourMode !== null} />
        </Suspense>
      )}
      {pouchOpen && spotState?.available && (
        <Suspense fallback={null}>
          <SpotPouchDrawer tab={tab} />
        </Suspense>
      )}
      <SpotToast />

      {leaving && (
        <ConfirmDialog
          title={t("leave.title")}
          message={t(leaving.reason)}
          confirmLabel={t("leave.go")}
          cancelLabel={t("leave.stay")}
          onConfirm={() => { setTab(leaving.to); setLeaving(null); }}
          onCancel={() => setLeaving(null)}
        />
      )}

      {/* A reminder or timed to-do has just come due */}
      {alerts.banners.length > 0 && (
        <div
          className="fixed inset-x-0 z-40 px-3 space-y-2 pointer-events-none"
          style={{ top: "calc(0.75rem + env(safe-area-inset-top))" }}
        >
          {alerts.banners.map((o) => (
            <div
              key={`${o.id}-${o.on}`}
              role="alert"
              className="pointer-events-auto mx-auto max-w-md rounded-2xl border p-3 flex items-start gap-3 animate-slide-up"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--accent-text)", boxShadow: "var(--shadow-lg)" }}
            >
              <Icon name="bell" size={20} style={{ color: "var(--accent-2, var(--accent-text))", marginTop: 2 }} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold" style={{ color: "var(--text-primary)" }}>{o.title}</p>
                <p className="text-xs flex flex-wrap items-center gap-2" style={{ color: "var(--text-tertiary)" }}>
                  {o.time && formatTime(o.time)}
                  {o.course_code && <CourseChip code={o.course_code} />}
                </p>
                <div className="flex gap-2 mt-2">
                  {o.kind !== "event" && <button
                    onClick={() => { setDone(o.id, o.on, true); alerts.dismiss(o); }}
                    className="rounded-lg px-3 min-h-11 text-sm font-semibold"
                    style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                  >
                    {t("rem.markDone")}
                  </button>}
                  <button onClick={() => alerts.dismiss(o)} className="px-3 min-h-11 text-sm" style={{ color: "var(--text-secondary)" }}>
                    {t("uni.close")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}

type User = {
  // No name or picture (owner 2026-12-02): the account button uses the email (accountInitial.ts).
  id: string; email: string; plan: string; onboarded: number; university_id: string | null;
  /**
   * 1 once she has acknowledged the current privacy notice, or when the server does not ask for it
   * (server/src/privacyNotice.ts). Missing from a server older than the notice: never shown then.
   */
  notice_ok?: number;
  /** The newest version she acknowledged before, or null. */
  notice_seen: string | null;
  /** The notice in force on the server (version and text): a page built for another reloads first. */
  notice_version?: string;
  notice_sha256?: string;
  /** The generation of her data (raised by Reset account), for the offline copy (offlineCopy.ts). */
  data_epoch?: number;
  /** True only for accounts listed in STATS_OWNER_EMAILS on the server. */
  can_view_stats?: boolean;
};

/** Must the notice be shown? Only when the server says so (an older server has no notice at all). */
const noticeDue = (u: User) => u.notice_ok === 0;

/**
 * The on-screen keyboard. Where the keyboard covers the page instead of
 * shrinking it (iPhone, iPad), sheets pinned to the bottom would have their
 * fields and Save button hidden behind it. This measures the covered strip and
 * publishes it as the CSS variable --keyboard-inset (plus the class
 * "keyboard-open" on <html>); index.css lifts sheets and dialogs by that much.
 * It also brings the field being typed in back into view.
 */
function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const open = covered > 80; // smaller differences are toolbars, not a keyboard
      root.style.setProperty("--keyboard-inset", open ? `${Math.round(covered)}px` : "0px");
      root.classList.toggle("keyboard-open", open);
      const field = document.activeElement;
      if (open && field instanceof HTMLElement && field.matches("input, textarea, select")) {
        field.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    };
    vv.addEventListener("resize", update);
    update();
    return () => vv.removeEventListener("resize", update);
  }, []);
}

function AuthGate() {
  useKeyboardInset();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // Whose app is on screen: once it is, a new notice (the policy changed meanwhile) covers it
  // instead of replacing it, so nothing she was doing is lost.
  const shellFor = useRef<string | null>(null);
  // The account this page has shown (kept through a sign-out without a reload, see below).
  const pageFor = useRef<string | null>(null);

  const refreshUser = () =>
    getJSON<User | null>("/api/auth/me").then(async (u) => {
      // Someone else signed in on this page without it loading again (the session ended, then the
      // in-app or dev sign-in): start the page again, so nothing the last account's screens held
      // in memory is shown to her (owner 2026-12-02, decision 4(a)).
      if (u && pageFor.current && pageFor.current !== u.id) {
        await forgetOfflineCopy();
        window.location.replace(withBase("/"));
        return;
      }
      // Keep this browser's login theme in step with the account's university.
      if (u?.university_id) {
        try { localStorage.setItem("studyos.university", u.university_id); } catch { /* ok */ }
      }
      if (u) { setDraftOwner(u.id); setBusyOwner(u.id); pageFor.current = u.id; } // note drafts and calendar busy times are per student
      // The offline copy of Today and the flashcards is only ever hers: when the device's last
      // account was someone else (or nobody is signed in), it is deleted BEFORE her screens load.
      await setOfflineOwner(u?.id ?? null, u?.data_epoch ?? 0);
      // The notice is due and the server's policy is not the one this page was built with: load the
      // page again first, so she reads the current text (this page's may no longer exist).
      if (u && noticeDue(u) && reloadIfOtherPolicy(u.notice_version, u.notice_sha256)) return;
      setUser(u ?? null);
    });

  useEffect(() => {
    // Google sign-in returns to the home page. Remember the intended screen across the redirect.
    rememberLectureLink();
    refreshUser().catch((e) => {
      // 403 from "who am I" = signed in with an account not invited to the trial (server/src/allowlist.ts).
      if (String((e as Error)?.message ?? "").startsWith("403 ")) {
        try { sessionStorage.setItem("studyos.notInvited", "1"); } catch { /* ok */ }
        void setOfflineOwner(null);
      }
      setUser(null);
    });
    // The session ended (expired, signed out or deleted elsewhere, or an answer for another
    // account): delete the offline copy and go back to login.
    // Unsaved note drafts are kept in the browser, under her account, and offered again after sign-in.
    const onSignedOut = () => { void forgetOfflineCopy(); setUser(null); };
    window.addEventListener(SIGNED_OUT, onSignedOut);
    // The server wants the current privacy notice read first (the policy changed): ask again who she
    // is, which says so, and the notice is shown.
    const onNotice = () => { refreshUser().catch(() => undefined); };
    window.addEventListener(NOTICE_REQUIRED, onNotice);
    return () => {
      window.removeEventListener(SIGNED_OUT, onSignedOut);
      window.removeEventListener(NOTICE_REQUIRED, onNotice);
    };
  }, []);

  if (user === undefined) return <div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />;
  if (!user) {
    shellFor.current = null;
    return <Login onAuthed={refreshUser} />;
  }
  // The privacy notice comes first: before onboarding, before anything else (the server refuses
  // every signed-in route until it is acknowledged, server/src/privacyNotice.ts).
  const shellShown = shellFor.current === user.id;
  if (noticeDue(user) && !shellShown) return <PrivacyNotice user={user} seen={user.notice_seen} onDone={refreshUser} />;
  if (!user.onboarded)
    return (
      <Suspense fallback={<div className="min-h-dvh" style={{ backgroundColor: "var(--bg-base)" }} />}>
        <Onboarding
          onDone={() => {
            // Next step for a new student: choose this term's courses, then Termie's first-run tour.
            try {
              sessionStorage.setItem(JUST_ONBOARDED, "1");
              sessionStorage.setItem(FIRST_TOUR_PENDING_KEY, "1");
            } catch { /* ok */ }
            refreshUser();
          }}
        />
      </Suspense>
    );
  shellFor.current = user.id;
  return (
    <AccountContext.Provider value={user}>
      <SubscriptionProvider>
        {/* Her answer to the AI notice, per account (another account gets its own; aiConsent.ts). */}
        <AiConsentProvider key={user.id}>
          <StatsOwnerContext.Provider value={!!user.can_view_stats}>
            <SpotProvider key={user.id}>
              <Shell />
            </SpotProvider>
          </StatsOwnerContext.Provider>
        </AiConsentProvider>
      </SubscriptionProvider>
      {noticeDue(user) && <PrivacyNotice layer user={user} seen={user.notice_seen} onDone={refreshUser} />}
      {!noticeDue(user) && <AndroidBetaPrompt userEmail={user.email} />}
    </AccountContext.Provider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthGate />
        <AppUpdatePrompt />
      </LanguageProvider>
    </ThemeProvider>
  );
}
