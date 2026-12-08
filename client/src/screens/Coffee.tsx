import { useEffect, useState } from "react";
import { withBase } from "../base.ts";
import { APP_STORE_URL, inNativeApp } from "../native.ts";
import { ThemeProvider, ThemeToggle } from "../components/ui.tsx";
import { LanguageProvider, LanguageToggle, useT } from "../i18n.tsx";
import Logo from "../components/Logo.tsx";
import Icon from "../components/Icon.tsx";
import { NongTerm } from "../components/NongTerm.tsx";

/**
 * Web-only voluntary PromptPay support page (/coffee).
 * Never rendered inside the iOS or Android native apps (App Store 3.1.1 / Google Play compliance).
 */
export default function Coffee() {
  useEffect(() => {
    if (inNativeApp()) window.location.replace(withBase("/"));
  }, []);
  if (inNativeApp()) return null;
  return (
    <ThemeProvider>
      <LanguageProvider>
        <CoffeePage />
      </LanguageProvider>
    </ThemeProvider>
  );
}

function CoffeePage() {
  const { t, lang } = useT();
  const app = t("app.name");
  const th = lang === "th";
  const [saving, setSaving] = useState(false);

  async function saveQr() {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch(withBase("/support-qr.jpg"));
      const blob = await res.blob();
      const file = new File([blob], "termtrail-promptpay-qr.jpg", { type: blob.type || "image/jpeg" });
      if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${app} PromptPay QR` });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "termtrail-promptpay-qr.jpg";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // User cancelled share sheet or fetch failed; QR remains visible to screenshot/save directly.
    } finally {
      setSaving(false);
    }
  }

  return (
    <main
      className="min-h-dvh px-4 py-6 sm:px-6 sm:py-10"
      style={{ backgroundColor: "var(--bg-base)", color: "var(--text-primary)" }}
    >
      <div className="max-w-lg mx-auto space-y-5">
        <header className="flex items-center justify-between gap-3">
          <a
            href={withBase("/")}
            className="inline-flex items-center gap-2 font-bold text-lg no-underline"
            style={{ color: "var(--accent-text)" }}
          >
            <Logo size={28} accent="var(--accent-2, var(--accent-text))" style={{ color: "var(--accent-text)" }} />
            <span>{app}</span>
          </a>
          <div className="flex items-center gap-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>

        <section
          className="rounded-3xl border p-5 sm:p-7 space-y-5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-light)",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div className="flex items-center gap-3">
            <NongTerm pose="wave" className="w-16 sm:w-20 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--accent-text)" }}>
                {th ? "สนับสนุนค่าเซิร์ฟเวอร์และ AI" : "VOLUNTARY SERVER & AI SUPPORT"}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold leading-snug mt-0.5">
                {th ? "ช่วยน้องเทอมดูแลเว็บ ☕" : "Help Nong Term keep the site running"}
              </h1>
            </div>
          </div>

          <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {th
              ? `${app} ตั้งใจทำไว้ให้นักศึกษา ม.รามฯ ทุกคนใช้งานฟรีครบทุกฟีเจอร์เสมอค่ะ แต่ถ้าแอปนี้ช่วยวางแผนการเรียนได้และอยากช่วยสมทบค่าเซิร์ฟเวอร์กับค่า AI ให้น้องเทอม สแกนหรือบันทึกภาพ PromptPay QR ด้านล่างได้ตามสะดวกเลยนะคะ ไม่ต้องเกรงใจและไม่จำเป็นต้องส่งสลิปค่า 💖`
              : `${app} is free for all Ramkhamhaeng University students with every feature included. If it has helped your studies and you'd like to chip in toward server and AI costs, feel free to scan or save the PromptPay QR below — completely optional, no receipt needed.`}
          </p>

          <div
            className="rounded-2xl border p-4 flex flex-col items-center gap-3 text-center"
            style={{ backgroundColor: "#fff", borderColor: "var(--border-light)" }}
          >
            <img
              src={withBase("/support-qr.jpg")}
              alt={th ? "PromptPay QR สำหรับช่วยสนับสนุนค่าเซิร์ฟเวอร์และ AI" : "PromptPay QR code to help support server and AI costs"}
              className="w-full max-w-[300px] h-auto rounded-xl"
            />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={saveQr}
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 min-h-12 text-sm font-semibold disabled:opacity-60"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              <Icon name="download" size={18} />
              <span>{th ? "บันทึกภาพ QR (สำหรับเปิดในแอปธนาคาร)" : "Save QR image (for mobile banking apps)"}</span>
            </button>

            <p className="text-xs leading-relaxed text-center" style={{ color: "var(--text-tertiary)" }}>
              {th
                ? "บนมือถือ: กดบันทึกภาพ QR → เปิดแอปธนาคาร (K PLUS, SCB EASY, Krungthai NEXT ฯลฯ) → สแกน → เลือกรูปจากอัลบั้ม · รองรับทุกธนาคารและไม่เก็บข้อมูลส่วนตัวใด ๆ เพิ่มเติม"
                : "On mobile: tap Save QR image → open your Thai banking app → Scan → pick from Photos. Works with all Thai banks; no personal data is collected."}
            </p>
          </div>
        </section>

        <section
          className="rounded-2xl border p-5 space-y-3"
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-light)" }}
        >
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Icon name="sparkles" size={16} style={{ color: "var(--accent-text)" }} />
            <span>{th ? "วิธีช่วยน้องเทอมแบบฟรี ๆ" : "Free ways to help"}</span>
          </h2>
          <ul className="text-sm space-y-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {APP_STORE_URL && (
              <li>
                {th ? "ให้ดาวและรีวิวแอปบน " : "Rate and review on the "}
                <a
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                  style={{ color: "var(--accent-text)" }}
                >
                  App Store
                </a>
                {th ? " เพื่อช่วยให้เพื่อน ๆ ม.รามฯ ค้นหาเจอง่ายขึ้น" : " so more RU students can find it."}
              </li>
            )}
            <li>
              {th
                ? "แชร์ให้เพื่อนร่วมคณะหรือกลุ่มสาขาได้ลองใช้กัน"
                : "Share with classmates and your major's group chat."}
            </li>
            <li>
              {th
                ? "แจ้งประกาศเปิดวิชาเพิ่มหรือข้อมูลหลักสูตรใหม่ผ่าน LINE OA เพื่อให้อัปเดตตรงกันทั้งสาขา"
                : "Send faculty add-on announcements or curriculum updates via LINE OA so everyone stays accurate."}
            </li>
          </ul>
        </section>

        <div className="text-center pt-1">
          <a
            href={withBase("/")}
            className="inline-flex items-center gap-1.5 text-sm font-medium no-underline min-h-11 px-3"
            style={{ color: "var(--accent-text)" }}
          >
            <Icon name="arrowLeft" size={16} />
            <span>{th ? `กลับไปหน้า ${app}` : `Back to ${app}`}</span>
          </a>
        </div>
      </div>
    </main>
  );
}
