/**
 * The front page's lower half, under the sign-in card (screens/Login.tsx): what the app does,
 * shown with screenshots of the app itself, the phone apps, and a last button to sign in or
 * create an account.
 *
 * Every claim here describes a screen the app has. Keep it that way: no feature that is only
 * planned, and nothing about the university that the app does not take from its documents.
 *
 * The screenshots are client/public/landing/<th|en>/<name>.webp, made by
 * `node scripts/landing-shots.mjs <local copy>` from a made-up student. Take them again after
 * a screen they show changes.
 */
import { useT } from "../i18n.tsx";
import { inNativeApp, APP_STORE_URL, GOOGLE_PLAY_URL } from "../native.ts";
import { withBase } from "../base.ts";
import SupportContact from "./SupportContact.tsx";
import Icon from "./Icon.tsx";
import { PhoneDemo, type NotesDemo } from "./LandingNotesDemo.tsx";
import { TrailFriend } from "./TrailFriend.tsx";
import { NongTerm, SpeechBubble } from "./NongTerm.tsx";
import type { NongTermPose } from "../landing/nongTerm.ts";
import type { FriendId } from "../landing/trailFriends.js";
import { legalPath } from "../legal/legalDoc.ts";
import { SUPPORT_EMAIL } from "../support/supportContact.ts";

/**
 * The features with a screenshot, in the order they are shown. The planning comes first (owner
 * 2026-11-16: "the trail planner and auto-scheduling of near-term and long-term activities …
 * that's the killer app"): the whole degree, then the study week, then the rest.
 */
// น้องเทอม presents some of them, standing beside the phone (owner 2026-11-27: "she should be next to
// the screenshots as if she's the one presenting the features"), spread along the whole climb ("should be
// more spread out to the beginning steps as well": the journey starts at the foot of the page): she waves
// beside the map, the first stop up from the trailhead, winks beside the exams, talks through the lecture
// notes and points at the trail planner, the last stop before the summit.
const SHOWN: { shot?: string; demo?: NotesDemo; key: string; icon: string; /** Who waits at this stop (TrailFriend.tsx). */ friend: FriendId; /** Nong Term presenting it (NongTerm.tsx). */ presenter?: NongTermPose }[] = [
  { shot: "trail", key: "trail", icon: "flag", friend: "planner", presenter: "point" },
  { shot: "studyplan", key: "studyplan", icon: "bookOpen", friend: "timekeeper" },
  // The lecture notes that write themselves (owner 2026-11-16: "these are very unique capabilities"),
  // right after the planning. Drawn illustrations until real screenshots are taken (LandingNotesDemo.tsx).
  { demo: "lecture", key: "lecture", icon: "transcript", friend: "listener", presenter: "talk" },
  { demo: "annotate", key: "annotate", icon: "pen", friend: "scribe" },
  { demo: "combine", key: "combine", icon: "notebook", friend: "weaver" },
  { shot: "exams", key: "exams", icon: "fileEdit", friend: "coach", presenter: "wink" },
  { shot: "timetable", key: "timetable", icon: "calendarRange", friend: "conductor" },
  { shot: "map", key: "map", icon: "mapPin", friend: "pathfinder", presenter: "wave" },
];
/** And the rest, as small cards. */
const MORE: { icon: string; key: string }[] = [
  { icon: "target", key: "practice" },
  { icon: "notebook", key: "notes" },
  { icon: "bell", key: "reminders" },
];

/** A screenshot of the app in a phone's outline. */
export function PhoneShot({ shot, className = "" }: { shot: string; className?: string }) {
  const { lang, t } = useT();
  return (
    <div
      className={`rounded-[2.4rem] p-2 ${className}`}
      style={{ background: "linear-gradient(160deg, #3a3760 0%, #17162b 100%)", boxShadow: "0 30px 60px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.08)" }}
    >
      <img
        src={withBase(`/landing/${lang}/${shot}.webp`)}
        alt={t(`land.shot.${shot}`)}
        width={390}
        height={844}
        loading="lazy"
        decoding="async"
        className="block w-full h-auto rounded-[1.9rem]"
      />
    </div>
  );
}

/** A store badge stays a non-link until its verified public listing is available. */
function StoreBadge({ store, compact = false }: { store: "apple" | "google"; compact?: boolean }) {
  const { t } = useT();
  const url = store === "apple" ? APP_STORE_URL : GOOGLE_PLAY_URL;
  const live = url !== null;
  const body = (
    <>
      <span className="hidden sm:block shrink-0"><Icon name="download" size={compact ? 18 : 22} /></span>
      <span className="flex min-w-0 flex-col items-start leading-tight text-left">
        <span className="text-xs opacity-75">{live ? t("land.appStoreSmall") : t("land.appSoonSmall")}</span>
        <span className={compact ? "text-sm font-semibold" : "text-sm sm:text-base font-semibold"}>{store === "apple" ? "App Store" : "Google Play"}</span>
      </span>
    </>
  );
  const cls = `inline-flex min-w-0 items-center justify-center gap-2 rounded-xl border px-2 sm:px-4 ${compact ? "min-h-11" : "min-h-14"}`;
  const style = { backgroundColor: "#000", borderColor: "rgba(255,255,255,0.28)", color: "#fff" };
  return live ? (
    <a href={url!} target="_blank" rel="noopener noreferrer" className={cls} style={style} aria-label={t(store === "apple" ? "land.appStore" : "land.googlePlay")}>
      {body}
    </a>
  ) : (
    <span className={cls} style={{ ...style, opacity: 0.7 }} aria-disabled="true">
      {body}
    </span>
  );
}

/** Kept for callers that need the single badge. The landing page uses the paired stores below. */
export function AppStoreButton({ compact = false }: { compact?: boolean }) {
  return inNativeApp() ? null : <StoreBadge store="apple" compact={compact} />;
}

/** Both stores share one availability caption, across the width of the two badges. */
export function StoreButtons({ compact = false, signupsOpen = true }: { compact?: boolean; signupsOpen?: boolean }) {
  const { t } = useT();
  if (inNativeApp()) return null;
  const waiting = APP_STORE_URL === null || GOOGLE_PLAY_URL === null;
  const iosOnlyLive = APP_STORE_URL !== null && GOOGLE_PLAY_URL === null;
  return (
    <div className="w-full max-w-md" data-store-buttons>
      <div className="grid grid-cols-2 gap-2">
        <StoreBadge store="apple" compact={compact} />
        <StoreBadge store="google" compact={compact} />
      </div>
      {waiting && <p className="mt-2 text-xs leading-relaxed text-center" style={{ color: "rgba(255,255,255,0.68)" }}>
        {t(iosOnlyLive ? "land.storeTimingPlay" : "land.storeTiming")} {t(signupsOpen ? (iosOnlyLive ? "land.storeRegisterPlay" : "land.storeRegister") : "land.storeRegisterLater")}
      </p>}
    </div>
  );
}

/**
 * A stop on the trail (Trail.tsx): a round marker the dotted trail passes through. Each
 * section of the page has one, with that section's icon.
 */
function Stop({ icon, size = 48 }: { icon: string; size?: number }) {
  return (
    <span
      data-trail-stop
      className="relative inline-flex rounded-full items-center justify-center"
      style={{ width: size, height: size, backgroundColor: "#16152d", border: "2px solid #fbbf24", color: "#fbbf24", boxShadow: "0 0 0 6px rgba(251,191,36,0.10), 0 6px 18px rgba(0,0,0,0.35)" }}
    >
      <Icon name={icon} size={Math.round(size * 0.45)} />
    </span>
  );
}

/**
 * A stop with the friend who waits there (TrailFriend.tsx). The trail leaves each stop to one
 * side, the sides alternating down the page; the friend stands on the other, facing the marker.
 * Beside a left-aligned heading (a feature's text on a wide screen) the friend keeps to the
 * right, so the marker stays above the heading's first letter. The trail often arrives from the
 * friend's side: its dots then pass behind the friend, who is drawn above it.
 */
function Milestone({ icon, friend, nth, centred = false }: { icon: string; friend: FriendId; /** Which stop this is, from the top (0 first). */ nth: number; /** The text under it is centred at every width. */ centred?: boolean }) {
  const onLeft = nth % 2 === 1;
  const when = (cls: string, wide: string) => (onLeft ? (centred ? cls : `${cls} ${wide}`) : "");
  return (
    <span className={`inline-flex items-end gap-3 ${when("flex-row-reverse", "md:flex-row")}`}>
      <Stop icon={icon} />
      <TrailFriend id={friend} className={when("-scale-x-100", "md:scale-x-100")} />
    </span>
  );
}

/** Cards that the trail passes behind are solid, so it never runs through their text. */
const SOLID = { backgroundColor: "#1a1934", borderColor: "rgba(255,255,255,0.09)" };

export default function LandingMore({ onSignIn, signupsOpen = true }: { onSignIn: () => void; /** false before the beta: the trailhead button only signs in. */ signupsOpen?: boolean }) {
  const { t, lang } = useT();
  const native = inNativeApp();
  return (
    <div id="features" style={{ background: "linear-gradient(180deg, #24243e 0%, #14132a 30%, #0b0b18 100%)", color: "#fff" }}>
      {/* Everything here sits above the trail, which is drawn behind the whole page. */}
      <section data-trail-row className="relative z-[2] max-w-5xl mx-auto px-9 md:px-6 pt-16 text-center">
        <Milestone icon="flag" friend="guide" nth={0} centred />
        <h2 className="mt-4 text-2xl md:text-4xl font-extrabold tracking-tight">{t("land.featuresTitle")}</h2>
        <p className="text-sm md:text-base mt-2" style={{ color: "rgba(255,255,255,0.6)" }}>{t("land.featuresIntro")}</p>
      </section>

      {/* One feature at a time, a stop each: what it does, beside the screen that does it. */}
      <div className="relative z-[2] max-w-5xl mx-auto px-9 md:px-6 py-14 space-y-20 md:space-y-28">
        {SHOWN.map((f, i) => (
          <section key={f.key} data-trail-row className={`flex flex-col gap-8 ${f.presenter ? "md:gap-40" : "md:gap-16"} items-center ${i % 2 ? "md:flex-row-reverse" : "md:flex-row"}`}>
            <div className="flex-1 max-w-md text-center md:text-left">
              <Milestone icon={f.icon} friend={f.friend} nth={i + 1} />
              <h3 className="mt-4 text-xl md:text-2xl font-bold">{t(`land.f.${f.key}`)}</h3>
              <p className="mt-2 text-sm md:text-base" style={{ color: "rgba(255,255,255,0.66)" }}>{t(`land.f.${f.key}.body`)}</p>
            </div>
            {/* The phone, and (at some stops) Nong Term presenting it: half-length, her waist on the phone's
                foot, overlapping only its frame and the edge of its bottom bar (about 30 px wide, 42 on a phone, where
                she must stay inside a 320 px screen), so the screen she presents stays in view. On a wide screen she stands between the phone and
                the text (in the row's wider gap), so on the phone's left or right as the rows alternate; on a
                phone, where the rows stack, always at its lower left, inside the screen's margin. She is out of
                the layout (absolute), so the trail's measurements of the row do not change. */}
            <div className="relative shrink-0">
              {f.demo
                ? <PhoneDemo kind={f.demo} label={t(`land.f.${f.key}`)} className="w-[230px] md:w-[260px]" />
                : <PhoneShot shot={f.shot!} className="w-[230px] md:w-[260px]" />}
              {f.presenter && (
                <NongTerm pose={f.presenter} className={`absolute bottom-0 w-[88px] md:w-[150px] lg:w-[178px] pointer-events-none right-[calc(100%-42px)] ${i % 2 ? "md:right-auto md:left-[calc(100%-28px)]" : "md:right-[calc(100%-28px)]"}`} />
              )}
            </div>
          </section>
        ))}
      </div>

      <section data-trail-row className="relative z-[2] max-w-5xl mx-auto px-9 md:px-6 pb-8 text-center">
        <Milestone icon="sparkles" friend="giftbearer" nth={SHOWN.length + 1} centred />
        <h2 className="mt-4 text-lg font-bold">{t("land.moreTitle")}</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3 text-left">
          {MORE.map((f) => (
            <li key={f.key} className="rounded-2xl border p-5" style={SOLID}>
              <span className="inline-flex w-10 h-10 rounded-xl items-center justify-center" style={{ backgroundColor: "rgba(251,191,36,0.14)", color: "#fbbf24" }}>
                <Icon name={f.icon} size={20} />
              </span>
              <h3 className="mt-3 font-semibold">{t(`land.f.${f.key}`)}</h3>
              <p className="mt-1 text-sm" style={{ color: "rgba(255,255,255,0.62)" }}>{t(`land.f.${f.key}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      {!native && (
        <section data-trail-row className="relative z-[2] max-w-5xl mx-auto px-9 md:px-6 py-12 text-center">
          <Milestone icon="download" friend="porter" nth={SHOWN.length + 2} centred />
          <div className="mt-4 rounded-3xl border p-4 sm:p-6 md:p-8 flex flex-col lg:flex-row lg:items-center gap-5 text-left" style={SOLID}>
            {/* The app's own icon, as it looks on the Home Screen. */}
            <img src={withBase("/apple-touch-icon.png")} alt="" width={56} height={56} className="w-14 h-14 rounded-2xl shrink-0" />
            <div className="flex-1">
              <h2 className="text-lg font-bold">{t(APP_STORE_URL && GOOGLE_PLAY_URL ? "land.appTitle" : APP_STORE_URL ? "land.appIosLiveTitle" : "land.appSoonTitle")}</h2>
              <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.68)" }}>{t(APP_STORE_URL && GOOGLE_PLAY_URL ? "land.appBody" : APP_STORE_URL ? "land.appIosLiveBody" : "land.appSoonBody")}</p>
            </div>
            <StoreButtons signupsOpen={signupsOpen} />
          </div>
        </section>
      )}

      {/* The trailhead: where the trail starts, on its way up to the sign-in card. */}
      <section className="relative z-[2] max-w-5xl mx-auto px-6 pt-8 pb-16 text-center">
        {/* The start of the journey: น้องเทอม introduces herself as the visitor's trail guide (owner
            2026-11-27); on the way up she presents the features. Termie in the first screen's corner
            glides down to her (Login.tsx). Half-length, fading out below the waist; what she says is in a speech bubble. */}
        <div data-guide-intro className="mb-10 mx-auto max-w-xl flex items-start gap-2 md:gap-3">
          <NongTerm pose="wave" className="nt-fade w-[104px] md:w-[140px] shrink-0" />
          <SpeechBubble tail="left" className="mt-3 md:mt-6 text-sm md:text-base">
            <span className="font-semibold">{t("land.guide.hello")}</span> {t("land.guide.body")}
          </SpeechBubble>
        </div>
        <h2 className="text-xl font-bold">{t("land.readyTitle")}</h2>
        <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.6)" }}>{t("land.readyBody")}</p>
        {/* The last friend, or the first: waiting on the button to walk up with you. */}
        <span className="mt-4 flex justify-center"><TrailFriend id="trailmate" /></span>
        <button
          type="button"
          data-trail-start
          onClick={onSignIn}
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 min-h-12 font-semibold"
          style={{ backgroundColor: "#fff", color: "#24243e", boxShadow: "0 0 0 6px rgba(251,191,36,0.12)" }}
        >
          <Icon name="flag" size={16} />
          {t(signupsOpen ? "land.readyButton" : "land.readyButtonSignIn")}
        </button>
      </section>

      <div className="relative z-[2] max-w-5xl mx-auto px-6 pb-12"><SupportContact landing /></div>

      {/* Who makes it, that the university does not, the privacy, delete-account and support pages (owner
          2026-12-02, decisions 4(h), 15). The browser front page only: inside the apps the sign-in card
          shows only the privacy and support links (STORE_FIX_SPEC D20), and Settings has Delete account. */}
      <footer className="relative z-[2] px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center text-xs" style={{ color: "rgba(255,255,255,0.62)" }}>
        <p>{t("land.footer")}</p>
        <p className="mt-1 text-balance">{t("legal.independent")}</p>
        <nav aria-label={t("legal.links")} className="mt-2 flex flex-wrap justify-center gap-x-4">
          <a href={withBase(legalPath("privacy", "th"))} className="inline-flex items-center min-h-11 px-2 underline underline-offset-2" style={{ color: "#fff" }}>{t("legal.privacy")}</a>
          <a href={withBase(legalPath("delete-account", lang))} className="inline-flex items-center min-h-11 px-2 underline underline-offset-2" style={{ color: "#fff" }}>{t("legal.deletePage")}</a>
          <a href={withBase(lang === "en" ? "/support/en/" : "/support/")} className="inline-flex items-center min-h-11 px-2 underline underline-offset-2" style={{ color: "#fff" }}>{t("support.link")}</a>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center min-h-11 px-2 underline underline-offset-2" style={{ color: "#fff" }}>{SUPPORT_EMAIL}</a>
        </nav>
      </footer>
    </div>
  );
}
