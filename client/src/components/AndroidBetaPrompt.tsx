import { useEffect, useState } from "react";
import { getJSON, postJSON } from "../api.ts";
import { useT } from "../i18n.tsx";

type AndroidBetaStatus = {
  signedUp: boolean;
  status: "pending" | "activated" | null;
  playEmail: string | null;
  spotsTaken: number;
  spotsCap: number;
  spotsRemaining: number;
  open: boolean;
  optInUrl: string;
  playStoreUrl: string;
};

const DISMISS_INVITE_KEY = "termtrail.androidBeta.inviteDismissed.v1";
const SNOOZE_INSTALL_KEY = "termtrail.androidBeta.installSnoozedUntil.v2";
const INSTALL_SNOOZE_COUNT_KEY = "termtrail.androidBeta.installSnoozeCount.v1";
const INSTALLED_CONFIRMED_KEY = "termtrail.androidBeta.installedConfirmed.v1";
const INSTALL_SNOOZE_MS = 24 * 60 * 60 * 1000;
const MAX_INSTALL_REMINDERS = 2;
const GMAIL_RE = /^[a-z0-9._%+-]+@(?:gmail|googlemail)\.com$/i;

function getInstallSnoozeCount(): number {
  try {
    const raw = Number(localStorage.getItem(INSTALL_SNOOZE_COUNT_KEY) || 0);
    if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
    const priorUntil = Number(localStorage.getItem(SNOOZE_INSTALL_KEY) || 0);
    return Number.isFinite(priorUntil) && priorUntil > 0 ? 1 : 0;
  } catch {
    return 0;
  }
}

function isInstallPromptHidden(): boolean {
  try {
    if (localStorage.getItem(INSTALLED_CONFIRMED_KEY) === "1") return true;
    if (getInstallSnoozeCount() >= MAX_INSTALL_REMINDERS) return true;
    const until = Number(localStorage.getItem(SNOOZE_INSTALL_KEY) || 0);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function isAndroidMobileWeb(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  }).Capacitor;
  if (cap?.isNativePlatform?.()) return false;
  const platform = cap?.getPlatform?.();
  if (platform === "android" || platform === "ios") return false;
  return /Android/i.test(navigator.userAgent);
}

export function AndroidBetaPrompt({ userEmail }: { userEmail: string }) {
  const { lang } = useT();
  const isTh = lang === "th";
  const [eligible] = useState(() => isAndroidMobileWeb());
  const [data, setData] = useState<AndroidBetaStatus | null>(null);
  const [emailInput, setEmailInput] = useState(() => (GMAIL_RE.test(userEmail) ? userEmail : ""));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSignedUp, setJustSignedUp] = useState(false);
  const [inviteDismissed, setInviteDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_INVITE_KEY) === "1"; } catch { return false; }
  });
  const [installDismissed, setInstallDismissed] = useState(() => isInstallPromptHidden());
  const [installSnoozeCount, setInstallSnoozeCount] = useState(() => getInstallSnoozeCount());

  useEffect(() => {
    if (!eligible) return;
    let alive = true;
    getJSON<AndroidBetaStatus>("/api/android-beta/status")
      .then((res) => {
        if (!alive) return;
        setData(res);
        if (res.playEmail) setEmailInput(res.playEmail);
      })
      .catch(() => {
        // Non-blocking optional prompt; ignore offline/transient errors quietly.
      });
    return () => { alive = false; };
  }, [eligible]);

  if (!eligible || !data) return null;

  const dismissInvite = () => {
    setInviteDismissed(true);
    try { localStorage.setItem(DISMISS_INVITE_KEY, "1"); } catch { /* ok */ }
  };

  const snoozeInstall = () => {
    const nextCount = Math.max(installSnoozeCount, getInstallSnoozeCount()) + 1;
    setInstallSnoozeCount(nextCount);
    setInstallDismissed(true);
    try {
      localStorage.setItem(INSTALL_SNOOZE_COUNT_KEY, String(nextCount));
      localStorage.setItem(SNOOZE_INSTALL_KEY, String(Date.now() + INSTALL_SNOOZE_MS));
    } catch { /* ok */ }
  };

  const confirmInstalled = () => {
    setInstallDismissed(true);
    try { localStorage.setItem(INSTALLED_CONFIRMED_KEY, "1"); } catch { /* ok */ }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!GMAIL_RE.test(cleaned)) {
      setError(
        isTh
          ? "กรุณากรอกอีเมล @gmail.com ที่ใช้ล็อกอิน Google Play Store บนเครื่อง Android ค่ะ"
          : "Please enter the @gmail.com address signed into Google Play Store on your Android device.",
      );
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const updated = await postJSON<AndroidBetaStatus>("/api/android-beta/signup", { playEmail: cleaned });
      setData(updated);
      setJustSignedUp(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(
        msg ||
          (isTh
            ? "ไม่สามารถลงทะเบียนได้ในขณะนี้ กรุณาลองใหม่อีกครั้งค่ะ"
            : "Could not submit your sign-up right now. Please try again."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Phase 2: Activated tester -> show 3-step Google Play opt-in & download guide (at most 2 times total)
  if (data.signedUp && data.status === "activated" && !installDismissed) {
    const isFinalReminder = installSnoozeCount >= MAX_INSTALL_REMINDERS - 1;
    const dismissLabel = isFinalReminder
      ? (isTh ? "ปิดไว้ก่อน" : "Dismiss")
      : (isTh ? "ไว้เตือนใหม่พรุ่งนี้" : "Remind me tomorrow");
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="android-beta-install-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
        style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      >
        <div
          className="w-full max-w-md rounded-2xl p-5 shadow-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-light)",
            color: "var(--text-primary)",
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span
                className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full mb-2"
                style={{ backgroundColor: "var(--accent-soft, rgba(37,99,235,0.12))", color: "var(--accent)" }}
              >
                {isTh ? "สิทธิ์ Android Beta เปิดให้แล้ว!" : "Android Beta Access Ready!"}
              </span>
              <h2 id="android-beta-install-title" className="text-lg font-bold leading-snug">
                {isTh ? "วิธีติดตั้งแอป Termtrail (Android Beta)" : "How to install Termtrail (Android Beta)"}
              </h2>
            </div>
            <button
              type="button"
              onClick={snoozeInstall}
              aria-label={dismissLabel}
              className="text-sm px-2 py-1 rounded-lg opacity-70 hover:opacity-100"
              style={{ color: "var(--text-secondary)" }}
            >
              ✕
            </button>
          </div>

          <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {isTh ? (
              <>
                เพิ่มอีเมล <strong style={{ color: "var(--text-primary)" }}>{data.playEmail}</strong> เข้ากลุ่มทดสอบ Google Play เรียบร้อยแล้วค่ะ ทำตาม 3 ขั้นตอนนี้ได้เลย:
              </>
            ) : (
              <>
                <strong style={{ color: "var(--text-primary)" }}>{data.playEmail}</strong> has been added to the Google Play test list. Follow these 3 steps:
              </>
            )}
          </p>

          <ol className="mt-3 space-y-2.5 text-sm leading-relaxed" style={{ color: "var(--text-primary)" }}>
            <li className="rounded-xl p-3 border" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}>
              <div className="font-semibold">
                {isTh ? "1. กดรับสิทธิ์ทดสอบบน Google Play" : "1. Opt in as a tester on Google Play"}
              </div>
              <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {isTh
                  ? "ล็อกอินด้วยอีเมลด้านบน แล้วแตะปุ่ม \"เข้าร่วมเป็นนักทดสอบ\" (Become a tester)"
                  : "Sign in with the Gmail above and tap \"Become a tester\"."}
              </div>
              <a
                href={data.optInUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center justify-center w-full py-2 px-3 rounded-lg text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {isTh ? "เปิดหน้ากดรับสิทธิ์ทดสอบ" : "Open Tester Opt-In Page"}
              </a>
            </li>

            <li className="rounded-xl p-3 border" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}>
              <div className="font-semibold">
                {isTh ? "2. ดาวน์โหลดแอปจาก Google Play Store" : "2. Download from Google Play Store"}
              </div>
              <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {isTh
                  ? "หลังกดรับสิทธิ์แล้ว เปิดหน้า Play Store เพื่อติดตั้งแอป Termtrail (หากยังไม่ขึ้นให้รอ 1–2 นาทีแล้วรีเฟรช)"
                  : "After opting in, open the Play Store link to install Termtrail (wait 1–2 min if it does not appear immediately)."}
              </div>
              <a
                href={data.playStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center justify-center w-full py-2 px-3 rounded-lg text-sm font-semibold border"
                style={{ borderColor: "var(--accent)", color: "var(--accent)" }}
              >
                {isTh ? "เปิด Google Play Store" : "Open Google Play Store"}
              </a>
            </li>

            <li className="rounded-xl p-3 border" style={{ borderColor: "var(--border-light)", backgroundColor: "var(--bg-base)" }}>
              <div className="font-semibold">
                {isTh ? "3. เปิดใช้งานและเก็บแอปไว้ในเครื่อง 14 วัน" : "3. Keep the app installed for 14 days"}
              </div>
              <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {isTh
                  ? "Google กำหนดให้มีผู้ทดสอบต่อเนื่อง 14 วัน เพื่อปลดล็อกให้เพื่อนๆ ชาวรามทุกคนดาวน์โหลดได้ทั่วไป ขอบคุณมากๆ ค่ะ!"
                  : "Google requires continuous closed testing for 14 days to unlock the public Play Store launch for everyone. Thank you!"}
              </div>
            </li>
          </ol>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={snoozeInstall}
              className="flex-1 py-2 rounded-lg text-sm font-medium border"
              style={{ borderColor: "var(--border-light)", color: "var(--text-secondary)" }}
            >
              {dismissLabel}
            </button>
            <button
              type="button"
              onClick={confirmInstalled}
              className="py-2 px-3 rounded-lg text-xs font-medium"
              style={{ color: "var(--text-tertiary)" }}
            >
              {isTh ? "ติดตั้งแล้ว" : "Already installed"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 1b: Immediate confirmation right after volunteering (pending Play Console whitelist)
  if (data.signedUp && justSignedUp) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="android-beta-thanks-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
        style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      >
        <div
          className="w-full max-w-md rounded-2xl p-5 shadow-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-light)",
            color: "var(--text-primary)",
          }}
        >
          <span
            className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full mb-2"
            style={{ backgroundColor: "var(--accent-soft, rgba(37,99,235,0.12))", color: "var(--accent)" }}
          >
            {isTh ? "ลงทะเบียนเรียบร้อยแล้ว" : "You're on the list"}
          </span>
          <h2 id="android-beta-thanks-title" className="text-lg font-bold">
            {isTh ? "ขอบคุณที่ร่วมทดสอบ Termtrail Android Beta!" : "Thanks for joining Termtrail Android Beta!"}
          </h2>
          <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {isTh ? (
              <>
                ระบบบันทึกอีเมล <strong style={{ color: "var(--text-primary)" }}>{data.playEmail}</strong> เรียบร้อยแล้ว ทีมงานจะเพิ่มสิทธิ์เข้ากลุ่มทดสอบ Google Play ให้ภายในวันนี้ พอเปิดสิทธิ์แล้ว ปุ่มรับสิทธิ์และวิธีติดตั้ง 3 ขั้นตอนจะเด้งขึ้นมาให้ทันทีเมื่อเปิด Termtrail ครั้งถัดไปค่ะ
              </>
            ) : (
              <>
                We saved <strong style={{ color: "var(--text-primary)" }}>{data.playEmail}</strong>. We will add your Gmail to the Google Play test list today — as soon as your access is live, the 3-step download guide will appear right here the next time you open Termtrail.
              </>
            )}
          </p>
          <button
            type="button"
            onClick={() => setJustSignedUp(false)}
            className="mt-4 w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white"
            style={{ backgroundColor: "var(--accent)" }}
          >
            {isTh ? "โอเค กลับไปอ่านหนังสือต่อ" : "Got it, back to studying"}
          </button>
        </div>
      </div>
    );
  }

  // Phase 1a: Volunteer recruitment popup (only when not signed up, spots < 30, and not dismissed)
  if (data.signedUp || !data.open || inviteDismissed) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-beta-invite-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-5 shadow-xl border"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-light)",
          color: "var(--text-primary)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full mb-2"
              style={{ backgroundColor: "var(--accent-soft, rgba(37,99,235,0.12))", color: "var(--accent)" }}
            >
              {isTh
                ? `Android Beta · เหลือ ${data.spotsRemaining}/${data.spotsCap} สิทธิ์`
                : `Android Beta · ${data.spotsRemaining}/${data.spotsCap} spots left`}
            </span>
            <h2 id="android-beta-invite-title" className="text-lg font-bold leading-snug">
              {isTh ? "อยากลองใช้แอป Termtrail บน Android ก่อนใครไหม?" : "Want to beta test the Termtrail Android app?"}
            </h2>
          </div>
          <button
            type="button"
            onClick={dismissInvite}
            aria-label={isTh ? "ปิด" : "Close"}
            className="text-sm px-2 py-1 rounded-lg opacity-70 hover:opacity-100"
            style={{ color: "var(--text-secondary)" }}
          >
            ✕
          </button>
        </div>

        <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {isTh
            ? `เรากำลังเปิดรับอาสาสมัคร ${data.spotsCap} คนแรกที่ใช้ Android มาช่วยทดลองแอปผ่าน Google Play Store และคงแอปไว้ในเครื่อง 14 วัน เพื่อปลดล็อกให้ชาวรามทุกคนโหลดใช้งานได้ทั่วไปค่ะ`
            : `We're inviting the first ${data.spotsCap} Android volunteers to test the native app via Google Play and keep it installed for 14 days so we can unlock the public Play Store release for everyone.`}
        </p>

        <form onSubmit={handleJoin} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="android-beta-gmail"
              className="block text-xs font-semibold mb-1"
              style={{ color: "var(--text-secondary)" }}
            >
              {isTh ? "อีเมล Gmail ที่ใช้กับ Google Play Store" : "Gmail address used on Google Play Store"}
            </label>
            <input
              id="android-beta-gmail"
              type="email"
              required
              autoComplete="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="example@gmail.com"
              className="w-full px-3 py-2.5 rounded-xl border text-sm"
              style={{
                backgroundColor: "var(--bg-base)",
                borderColor: "var(--border-light)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          {error && (
            <p className="text-xs font-medium" style={{ color: "#dc2626" }}>
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {submitting
                ? (isTh ? "กำลังลงทะเบียน..." : "Signing up...")
                : (isTh ? "ใช่ อยากร่วมทดสอบ Android Beta" : "Yes, I'd like to beta test Android")}
            </button>
            <button
              type="button"
              onClick={dismissInvite}
              className="py-2.5 px-4 rounded-xl text-sm font-medium border"
              style={{ borderColor: "var(--border-light)", color: "var(--text-secondary)" }}
            >
              {isTh ? "ไว้ก่อน" : "Not now"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
