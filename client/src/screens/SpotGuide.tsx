import { useEffect, useState } from "react";
import { BASE, withBase } from "../base.ts";
import { appName } from "../brand.ts";

type MediaClip = { file: string; mobileFile?: string; title: string; caption: string };
type MediaShot = { file: string; mobileFile?: string; title: string; caption: string };
type DeviceView = "mobile" | "desktop";
type PointsRow = { activity: string; reward: string };
type GuideSection = {
  id: string;
  title: string;
  lead: string;
  bullets?: string[];
  pointsRows?: PointsRow[];
  clips?: MediaClip[];
  shots?: MediaShot[];
};
type GuidePayload = {
  viewerEmail: string;
  guide: {
    title: string;
    subtitle: string;
    badge: string;
    intro: string;
    namingTip: string;
    sections: GuideSection[];
  };
};

export default function SpotGuide() {
  const [data, setData] = useState<GuidePayload | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [deviceView, setDeviceView] = useState<DeviceView>("mobile");

  useEffect(() => {
    document.title = `${appName("th")} — คู่มือส่วนตัว`;
    let active = true;
    fetch(`${BASE}/api/spot-guide`, { credentials: "include" })
      .then(async (res) => {
        if (!active) return;
        setStatus(res.status);
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
          setErrorCode(j.code ?? null);
          throw new Error(j.error ?? "ไม่สามารถเปิดดูหน้านี้ได้");
        }
        return (await res.json()) as GuidePayload;
      })
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6" style={{ backgroundColor: "var(--bg-base)", color: "var(--text-secondary)" }}>
        กำลังตรวจสอบสิทธิ์การเข้าถึง...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6" style={{ backgroundColor: "var(--bg-base)" }}>
        <div
          className="max-w-md w-full rounded-3xl border p-6 shadow-sm space-y-4 text-center"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)" }}
        >
          <div className="text-3xl" aria-hidden="true">🔒</div>
          <h1 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>
            {status === 401
              ? "กรุณาเข้าสู่ระบบก่อนเปิดดูหน้านี้"
              : errorCode === "PRIVACY_NOTICE_REQUIRED"
                ? "กรุณากดยอมรับประกาศความเป็นส่วนตัวก่อนใช้งาน"
                : "เฉพาะผู้ได้รับอนุญาตเท่านั้น"}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {error ?? "คู่มือนี้ถูกจำกัดสิทธิ์เฉพาะบัญชีที่ได้รับอนุญาต"}
          </p>
          {(status === 401 || errorCode === "PRIVACY_NOTICE_REQUIRED") && (
            <div className="space-y-3 pt-1">
              <div
                className="rounded-2xl border p-3.5 text-xs leading-relaxed text-left"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border)", color: "var(--text-secondary)" }}
              >
                หากเปิดลิงก์นี้จากแชต LINE บนมือถือแล้วกดเข้าสู่ระบบ Google ไม่ผ่าน ให้แตะเมนูมุมขวา/ล่าง{" "}
                <strong style={{ color: "var(--text-primary)" }}>“เปิดใน Safari / Chrome”</strong>{" "}
                เพื่อเข้าสู่ระบบด้วยบัญชีของคุณ แล้วกลับมาหน้านี้อีกครั้งค่ะ
              </div>
              <div className="flex flex-wrap gap-2 justify-center">
                <a
                  href={withBase("/")}
                  className="inline-flex items-center justify-center rounded-xl px-4 min-h-11 text-sm font-semibold"
                  style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                >
                  เข้าสู่ระบบ {appName("th")}
                </a>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center justify-center rounded-xl border px-4 min-h-11 text-sm font-medium"
                  style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
                >
                  โหลดหน้านี้ใหม่
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const { guide, viewerEmail } = data;

  return (
    <div className="min-h-dvh pb-16" style={{ backgroundColor: "var(--bg-base)", color: "var(--text-primary)" }}>
      <header
        className="sticky top-0 z-20 border-b backdrop-blur-md"
        style={{ backgroundColor: "color-mix(in srgb, var(--bg-surface) 92%, transparent)", borderColor: "var(--border)" }}
      >
        <div className="max-w-4xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold shrink-0"
              style={{ backgroundColor: "var(--accent-light)", color: "var(--accent-text)" }}
            >
              {guide.badge}
            </span>
            <span className="text-xs truncate" style={{ color: "var(--text-tertiary)" }}>
              {viewerEmail}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <div
              role="group"
              aria-label="สลับมุมมองภาพและคลิป"
              className="inline-flex items-center rounded-xl border p-0.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border)" }}
            >
              <button
                type="button"
                aria-pressed={deviceView === "mobile"}
                onClick={() => setDeviceView("mobile")}
                className="rounded-lg px-2.5 py-1 transition-colors"
                style={
                  deviceView === "mobile"
                    ? { backgroundColor: "var(--accent)", color: "#fff" }
                    : { color: "var(--text-secondary)" }
                }
              >
                📱 มือถือ
              </button>
              <button
                type="button"
                aria-pressed={deviceView === "desktop"}
                onClick={() => setDeviceView("desktop")}
                className="rounded-lg px-2.5 py-1 transition-colors"
                style={
                  deviceView === "desktop"
                    ? { backgroundColor: "var(--accent)", color: "#fff" }
                    : { color: "var(--text-secondary)" }
                }
              >
                💻 คอมพิวเตอร์
              </button>
            </div>
            <a
              href={withBase("/")}
              className="text-xs font-semibold rounded-xl border px-3 py-1.5 shrink-0"
              style={{ borderColor: "var(--border)", color: "var(--accent-text)" }}
            >
              กลับเข้าแอป →
            </a>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-6 sm:pt-8 space-y-8">
        {/* Hero */}
        <section
          className="rounded-3xl border p-6 sm:p-8 shadow-sm space-y-4"
          style={{
            background: "linear-gradient(135deg, color-mix(in srgb, var(--accent-light) 65%, var(--bg-surface)), var(--bg-surface))",
            borderColor: "var(--border)",
          }}
        >
          <h1 className="text-2xl sm:text-3xl font-bold leading-snug">{guide.title}</h1>
          <p className="text-sm font-medium" style={{ color: "var(--accent-text)" }}>
            {guide.subtitle}
          </p>
          <p className="text-base leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {guide.intro}
          </p>
          <div
            className="rounded-2xl border px-4 py-3 text-sm leading-relaxed"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)", color: "var(--text-secondary)" }}
          >
            💡 {guide.namingTip}
          </div>
        </section>

        {/* Sections */}
        {guide.sections.map((sec) => (
          <section
            key={sec.id}
            className="rounded-3xl border p-5 sm:p-7 shadow-sm space-y-5"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border)" }}
          >
            <div className="space-y-2">
              <h2 className="text-xl font-bold leading-snug">{sec.title}</h2>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {sec.lead}
              </p>
            </div>

            {sec.bullets && sec.bullets.length > 0 && (
              <ul className="space-y-2.5 text-sm sm:text-base leading-relaxed" style={{ color: "var(--text-primary)" }}>
                {sec.bullets.map((b, i) => (
                  <li
                    key={i}
                    className="rounded-2xl border px-4 py-3 flex items-start gap-2.5"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border)" }}
                  >
                    <span className="shrink-0 font-bold" style={{ color: "var(--accent-text)" }}>
                      •
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}

            {sec.pointsRows && sec.pointsRows.length > 0 && (
              <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border)" }}>
                <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                  {sec.pointsRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-sm"
                      style={{ backgroundColor: idx % 2 === 0 ? "var(--bg-elevated)" : "var(--bg-surface)" }}
                    >
                      <span style={{ color: "var(--text-primary)" }}>{row.activity}</span>
                      <span className="font-semibold shrink-0" style={{ color: "var(--accent-text)" }}>
                        {row.reward}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {sec.clips && sec.clips.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {sec.clips.map((clip) => {
                  const chosenFile = deviceView === "mobile" && clip.mobileFile ? clip.mobileFile : clip.file;
                  const isMobileAsset = deviceView === "mobile" && Boolean(clip.mobileFile);
                  return (
                    <div
                      key={clip.file}
                      className="rounded-2xl border p-3.5 space-y-3 flex flex-col"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border)" }}
                    >
                      <div className={isMobileAsset ? "w-full max-w-[270px] sm:max-w-[290px] mx-auto" : "w-full"}>
                        <video
                          key={chosenFile}
                          controls
                          playsInline
                          preload="metadata"
                          className={
                            isMobileAsset
                              ? "w-full rounded-[22px] border shadow-sm bg-black/5"
                              : "w-full rounded-xl border bg-black/5"
                          }
                          style={{ borderColor: "var(--border)" }}
                          src={withBase(`/api/spot-guide/media/${chosenFile}`)}
                        />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold">{clip.title}</h3>
                        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                          {clip.caption}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {sec.shots && sec.shots.length > 0 && (
              <div className={deviceView === "mobile" ? "grid grid-cols-1 md:grid-cols-2 gap-4 pt-1" : "grid grid-cols-1 gap-5 pt-1"}>
                {sec.shots.map((shot) => {
                  const chosenFile = deviceView === "mobile" && shot.mobileFile ? shot.mobileFile : shot.file;
                  const isMobileAsset = deviceView === "mobile" && Boolean(shot.mobileFile);
                  const spanWide = deviceView === "mobile" && !isMobileAsset;
                  return (
                    <figure
                      key={shot.file}
                      className={`rounded-2xl border p-3.5 space-y-3 ${spanWide ? "md:col-span-2" : ""}`}
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border)" }}
                    >
                      <div className={isMobileAsset ? "w-full max-w-[270px] sm:max-w-[290px] mx-auto" : "w-full"}>
                        <img
                          loading="lazy"
                          src={withBase(`/api/spot-guide/media/${chosenFile}`)}
                          alt={shot.title}
                          className={isMobileAsset ? "w-full rounded-[22px] border shadow-sm" : "w-full rounded-xl border"}
                          style={{ borderColor: "var(--border)" }}
                        />
                      </div>
                      <figcaption className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold">{shot.title}</span>
                          {spanWide && (
                            <span
                              className="text-[11px] rounded-full px-2 py-0.5 shrink-0"
                              style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-tertiary)" }}
                            >
                              ตัวอย่างบนจอคอมฯ
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                          {shot.caption}
                        </p>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </main>
    </div>
  );
}
