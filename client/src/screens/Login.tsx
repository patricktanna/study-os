import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useT, LanguageToggle } from "../i18n.tsx";
import { getJSON, postJSON } from "../api.ts";
import { InfoTip, ThemeToggle, useTheme } from "../components/ui.tsx";
import Icon from "../components/Icon.tsx";
import UniversityPicker, { useUniversity } from "../components/UniversityPicker.tsx";
import Logo from "../components/Logo.tsx";
import { BRAND } from "../theme.ts";
import { DEFAULT_UNIVERSITY } from "../data/universityList.ts";
import { withBase } from "../base.ts";
import { inNativeApp, canGoogleSignInInApp, googleSignInInApp } from "../native.ts";
import { appleMode, appleInApp, finishAppleWeb, startAppleWeb, takeAppleReturn } from "../appleSignIn.ts";
import AppleSignInButton from "../components/AppleSignInButton.tsx";
import LandingMore, { StoreButtons, PhoneShot } from "../components/Landing.tsx";
import { TermieCallout } from "../components/NongTerm.tsx";
import { TrailPath } from "../components/Trail.tsx";
import { DAY_LOOK, clockSceneTime, sceneTimeFor } from "../landing/sceneTime.ts";
import { needsExternalBrowser, externalSignInUrl, isEmbeddedBrowser } from "../embeddedBrowser.ts";
import { legalPath } from "../legal/legalDoc.ts";

const DARK = "#0b0b18";

/** Blend a hex colour towards another (t = share of `to`), as an rgb() string. */
function mix(from: string, to: string, t: number, alpha = 1): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const v = [0, 1, 2].map((i) => Math.round(ch(from, i) * (1 - t) + ch(to, i) * t));
  return `rgba(${v[0]},${v[1]},${v[2]},${alpha})`;
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/**
 * Glide (easing in and out) down to น้องเทอม's introduction at the trailhead, centred on the
 * screen. With reduced motion: straight there.
 */
function scrollToGuide() {
  // Termie in the first screen's corner glides all the way down to the trailhead, where น้องเทอม introduces herself
  // (owner 2026-11-27): the journey starts at the foot of the trail and climbs back up to here.
  const guide = document.querySelector("[data-guide-intro]");
  if (!guide) return;
  const r = guide.getBoundingClientRect();
  const end = document.documentElement.scrollHeight - window.innerHeight;
  const target = Math.max(0, Math.min(end, r.top + window.scrollY + r.height / 2 - window.innerHeight / 2));
  const from = window.scrollY;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { window.scrollTo(0, target); return; }
  // A long page: the glide takes longer the further it goes, from 1.4 to 2.8 seconds.
  const duration = Math.min(2800, Math.max(1400, Math.abs(target - from) / 3)), start = performance.now();
  const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  // The visitor can take over at any moment: a wheel, a touch, a click or a key stops the glide.
  let stopped = false;
  const stop = () => { stopped = true; };
  const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const done = () => events.forEach((e) => window.removeEventListener(e, stop));
  const step = (now: number) => {
    if (stopped) return done();
    const k = Math.min(1, (now - start) / duration);
    window.scrollTo(0, from + (target - from) * ease(k));
    if (k < 1) requestAnimationFrame(step);
    else done();
  };
  // Listened for from the next frame, so the click that started the glide does not stop it.
  requestAnimationFrame((now) => {
    events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    step(now);
  });
}

export default function Login({ onAuthed }: { onAuthed: () => void }) {
  const { t, lang } = useT();
  const [uni, chooseUni] = useUniversity();
  const [picking, setPicking] = useState(false);
  // The city round the mountain by day or by night, chosen by the theme button (sceneTime.ts):
  // light is day, dark is night, and "system" (the default) follows the visitor's clock, looked at
  // again every minute and whenever the tab comes back, so a page left open turns at six.
  const { theme } = useTheme();
  const [clockTime, setClockTime] = useState(clockSceneTime);
  useEffect(() => {
    if (theme !== "system") return;
    const look = () => setClockTime(clockSceneTime());
    look();
    const id = window.setInterval(look, 60_000);
    const back = () => { if (document.visibilityState === "visible") look(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", back); };
  }, [theme]);
  const sceneTime = sceneTimeFor(theme, clockTime);
  // The first screen's quieter white text, by its strength at night. The day's sky is lighter than
  // the night's, so by day it is drawn stronger (measured: 12 px text stays above 4.5:1 on both).
  const soft = (night: number) => `rgba(255,255,255,${sceneTime === "day" ? Math.min(1, night + 0.25) : night})`;

  // Theme colours: the chosen university's, or the default purple/blue/pink.
  // With no university chosen, the page wears the brand's own indigo.
  // Ramkhamhaeng, the default university, wears the app's own colours (owner 2026-11-16): `look` is
  // the university whose colours the page shows. No campus photos any more (archived in
  // docs/brand/campus-photos/).
  const look = uni && uni.id !== DEFAULT_UNIVERSITY ? uni : null;
  const primary = look?.swatches[0].hex ?? BRAND.primary;
  const secondary = look?.swatches[1]?.hex ?? (look ? primary : "#3b82f6");
  const approx = look?.swatches.some((s) => s.source !== "official") ?? false;
  const [showDev, setShowDev] = useState(false);
  // Which ways of signing in this server offers (dev login is off on a live site).
  // signupsOpen false: only existing accounts may sign in, until betaOpens (server/src/env.ts signupState).
  // apple: Sign in with Apple in the iPhone app (native) and in browsers and sign-in sheets (web);
  // review: the App Review sign-in (only offered inside the apps); missing on an older server = off.
  type Methods = {
    google: boolean; devLogin: boolean; needsCode?: boolean; signupsOpen?: boolean; betaOpens?: string | null;
    apple?: { native: boolean; web: boolean }; review?: boolean; aiReports?: boolean;
  };
  const [methods, setMethods] = useState<Methods | null>(null);
  useEffect(() => {
    getJSON<Methods>("/api/auth/config")
      .then(setMethods)
      .catch(() => setMethods({ google: true, devLogin: false })); // an older server: offer Google only
  }, []);
  const [devEmail, setDevEmail] = useState("");
  // A private trial site asks for the access code its owner handed out.
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  // Back from Google without being signed in: "failed" (cancelled, expired, or an unverified
  // address), "closed" (sign-ups are closed and that Google account has no account here), or
  // "not_invited" (the address is not on the invite list: nothing was made). Back from Apple:
  // "apple_failed", "apple_no_email", or "closed" / "not_invited" with `via=apple`
  // (server/src/appleSignIn.ts).
  const [back] = useState(() => {
    const query = new URLSearchParams(window.location.search);
    const was = query.get("signin");
    const known = was === "failed" || was === "closed" || was === "not_invited" || was === "apple_failed" || was === "apple_no_email";
    if (known) window.history.replaceState(null, "", window.location.pathname);
    return known ? { word: was, apple: query.get("via") === "apple" || was.startsWith("apple_") } : null;
  });
  const googleBack = back && !back.apple ? back.word : null;
  // Why Apple did not sign her in, from the return address or from the apps' Apple sign-in.
  type AppleError = "failed" | "no_email" | "not_invited" | "closed";
  const [appleError, setAppleError] = useState<AppleError | null>(() =>
    !back?.apple ? null : back.word === "apple_no_email" ? "no_email" : back.word === "not_invited" ? "not_invited" : back.word === "closed" ? "closed" : "failed",
  );
  // Just deleted her account (Settings → Delete account, client/src/accountDelete.ts).
  const [accountDeleted] = useState(() => {
    const was = new URLSearchParams(window.location.search).get("account") === "deleted";
    if (was) window.history.replaceState(null, "", window.location.pathname);
    return was;
  });
  const googleFailed = googleBack === "failed";
  const signupsOpen = methods?.signupsOpen !== false;
  // The date sign-ups open, written the way each language writes dates (Thai: the Buddhist year).
  const betaDate = (() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(methods?.betaOpens ?? "");
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(d);
  })();
  const inApp = inNativeApp();
  const embeddedBrowser = needsExternalBrowser(navigator.userAgent, window.location.search, inApp);
  const blockedEmbeddedGoogle = !inApp && isEmbeddedBrowser(navigator.userAgent);
  const externalUrl = externalSignInUrl(window.location.origin, withBase("/"));
  const [linkCopied, setLinkCopied] = useState(false);
  async function copyExternalUrl() {
    try { await navigator.clipboard.writeText(externalUrl); setLinkCopied(true); }
    catch { setLinkCopied(false); } // The selectable URL remains available without clipboard permission.
  }
  // Inside the apps the note never says "beta" (App Store guideline 2.2); the website keeps the owner's own wording.
  const closedNote = betaDate ? t(inApp ? "land.signupsClosedOnApp" : "land.signupsClosedOn", { date: betaDate }) : t("land.signupsClosed");
  // Signed in with an account that is not invited to the trial (server/src/allowlist.ts).
  const [notInvited] = useState(() => {
    try {
      const was = sessionStorage.getItem("studyos.notInvited") === "1";
      sessionStorage.removeItem("studyos.notInvited");
      return was;
    } catch { return false; }
  });
  const [busy, setBusy] = useState(false);
  // The whole front page, which the trail is measured against.
  const landing = useRef<HTMLDivElement>(null);
  const summitHeading = useRef<HTMLHeadingElement>(null);
  // The first screen, its sign-in column, and the column's own link down to the features.
  const hero = useRef<HTMLElement>(null);
  const summitColumn = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLButtonElement>(null);
  // On a phone Termie stands at the foot of what the browser shows with its bars out (100svh), so the
  // address bar on Android and Safari's floating bar on an iPhone never hide her (owner 2026-12-03).
  // On a phone too short for her beside the column, she stands at the first screen's foot instead and
  // a link in the column says what she says: termieLow.
  const [termieLow, setTermieLow] = useState(false);
  useLayoutEffect(() => {
    const section = hero.current, column = summitColumn.current;
    if (!section || !column) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const measure = () => {
      if (wide.matches) { setTermieLow(false); return; }
      const termie = section.querySelector<HTMLElement>(".termie-call");
      // Where the column would end WITHOUT the link, whether or not it is showing, so showing it never
      // changes the answer. The column's row is the only thing in the section's flow, centred in it:
      // offsets and padding, not getBoundingClientRect, because the column and Termie rise into
      // place with a transform.
      const row = column.parentElement ?? column;
      const style = getComputedStyle(section);
      const top = parseFloat(style.paddingTop) || 0, bottom = parseFloat(style.paddingBottom) || 0;
      const link = cue.current ? cue.current.offsetHeight + (parseFloat(getComputedStyle(cue.current).marginTop) || 0) : 0;
      const rowHeight = row.offsetHeight - link;
      const height = Math.max(parseFloat(style.minHeight) || 0, top + rowHeight + bottom);
      const columnEnd = top + Math.max(0, (height - top - bottom - rowHeight) / 2) + rowHeight;
      // The visible screen with the browser's bars out, measured in the unit her CSS uses.
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none";
      document.body.appendChild(probe);
      const screen = probe.offsetHeight;
      probe.remove();
      setTermieLow(columnEnd + 8 > screen - (termie?.offsetHeight ?? 0));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(section);
    watch.observe(column);
    window.addEventListener("resize", measure);
    wide.addEventListener("change", measure);
    return () => { watch.disconnect(); window.removeEventListener("resize", measure); wide.removeEventListener("change", measure); };
  }, []);
  // In the iPhone app Google sign-in goes through the system's sign-in sheet, in the Android app
  // through a Custom Tab (native.ts). A copy of the iPhone app from before it could do that
  // cannot sign in with Google at all.
  const appCanGoogle = inApp && canGoogleSignInInApp();
  const [appGoogleFailed, setAppGoogleFailed] = useState(false);
  const [appSignupsClosed, setAppSignupsClosed] = useState(false);
  const [appNotInvited, setAppNotInvited] = useState(false);
  // Which Apple button this page can offer (appleSignIn.ts); null: none.
  const mode = appleMode(methods?.apple);
  // The App Review sign-in (server/src/reviewLogin.ts), only inside the apps.
  const [showReview, setShowReview] = useState(false);
  const [reviewEmail, setReviewEmail] = useState("");
  const [reviewPassword, setReviewPassword] = useState("");
  const [reviewError, setReviewError] = useState("");

  // Back from Apple in a browser with `#apple=<code>`: trade it for a session (once).
  useEffect(() => {
    const code = takeAppleReturn();
    if (code) finishAppleWeb(code).then(onAuthed, () => setAppleError("failed"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function apple() {
    if (busy || !mode) return;
    setAppleError(null);
    setAppGoogleFailed(false);
    setAppSignupsClosed(false);
    setAppNotInvited(false);
    if (mode === "web") {
      // The whole page goes to Apple and comes back.
      startAppleWeb().catch(() => setAppleError("failed"));
      return;
    }
    setBusy(true);
    try {
      const result = await appleInApp(mode);
      if (result === "done") onAuthed();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      setAppleError(code === "APPLE_NO_EMAIL" ? "no_email" : code === "NOT_INVITED" ? "not_invited" : code === "SIGNUPS_CLOSED" ? "closed" : "failed");
    } finally {
      setBusy(false);
    }
  }

  async function reviewLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !reviewEmail || !reviewPassword) return;
    setReviewError("");
    setBusy(true);
    const password = reviewPassword;
    setReviewPassword(""); // never kept after a try
    try {
      await postJSON("/api/auth/review", { email: reviewEmail, password });
      onAuthed();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      setReviewError(code === "BAD_LOGIN" ? t("auth.review.wrong") : code === "TOO_MANY" ? t("auth.tooMany") : t("auth.review.failed"));
    } finally {
      setBusy(false);
    }
  }

  async function googleInApp() {
    if (busy) return;
    setAppGoogleFailed(false);
    setAppSignupsClosed(false);
    setAppNotInvited(false);
    setAppleError(null);
    setBusy(true);
    try {
      const result = await googleSignInInApp(
        (challenge) => new URL(withBase(`/api/auth/google?app=${challenge}`), window.location.origin).toString(),
        (code, verifier) => postJSON("/api/auth/app/redeem", { code, verifier }),
      );
      if (result === "done") onAuthed();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "SIGNUPS_CLOSED") setAppSignupsClosed(true);
      else if (code === "NOT_INVITED") setAppNotInvited(true);
      else setAppGoogleFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const googleStyle = { background: "#fff", color: "#333", boxShadow: "0 2px 8px rgba(0,0,0,0.15)" } as const;
  const googleClass = "w-full flex items-center justify-center gap-3 font-semibold rounded-2xl py-3.5 transition-all active:scale-[0.98] hover:shadow-lg";
  const accountInfoTip = (
    <span
      className="inline-flex shrink-0 text-left"
      style={{
        "--border": "rgba(255,255,255,0.28)",
        "--text-tertiary": "rgba(255,255,255,0.78)",
        "--accent-text": "#ffffff",
        "--accent-light": "rgba(255,255,255,0.16)",
      } as CSSProperties}
    >
      <InfoTip label={t("auth.accountInfoAria")} align="right">
        {t("auth.accountInfoBody")}
      </InfoTip>
    </span>
  );

  async function devLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!devEmail) return;
    setError("");
    setBusy(true);
    try {
      // No name: Termtrail keeps only the email address (owner 2026-12-02).
      await postJSON("/api/auth/dev-login", { email: devEmail, code: devCode });
      onAuthed();
    } catch (err: any) {
      setError(err?.code === "BAD_CODE" ? t("auth.badCode") : err?.code === "TOO_MANY" ? t("auth.tooMany") : err?.code === "SIGNUPS_CLOSED" ? closedNote : err?.code === "NOT_INVITED" ? t("auth.notInvited") : (err?.message ?? t("auth.wrong")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={landing} className="relative">
    {/* The mountain under the sign-in card, and the trail that winds up the whole page to its summit (Trail.tsx).
        Inside the apps the first screen is only the sign-in (STORE_FIX_SPEC D20): no front page. */}
    {!inApp && <TrailPath root={landing} day={sceneTime === "day"} />}
    {/* The first screen, the summit: signing in or creating an account, with room below it for
        the mountain (pb-56), so the mountain never sits behind the text. On a phone the column is
        tighter (less space at the top, a 56 px logo tile, a tighter card whose privacy and help
        links are one line of text), with the theme picker and store availability below it. Termie
        keeps clear of the column with the sign-in card's privacy lines in it (owner
        2026-12-03, "Deploy now, fix after"), and the screen is at least as tall as the browser shows with those
        bars out (svh), so it does not grow and move the column when they slide away. Inside the apps
        there is no mountain and no Termie (pb-10). Below, what the app does (Landing.tsx). */}
    <section ref={hero} id="top" className={`min-h-svh md:min-h-dvh flex flex-col items-center justify-center px-6 ${inApp ? "pt-10 pb-10" : "pt-6 md:pt-10 pb-56"} relative overflow-hidden`}>
      {/* Modern animated gradient background: the dark sky behind the white text, in the apps too */}
      <div
        className="absolute inset-0"
        style={{
          background: look
            ? `linear-gradient(135deg, ${mix(primary, DARK, 0.85)} 0%, ${mix(primary, DARK, 0.6)} 40%, ${mix(secondary, DARK, 0.8)} 100%)`
            : "linear-gradient(135deg, #0f0c29 0%, #302b63 40%, #24243e 100%)" /* the brand's deep indigo */,
        }}
      />
      {/* The day's sky, over the night's: it fades in and out as the theme button turns the city (sceneTime.ts). */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ background: DAY_LOOK.sky, opacity: sceneTime === "day" ? 1 : 0 }}
      />
      {/* Floating gradient orbs and a subtle grid: the front page only */}
      {!inApp && <>
        <div className="absolute w-[500px] h-[500px] rounded-full opacity-30 blur-[100px]" style={{
          background: `radial-gradient(circle, ${primary} 0%, transparent 70%)`,
          top: "-10%",
          right: "-10%",
          animation: "float 8s ease-in-out infinite",
        }} />
        <div className="absolute w-[400px] h-[400px] rounded-full opacity-20 blur-[80px]" style={{
          background: `radial-gradient(circle, ${secondary} 0%, transparent 70%)`,
          bottom: "-5%",
          left: "-10%",
          animation: "float 10s ease-in-out infinite reverse",
        }} />
      </>}
      {!inApp && <div className="absolute inset-0 opacity-[0.03]" style={{
        backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)",
        backgroundSize: "60px 60px",
      }} />}

      {/* Theme/language controls. The theme button also turns the city to day or night. This screen
          is dark in the light theme too, so the buttons take their colour from here, not from the
          theme (whose light-theme grey was 1.7:1 on this sky). Above the content (z-20): the sign-in
          column's wrapper starts level with them on a phone and would take their taps. */}
      <div
        className="absolute right-4 flex items-center gap-1 z-20"
        style={{ top: "calc(1rem + env(safe-area-inset-top))", "--text-secondary": "rgba(255,255,255,0.85)", "--bg-surface-hover": "rgba(255,255,255,0.12)" } as CSSProperties}
      >
        {/* It also turns the city: its name says so, and from "system" it first goes to the light the
            city is NOT in, so the first press always changes what the visitor sees. Inside the apps
            there is no city (only the sky), so its name is the plain theme's (review fix 2026-12-03). */}
        <ThemeToggle
          label={inApp ? undefined : (th) => t(`scene.theme.${th}`)}
          next={(th) => (th === "system" ? (clockTime === "day" ? "dark" : "light") : th === "light" ? (clockTime === "day" ? "system" : "dark") : clockTime === "day" ? "light" : "system")}
        />
        <LanguageToggle />
      </div>

      {/* On a wide screen a phone stands beside the card, showing the app. */}
      <div className="relative z-10 w-full max-w-5xl flex items-center justify-center gap-16">
      <div ref={summitColumn} data-trail-summit className="w-full max-w-sm animate-slide-up">
        {/* Logo and branding */}
        <div className="text-center mb-5 md:mb-8">
          <div
            className="inline-flex items-center justify-center w-14 h-14 mb-2.5 *:size-8 md:w-20 md:h-20 md:mb-5 md:*:size-11 rounded-3xl"
            style={{
              background: `linear-gradient(135deg, ${mix(primary, "#ffffff", 0.15, 0.35)} 0%, ${mix(secondary, "#ffffff", 0.15, 0.22)} 100%)`,
              border: "1px solid rgba(255,255,255,0.1)",
              backdropFilter: "blur(20px)",
              boxShadow: `0 8px 32px ${mix(primary, DARK, 0.2, 0.25)}`,
            }}
          >
            <Logo size={44} accent={look ? undefined : BRAND.secondary} style={{ color: "rgba(255,255,255,0.95)" }} />
          </div>
          <h1 ref={summitHeading} tabIndex={-1} className="text-4xl leading-none md:leading-10 font-extrabold tracking-tight outline-none" style={{ color: "#fff" }}>
            {t("app.name")}
          </h1>
          <p className="text-sm mt-1.5 md:mt-2 font-medium" style={{ color: soft(0.75) }}>{t("app.tagline")}</p>
          {uni && <p className="text-xs mt-1" style={{ color: soft(0.6) }}>{lang === "th" ? uni.nameTh : uni.nameEn}</p>}
        </div>

        {/* Login card */}
        <div
          className="relative z-20 rounded-3xl px-6 py-5 md:px-7 md:py-7 border"
          style={{
            background: "rgba(255,255,255,0.05)",
            backdropFilter: "blur(40px)",
            WebkitBackdropFilter: "blur(40px)",
            borderColor: "rgba(255,255,255,0.08)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.05)",
          }}
        >
          <div className="space-y-3 md:space-y-4">
            {accountDeleted && (
              <p role="status" className="text-sm text-center text-balance rounded-xl px-3 py-2.5" style={{ color: "#fff", background: "rgba(251,191,36,0.14)", border: "1px solid rgba(251,191,36,0.4)" }}>
                {t("delete.done")}
              </p>
            )}
            {embeddedBrowser && <div role="status" className="rounded-xl border p-4 space-y-2 text-sm" style={{ color: '#fff', background: 'rgba(251,191,36,0.14)', borderColor: 'rgba(251,191,36,0.4)' }}>
              <p className="font-semibold">{t("auth.external_browser_title")}</p>
              <p>{t("auth.external_browser_help")}</p>
              <input readOnly aria-label={t("auth.external_browser_link")} value={externalUrl} onFocus={e => e.currentTarget.select()} className="w-full rounded-lg px-3 py-2" style={{ color: '#111', background: '#fff' }} />
              <button type="button" onClick={copyExternalUrl} className="rounded-lg border px-3 py-2 font-semibold">{linkCopied ? (t("auth.link_copied")) : (t("auth.copy_link"))}</button>
            </div>}
            {/* Google OAuth */}
            {methods?.google && !inApp && !blockedEmbeddedGoogle && <a href={withBase("/api/auth/google")} className={googleClass} style={googleStyle}>
              <GoogleMark />
              {t("auth.google")}
            </a>}
            {methods?.google && appCanGoogle && (
              <button type="button" onClick={googleInApp} disabled={busy} className={`${googleClass} disabled:opacity-60`} style={googleStyle}>
                <GoogleMark />
                {t("auth.google")}
              </button>
            )}
            {/* Sign in with Apple, directly under Google, in the same size and Apple's white style (D27). */}
            {mode && (
              <AppleSignInButton onClick={apple} disabled={busy} className={googleClass} style={googleStyle} />
            )}
            {/* Sign-ups closed (before the beta): no "create an account", and the date they open. */}
            {methods && !signupsOpen && (
              <p className="text-sm text-center text-balance rounded-xl px-3 py-2.5" style={{ color: "#fff", background: "rgba(251,191,36,0.14)", border: "1px solid rgba(251,191,36,0.4)" }}>
                {closedNote}
              </p>
            )}
            {/* New here: a first sign-in creates the account. With Apple offered too, one line names both
                (D27): no Google-only "create an account" button beside the two sign-in buttons. */}
            {methods && signupsOpen && mode && (
              <div className="space-y-2">
                <div className="h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
                <div className="flex items-center justify-center gap-1.5">
                  <p className="text-xs text-center text-balance" style={{ color: soft(0.7) }}>{t("land.registerBoth")}</p>
                  {accountInfoTip}
                </div>
              </div>
            )}
            {methods?.google && signupsOpen && !mode && !blockedEmbeddedGoogle && (!inApp || appCanGoogle) && (
              <div className="space-y-1.5 md:space-y-2">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
                  <span className="text-xs" style={{ color: soft(0.65) }}>{t("land.newHere")}</span>
                  <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
                </div>
                {inApp ? (
                  <button type="button" onClick={googleInApp} disabled={busy} className="w-full rounded-2xl border min-h-12 font-semibold disabled:opacity-60" style={{ borderColor: "rgba(255,255,255,0.22)", color: "#fff" }}>
                    {t("land.register")}
                  </button>
                ) : (
                  <a href={withBase("/api/auth/google")} className="w-full rounded-2xl border min-h-12 font-semibold flex items-center justify-center" style={{ borderColor: "rgba(255,255,255,0.22)", color: "#fff" }}>
                    {t("land.register")}
                  </a>
                )}
                <div className="flex items-center justify-center gap-1.5">
                  <p className="text-xs text-center text-balance" style={{ color: soft(0.7) }}>{t("land.registerNote")}</p>
                  {accountInfoTip}
                </div>
              </div>
            )}
            {methods?.google && inApp && !appCanGoogle && (
              <p role="alert" className="text-sm text-center" style={{ color: soft(0.75) }}>{t("auth.appTooOld")}</p>
            )}

            {(notInvited || googleBack === "not_invited" || appNotInvited) && (
              <p role="alert" className="text-sm text-center" style={{ color: "#fca5a5" }}>{t("auth.notInvited")}</p>
            )}
            {/* Apple: refused, with why (server/src/appleSignIn.ts). A relay address ("Hide My Email") is
                never on the invite list, so a refusal says how to share the real address instead. */}
            {appleError === "not_invited" && (
              <div role="alert" className="text-sm text-center space-y-1" style={{ color: "#fca5a5" }}>
                <p>{t("auth.notInvited")}</p>
                <p className="text-xs text-balance" style={{ color: soft(0.75) }}>{t("auth.appleRelayHint")}</p>
              </div>
            )}
            {appleError === "closed" && (
              <p role="alert" className="text-sm text-center" style={{ color: "#fca5a5" }}>{t("auth.appleNoAccountYet")}</p>
            )}
            {appleError === "no_email" && (
              <p role="alert" className="text-sm text-center" style={{ color: "#fca5a5" }}>{t("auth.appleNoEmail")}</p>
            )}
            {appleError === "failed" && (
              <p role="alert" className="text-sm text-center" style={{ color: "#fca5a5" }}>{t("auth.appleFailed")}</p>
            )}
            {(googleBack === "closed" || appSignupsClosed) && (
              <p role="alert" className="text-sm text-center" style={{ color: "#fca5a5" }}>{t("auth.noAccountYet")}</p>
            )}
            {(googleFailed || appGoogleFailed) && (
              <p role="alert" className="text-sm text-center" style={{ color: "#fca5a5" }}>{t("auth.googleFailed")}</p>
            )}

            {methods && !methods.google && !methods.devLogin && !mode && (
              <p role="alert" className="text-sm text-center" style={{ color: soft(0.75) }}>{t("auth.none")}</p>
            )}

            {/* Divider */}
            {methods?.google && methods.devLogin && <div className="flex items-center gap-3">
              <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
              <span className="text-xs" style={{ color: soft(0.6) }}>{t("auth.or")}</span>
              <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
            </div>}

            {/* Dev login toggle */}
            {methods?.devLogin && !showDev && (
              <button
                type="button"
                onClick={() => setShowDev(true)}
                className="w-full text-center text-xs py-2.5 rounded-2xl transition-all min-h-11"
                style={{
                  color: "rgba(255,255,255,0.4)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  background: "rgba(255,255,255,0.02)",
                }}
              >
                {methods.needsCode ? t("auth.trial_login") : t("auth.dev_login")}
              </button>
            )}

            {methods?.devLogin && showDev && (
              <form onSubmit={devLogin} className="space-y-3">
                <input
                  type="email"
                  value={devEmail}
                  onChange={(e) => setDevEmail(e.target.value)}
                  placeholder={t("auth.email")}
                  aria-label={t("auth.email")}
                  autoComplete="email"
                  required
                  className="w-full rounded-xl border px-4 py-3 text-sm placeholder:text-white/25 min-h-11"
                  style={{
                    backgroundColor: "rgba(255,255,255,0.04)",
                    borderColor: "rgba(255,255,255,0.08)",
                    color: "#fff",
                  }}
                />
                {methods.needsCode && (
                  <input
                    type="password"
                    value={devCode}
                    onChange={(e) => setDevCode(e.target.value)}
                    placeholder={t("auth.code")}
                    aria-label={t("auth.code")}
                    autoComplete="off"
                    required
                    className="w-full rounded-xl border px-4 py-3 text-sm placeholder:text-white/25 min-h-11"
                    style={{
                      backgroundColor: "rgba(255,255,255,0.04)",
                      borderColor: "rgba(255,255,255,0.08)",
                      color: "#fff",
                    }}
                  />
                )}
                {error && (
                  <p role="alert" className="text-sm text-center" style={{ color: "#f87171" }}>{error}</p>
                )}
                <button
                  type="submit"
                  disabled={busy || !devEmail}
                  className="w-full font-semibold rounded-xl py-3 disabled:opacity-40 transition-all active:scale-[0.98] min-h-11"
                  style={{
                    background: `linear-gradient(135deg, ${mix(primary, "#ffffff", 0.1, 0.5)} 0%, ${mix(secondary, "#ffffff", 0.1, 0.4)} 100%)`,
                    border: "1px solid rgba(255,255,255,0.1)",
                    color: "#fff",
                  }}
                >
                  {t("auth.login")}
                </button>
              </form>
            )}

            {/* Apple information and links readable before signing in. The owner removed the separate
                Google-data sentence on 2026-12-06; its details remain in the privacy policy. */}
            <div className="text-center text-xs text-balance" style={{ color: soft(0.75) }}>
              {mode && <p className="mt-1">{t("land.signinDataApple")}</p>}
              {/* On a phone the two links are one line of text with a 44 px touch area each (tap-area)
                  rather than a 44 px row, so the card leaves Termie her place (see the section above). */}
              <div className="mt-1 md:mt-0 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 md:gap-x-2">
                <a
                  href={withBase(legalPath("privacy", "th"))}
                  className="tap-area inline-flex items-center justify-center md:min-h-11 md:px-2 font-semibold underline underline-offset-2"
                  style={{ color: "#fff" }}
                >
                  {t("legal.privacy")}
                </a>
                {/* The support page (client/src/support/), readable before signing in. */}
                <a
                  href={withBase(lang === "en" ? "/support/en/" : "/support/")}
                  className="tap-area inline-flex items-center justify-center md:min-h-11 md:px-2 font-semibold underline underline-offset-2"
                  style={{ color: "#fff" }}
                >
                  {t("support.link")}
                </a>
              </div>
            </div>

            {/* The App Review sign-in (D16): one fixed account for Apple's and Google's reviewers, only
                inside the apps and only when the server has it on. Quiet, at the very bottom. */}
            {inApp && methods?.review && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => { setShowReview((v) => !v); setReviewError(""); }}
                  aria-expanded={showReview}
                  className="text-xs min-h-11 px-2"
                  style={{ color: soft(0.65) }}
                >
                  {t("auth.review.open")}
                </button>
                {showReview && (
                  <form onSubmit={reviewLogin} className="space-y-3 mt-2 text-left">
                    <input
                      type="email"
                      value={reviewEmail}
                      onChange={(e) => setReviewEmail(e.target.value)}
                      placeholder={t("auth.email")}
                      aria-label={t("auth.email")}
                      autoComplete="username"
                      required
                      className="w-full rounded-xl border px-4 py-3 text-sm placeholder:text-white/25 min-h-11"
                      style={{ backgroundColor: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.08)", color: "#fff" }}
                    />
                    <input
                      type="password"
                      value={reviewPassword}
                      onChange={(e) => setReviewPassword(e.target.value)}
                      placeholder={t("auth.password")}
                      aria-label={t("auth.password")}
                      autoComplete="current-password"
                      required
                      className="w-full rounded-xl border px-4 py-3 text-sm placeholder:text-white/25 min-h-11"
                      style={{ backgroundColor: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.08)", color: "#fff" }}
                    />
                    {reviewError && <p role="alert" className="text-sm text-center" style={{ color: "#f87171" }}>{reviewError}</p>}
                    <button
                      type="submit"
                      disabled={busy || !reviewEmail || !reviewPassword}
                      className="w-full font-semibold rounded-xl py-3 disabled:opacity-40 transition-all active:scale-[0.98] min-h-11"
                      style={{ border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", color: "#fff" }}
                    >
                      {t("auth.review.submit")}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Website only: university theme, then both store buttons with one shared availability note. */}
        {!inApp && <div data-store-promo className="mt-2.5 md:mt-4 space-y-3">
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="w-full flex items-center justify-center gap-2 text-sm px-3 py-3 rounded-2xl transition-all active:scale-[0.98] min-h-11"
            style={{
              color: soft(0.75),
              border: "1px solid rgba(255,255,255,0.1)",
              background: "rgba(255,255,255,0.05)",
            }}
          >
            <Icon name="graduationCap" size={18} />
            {uni ? t("uni.change") : t("uni.choose")}
          </button>
          <StoreButtons compact signupsOpen={signupsOpen} />
        </div>}
        {/* On a phone too short for Termie beside the column (termieLow) she stands below the fold:
            a small link in the column says the same and does the same. */}
        {!inApp && termieLow && (
          <button
            ref={cue}
            type="button"
            onClick={scrollToGuide}
            className="flex md:hidden mx-auto mt-4 items-center gap-1 rounded-xl px-4 min-h-11 text-sm font-semibold"
            style={{ color: sceneTime === "day" ? "#fcd34d" : BRAND.secondary }}
          >
            {t("land.seeFeatures")}
            <Icon name="chevronDown" size={18} />
          </button>
        )}

        {/* Bottom text: school colours (as the university names them). With none to name, on a phone
            the empty block is left out so it adds no height; from md it keeps its place as before. */}
        <div className={`${look ? "" : "hidden md:block "}text-center text-xs mt-5 space-y-1`} style={{ color: soft(0.65) }}>
          {look && (
            <>
              <p title={approx ? t("uni.approx") : undefined}>
                {lang === "th" ? look.colourTh : look.colourEn}
                {approx && " *"}
              </p>
              {approx && <p style={{ color: soft(0.58) }}>* {t("uni.approx")}</p>}
            </>
          )}
        </div>
      </div>
      {!inApp && <PhoneShot shot="today" className="hidden md:block w-[270px] shrink-0 animate-slide-up" />}
      </div>

      {/* The way down to what the app does (owner 2026-11-27): Termie up close in the corner, asking to
          be clicked. Not a jump: the page glides all the way down to the trailhead, where the trail
          begins and she introduces herself. On a phone she stands above the browser's bars unless the
          column needs the room (termieLow). */}
      {!inApp && <TermieCallout label={t("land.termie.call")} onClick={scrollToGuide} inView={!termieLow} />}
    </section>

      {!inApp && <LandingMore
        signupsOpen={signupsOpen}
        onSignIn={() => {
          const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
          document.getElementById("top")?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
          summitHeading.current?.focus({ preventScroll: true });
        }}
      />}

      {!inApp && picking && (
        <UniversityPicker current={uni} onPick={chooseUni} onClose={() => setPicking(false)} />
      )}

      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-20px) scale(1.05); }
        }
        .termie-call { animation: termie-rise .7s cubic-bezier(.2,.9,.3,1.2) .8s both; }
        /* her own focus ring, inside her box: the first screen clips anything outside it */
        .termie-call:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
        @keyframes termie-rise { from { transform: translateY(40%); opacity: 0; } to { transform: none; opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .termie-call { animation: none; } }
      `}</style>
    </div>
  );
}
