import { useEffect, useMemo, useState } from "react";
import { withBase } from "../base.ts";
import Logo from "../components/Logo.tsx";
import { ThemeProvider, ThemeToggle } from "../components/ui.tsx";
import { LanguageProvider, LanguageToggle, useT } from "../i18n.tsx";
import "./DeveloperDocs.css";

type ChapterMeta = {
  id: string;
  num: string;
  titleEn: string;
  titleTh: string;
  keywords: string;
};

const ACCOUNT_DELETE_ENDPOINT = ["/api", "account", "delete"].join("/");

const CHAPTERS: ChapterMeta[] = [
  { id: "overview", num: "01", titleEn: "System Overview, SLOs & App Surfaces", titleTh: "ภาพรวมระบบ SLO และหน้าจอใช้งานจริง", keywords: "overview slo metrics screenshots today trail studyplan timetable exams map capacitor react sqlite" },
  { id: "architecture", num: "02", titleEn: "Tiered System Architecture", titleTh: "สถาปัตยกรรมระบบแบบแบ่งชั้น (6 Tiers)", keywords: "architecture tiers monolith react express sqlite edge worker cloudflare" },
  { id: "network", num: "03", titleEn: "Network Topology & Zero-Trust Perimeter", titleTh: "โครงข่ายและขอบเขตความปลอดภัย Zero-Trust", keywords: "network topology zero trust cloudflared tunnel quic tailscale wireguard firewall port nas" },
  { id: "hardware", num: "04", titleEn: "Hardware Fleet, Servers & OS Services", titleTh: "คลัสเตอร์ฮาร์ดแวร์ เซิร์ฟเวอร์ และ OS Services", keywords: "hardware fleet server mac mini m5 max gpu workstation nas launchd vram memory" },
  { id: "auth", num: "05", titleEn: "Authentication, Sessions & Cryptography", titleTh: "การยืนยันตัวตน เซสชัน และการเข้ารหัส", keywords: "auth oauth google apple jwks hmac state form_post redeem session cookie timingsafeequal" },
  { id: "security", num: "06", titleEn: "Security, PDPA Compliance & Secrets Vault", titleTh: "ความปลอดภัย PDPA และการจัดการความลับ", keywords: "security pdpa hsts loopback secure_delete vacuum fontsource vapid push consent export delete backup journal" },
  { id: "api", num: "07", titleEn: "HTTP API Reference (Wire Formats)", titleTh: "เอกสาร HTTP API (Request / Response Wire Format)", keywords: "api http rest json health auth me redeem push calendar ics lecture summary quiz line webhook delete" },
  { id: "workers", num: "08", titleEn: "Async Workers & Local AI Pipelines", titleTh: "เวิร์กเกอร์แบบอะซิงโครนัสและท่อ AI ในเครื่อง", keywords: "workers whisper qwen 35b llama-server ground_audit skeptic qa quiz line support sidecar sse" },
  { id: "flows", num: "09", titleEn: "End-to-End User & Operational Flows", titleTh: "แผนภาพลำดับการทำงานฝั่งผู้ใช้และเบื้องหลัง", keywords: "swimlane sequence flow user login push line support factory pdpa restore" },
  { id: "ops", num: "10", titleEn: "Testing, CI/CD, Observability & Standards", titleTh: "การทดสอบ CI/CD การเฝ้าระวัง และมาตรฐานอ้างอิง", keywords: "testing vitest ci cd deploy atomic observability health watchdog rfc standards links" },
];

const APP_SCREENS = [
  {
    file: "today",
    titleEn: "Today Command Center",
    titleTh: "หน้า Today (ศูนย์บัญชาการรายวัน)",
    routes: "GET /api/auth/me · GET /api/enrollments · POST /api/push/pending",
    descEn: "Live daily schedule, exam countdowns, study streak, and direct deep-links into class prep notes & quizzes.",
    descTh: "ตารางเรียนประจำวัน นับถอยหลังวันสอบ และลิงก์ตรงเข้าสู่สรุปเลกเชอร์และแบบฝึกหัด",
  },
  {
    file: "trail",
    titleEn: "Trail to Your Degree (Audit)",
    titleTh: "เส้นทางสู่ปริญญา (Degree Audit)",
    routes: "GET /api/programmes/:id · GET /api/credits · PUT /api/passed",
    descEn: "Deterministic credit-bucket solver validating General Ed, Core, Major, and Free Elective graduation rules.",
    descTh: "ตัวคำนวณหน่วยกิตตามโครงสร้างหลักสูตร แยกหมวดศึกษาทั่วไป วิชาเอก และวิชาเลือกเสรี",
  },
  {
    file: "studyplan",
    titleEn: "Study Plan & Lecture Summaries",
    titleTh: "แผนการอ่านและสรุปเลกเชอร์",
    routes: "GET /api/lectures/summaries/:code/:no · POST /api/lecture-quizzes/start",
    descEn: "Timestamp-grounded lecture digests, student annotations, flashcards, and adaptive practice quizzes.",
    descTh: "สรุปเลกเชอร์อ้างอิงเวลาจริง โน้ตส่วนตัว บัตรคำ และคลังข้อสอบฝึกหัด",
  },
  {
    file: "timetable",
    titleEn: "Timetable & iCalendar Sync",
    titleTh: "ตารางเรียนและซิงก์ปฏิทิน (.ics)",
    routes: "GET /api/courses/search · GET /api/calendar-feed",
    descEn: "Conflict-checked weekly timetable with RFC 5545 tokenized subscription feed for Google/Apple Calendar.",
    descTh: "ตารางเรียนตรวจชนเวลา พร้อมฟีดปฏิทิน RFC 5545 สำหรับซิงก์เข้า Google/Apple Calendar",
  },
  {
    file: "exams",
    titleEn: "Exam Schedule & Room Lookup",
    titleTh: "ตารางสอบและอาคารสอบ",
    routes: "GET /api/exams · GET /api/enrollments",
    descEn: "Midterm/final and e-Testing collision detector with countdown reminders delivered via zero-payload push.",
    descTh: "ตรวจวันสอบชน รองรับ e-Testing พร้อมแจ้งเตือนล่วงหน้าแบบ Zero-Payload Push",
  },
  {
    file: "map",
    titleEn: "Interactive Campus Map",
    titleTh: "แผนที่มหาวิทยาลัยแบบโต้ตอบ",
    routes: "Static client bundle (zero external map trackers)",
    descEn: "Offline-capable building directory mapping course room codes directly to campus coordinates.",
    descTh: "แผนที่อาคารเรียนเชื่อมรหัสห้องเรียนจากตารางเรียน ทำงานได้แม้สัญญาณต่ำโดยไม่ส่งข้อมูลออกนอก",
  },
];

const EXTERNAL_REFS = [
  { title: "RFC 6749 — The OAuth 2.0 Authorization Framework", url: "https://datatracker.ietf.org/doc/html/rfc6749", note: "Authorization Code Flow used for Google OAuth & native Capacitor handoff." },
  { title: "RFC 8292 — Voluntary Application Server Identification (VAPID)", url: "https://datatracker.ietf.org/doc/html/rfc8292", note: "ECDSA P-256 push authentication for Termtrail's zero-payload wake pings." },
  { title: "RFC 5545 — Internet Calendaring and Scheduling (iCalendar)", url: "https://datatracker.ietf.org/doc/html/rfc5545", note: "Standard behind GET /api/calendar-feed (.ics subscription with Asia/Bangkok TZ)." },
  { title: "RFC 6797 — HTTP Strict Transport Security (HSTS)", url: "https://datatracker.ietf.org/doc/html/rfc6797", note: "Enforced at origin via max-age=31536000 in server/src/transport.ts." },
  { title: "RFC 2104 — HMAC: Keyed-Hashing for Message Authentication", url: "https://datatracker.ietf.org/doc/html/rfc2104", note: "HMAC-SHA256 stateless OAuth state tokens & LINE X-Line-Signature checks." },
  { title: "SQLite Write-Ahead Logging (WAL) & PRAGMA secure_delete", url: "https://www.sqlite.org/wal.html", note: "Concurrent non-blocking reads, single-writer ACID durability, zero-fill deletion." },
  { title: "Cloudflare Zero Trust Tunnel Architecture", url: "https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/", note: "Outbound-only QUIC/TLS origin ingress with zero open inbound router ports." },
  { title: "Sign in with Apple REST API & JWKS Verification", url: "https://developer.apple.com/documentation/sign_in_with_apple/fetch_apple_s_public_key_for_verifying_token_signature", note: "RS256 ID token validation against Apple's rotating public JWKS endpoint." },
  { title: "LINE Messaging API — Webhook Signature Verification", url: "https://developers.line.biz/en/docs/messaging-api/receiving-messages/", note: "Raw-body HMAC-SHA256 validation & free Reply Token response semantics." },
  { title: "Tailscale Architecture (WireGuard Mesh Control Plane)", url: "https://tailscale.com/blog/how-tailscale-works", note: "End-to-end encrypted NAT-traversed admin & worker mesh across internal nodes." },
  { title: "Capacitor 8 — Cross-Platform Native Runtime", url: "https://capacitorjs.com/docs", note: "Single React 19 + TypeScript codebase wrapped once for iOS and Android stores." },
  { title: "PDPC Thailand — Personal Data Protection Act B.E. 2562", url: "https://www.pdpc.or.th/", note: "Data minimization, explicit AI consent, portability, erasure & 14-day backup SLA." },
];

function CodeBlock({
  label,
  method,
  methodClass,
  code,
}: {
  label: string;
  method?: string;
  methodClass?: string;
  code: string;
}) {
  return (
    <div className="docs-code-block">
      <div className="docs-code-head">
        <span>
          {method ? <span className={`docs-method ${methodClass ?? "docs-m-get"}`}>{method}</span> : null}
          {label}
        </span>
      </div>
      <pre>{code}</pre>
    </div>
  );
}

function ScreenWireframe({ id }: { id: string }) {
  const stroke = "var(--border-light)";
  const accent = "#4f46e5";
  const teal = "#0d9488";
  const muted = "var(--text-secondary)";
  const primary = "var(--text-primary)";
  const surface = "var(--bg-surface)";
  const base = "var(--bg-base)";

  return (
    <svg className="docs-wireframe" viewBox="0 0 320 190" role="img" aria-label={`${id} UI architectural wireframe`}>
      {/* Browser / App Chrome Frame */}
      <rect x="0" y="0" width="320" height="190" fill={base} />
      <rect x="0" y="0" width="320" height="24" fill={surface} />
      <line x1="0" y1="24" x2="320" y2="24" stroke={stroke} strokeWidth="1" />
      <circle cx="12" cy="12" r="3" fill={muted} opacity="0.45" />
      <circle cx="22" cy="12" r="3" fill={muted} opacity="0.45" />
      <circle cx="32" cy="12" r="3" fill={muted} opacity="0.45" />
      <rect x="46" y="7" width="160" height="10" rx="3" fill={base} stroke={stroke} strokeWidth="0.8" />
      <text x="52" y="14.5" fontSize="6.5" fontFamily="ui-monospace, monospace" fill={muted}>
        termtrail.com/{id === "today" ? "" : id}
      </text>
      <rect x="270" y="7" width="40" height="10" rx="3" fill="rgba(79,70,229,0.12)" stroke={accent} strokeWidth="0.7" />
      <text x="290" y="14.5" textAnchor="middle" fontSize="6" fontWeight="700" fontFamily="ui-monospace, monospace" fill={accent}>
        WIREFRAME
      </text>

      {id === "today" && (
        <g>
          {/* Header greeting + countdown chip */}
          <rect x="14" y="34" width="166" height="24" rx="4" fill={surface} stroke={stroke} strokeWidth="1" />
          <rect x="22" y="41" width="78" height="5" rx="2" fill={primary} opacity="0.7" />
          <rect x="22" y="49" width="118" height="4" rx="2" fill={muted} opacity="0.45" />
          <rect x="188" y="34" width="118" height="24" rx="4" fill="rgba(79,70,229,0.08)" stroke={accent} strokeWidth="1" />
          <text x="247" y="45" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={accent}>NEXT EXAM: 12D</text>
          <text x="247" y="54" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={muted}>VAPID PUSH ARMED</text>
          {/* Week strip */}
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <g key={i}>
              <rect x={14 + i * 42.5} y="66" width="36" height="20" rx="4" fill={i === 2 ? accent : surface} stroke={i === 2 ? accent : stroke} strokeWidth="0.9" />
              <text x={32 + i * 42.5} y="79" textAnchor="middle" fontSize="7" fontWeight="700" fill={i === 2 ? "#fff" : muted}>{d}</text>
            </g>
          ))}
          {/* Schedule cards */}
          <rect x="14" y="94" width="292" height="38" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          <rect x="14" y="94" width="4" height="38" rx="2" fill={accent} />
          <text x="26" y="108" fontSize="7.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={primary}>09:30 · LAW1101 · VPB 401</text>
          <rect x="26" y="115" width="115" height="4" rx="2" fill={muted} opacity="0.45" />
          <rect x="210" y="105" width="42" height="16" rx="3" fill="rgba(79,70,229,0.1)" stroke={accent} strokeWidth="0.8" />
          <text x="231" y="115.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={accent}>NOTES</text>
          <rect x="256" y="105" width="42" height="16" rx="3" fill="rgba(13,148,136,0.1)" stroke={teal} strokeWidth="0.8" />
          <text x="277" y="115.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={teal}>QUIZ</text>

          <rect x="14" y="140" width="292" height="38" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          <rect x="14" y="140" width="4" height="38" rx="2" fill={teal} />
          <text x="26" y="154" fontSize="7.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={primary}>13:30 · POL2109 · SBB 302</text>
          <rect x="26" y="161" width="132" height="4" rx="2" fill={muted} opacity="0.45" />
          <rect x="210" y="151" width="88" height="16" rx="3" fill={base} stroke={stroke} strokeWidth="0.8" />
          <text x="254" y="161.5" textAnchor="middle" fontSize="6" fontFamily="ui-monospace, monospace" fill={muted}>PREP · 869 SUMMARIES</text>
        </g>
      )}

      {id === "trail" && (
        <g>
          {/* Progress header */}
          <rect x="14" y="34" width="292" height="34" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          <text x="24" y="47" fontSize="7.5" fontWeight="700" fill={primary}>DEGREE CREDIT AUDIT · 96 / 132 CREDITS</text>
          <rect x="24" y="54" width="272" height="7" rx="3.5" fill={base} stroke={stroke} strokeWidth="0.8" />
          <rect x="24" y="54" width="198" height="7" rx="3.5" fill={accent} />
          {/* 4 deterministic curriculum buckets */}
          {[
            ["GEN-ED", "30 / 30", "100%", teal, 14, 76],
            ["CORE MAJOR", "42 / 48", "87%", accent, 164, 76],
            ["ELECTIVES", "18 / 36", "50%", accent, 14, 130],
            ["FREE ELEC", "6 / 18", "33%", muted, 164, 130],
          ].map(([label, frac, pct, col, x, y]) => (
            <g key={String(label)}>
              <rect x={Number(x)} y={Number(y)} width="142" height="46" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
              <text x={Number(x) + 10} y={Number(y) + 15} fontSize="7" fontWeight="800" fontFamily="ui-monospace, monospace" fill={primary}>{label}</text>
              <text x={Number(x) + 132} y={Number(y) + 15} textAnchor="end" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={String(col)}>{frac}</text>
              <rect x={Number(x) + 10} y={Number(y) + 23} width="122" height="5" rx="2.5" fill={base} stroke={stroke} strokeWidth="0.7" />
              <rect x={Number(x) + 10} y={Number(y) + 23} width={Number(String(pct).replace("%", "")) * 1.22} height="5" rx="2.5" fill={String(col)} />
              <text x={Number(x) + 10} y={Number(y) + 39} fontSize="6" fontFamily="ui-monospace, monospace" fill={muted}>RULE SOLVER · {pct}</text>
            </g>
          ))}
        </g>
      )}

      {id === "studyplan" && (
        <g>
          {/* Left: Timestamp-grounded lecture summary */}
          <rect x="14" y="34" width="186" height="144" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          <text x="24" y="48" fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={primary}>POL2109 · LECTURE 01</text>
          <rect x="144" y="39" width="48" height="12" rx="3" fill="rgba(13,148,136,0.12)" stroke={teal} strokeWidth="0.7" />
          <text x="168" y="47.5" textAnchor="middle" fontSize="5.8" fontWeight="700" fill={teal}>COV 0.95</text>
          {[0, 1, 2, 3].map((row) => (
            <g key={row}>
              <rect x="24" y={60 + row * 28} width="32" height="12" rx="3" fill="rgba(79,70,229,0.12)" stroke={accent} strokeWidth="0.7" />
              <text x="40" y={68.5 + row * 28} textAnchor="middle" fontSize="6" fontWeight="700" fontFamily="ui-monospace, monospace" fill={accent}>
                {`0${row + 1}:${row * 14 + 10}`}
              </text>
              <rect x="62" y={62 + row * 28} width="126" height="4" rx="2" fill={primary} opacity="0.65" />
              <rect x="62" y={70 + row * 28} width="102" height="3.5" rx="1.5" fill={muted} opacity="0.45" />
            </g>
          ))}
          {/* Right: Quiz + Annotations panel */}
          <rect x="208" y="34" width="98" height="68" rx="5" fill={surface} stroke={accent} strokeWidth="1" />
          <text x="218" y="48" fontSize="7" fontWeight="800" fill={accent}>ADAPTIVE QUIZ</text>
          <rect x="218" y="55" width="78" height="4" rx="2" fill={muted} opacity="0.5" />
          <rect x="218" y="64" width="78" height="12" rx="3" fill={base} stroke={stroke} strokeWidth="0.8" />
          <rect x="218" y="80" width="78" height="12" rx="3" fill="rgba(79,70,229,0.1)" stroke={accent} strokeWidth="0.8" />
          <text x="257" y="88.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={accent}>START 10 Qs</text>

          <rect x="208" y="110" width="98" height="68" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          <text x="218" y="124" fontSize="7" fontWeight="800" fill={primary}>ANNOTATIONS</text>
          <rect x="218" y="132" width="78" height="14" rx="3" fill={base} stroke={stroke} strokeWidth="0.8" />
          <rect x="218" y="152" width="78" height="14" rx="3" fill={base} stroke={stroke} strokeWidth="0.8" />
        </g>
      )}

      {id === "timetable" && (
        <g>
          {/* Sync toolbar */}
          <rect x="14" y="32" width="184" height="20" rx="4" fill={surface} stroke={stroke} strokeWidth="0.9" />
          <text x="22" y="45" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={teal}>0 TIME CONFLICTS DETECTED</text>
          <rect x="204" y="32" width="102" height="20" rx="4" fill="rgba(79,70,229,0.1)" stroke={accent} strokeWidth="0.9" />
          <text x="255" y="45" textAnchor="middle" fontSize="6.3" fontWeight="700" fontFamily="ui-monospace, monospace" fill={accent}>SYNC RFC 5545 .ICS</text>
          {/* Weekly grid */}
          <rect x="14" y="58" width="292" height="120" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          {["MON", "TUE", "WED", "THU", "FRI"].map((day, idx) => (
            <g key={day}>
              <text x={54 + idx * 54} y="71" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={muted}>{day}</text>
              <line x1={27 + idx * 54} y1="76" x2={27 + idx * 54} y2="178" stroke={stroke} strokeWidth="0.7" />
            </g>
          ))}
          <line x1="14" y1="76" x2="306" y2="76" stroke={stroke} strokeWidth="0.8" />
          <line x1="14" y1="110" x2="306" y2="110" stroke={stroke} strokeWidth="0.7" />
          <line x1="14" y1="144" x2="306" y2="144" stroke={stroke} strokeWidth="0.7" />
          <rect x="30" y="80" width="48" height="26" rx="3" fill="rgba(79,70,229,0.16)" stroke={accent} strokeWidth="1" />
          <text x="54" y="95" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={accent}>LAW1101</text>
          <rect x="84" y="114" width="48" height="26" rx="3" fill="rgba(13,148,136,0.16)" stroke={teal} strokeWidth="1" />
          <text x="108" y="129" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={teal}>POL2109</text>
          <rect x="138" y="80" width="48" height="26" rx="3" fill="rgba(79,70,229,0.16)" stroke={accent} strokeWidth="1" />
          <text x="162" y="95" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={accent}>ENG1001</text>
          <rect x="192" y="148" width="48" height="24" rx="3" fill="rgba(13,148,136,0.16)" stroke={teal} strokeWidth="1" />
          <text x="216" y="162" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={teal}>RAM1111</text>
          <rect x="246" y="114" width="54" height="26" rx="3" fill="rgba(79,70,229,0.16)" stroke={accent} strokeWidth="1" />
          <text x="273" y="129" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={accent}>ACC1101</text>
        </g>
      )}

      {id === "exams" && (
        <g>
          {/* Header status */}
          <rect x="14" y="34" width="292" height="22" rx="4" fill="rgba(13,148,136,0.08)" stroke={teal} strokeWidth="0.9" />
          <text x="24" y="48" fontSize="6.8" fontWeight="700" fontFamily="ui-monospace, monospace" fill={teal}>EXAM COLLISION CHECK: PASS (0 OVERLAPS)</text>
          {/* Exam rows */}
          {[
            ["LAW1101", "18 MAR · 09:30", "VPB 401", "FINAL"],
            ["POL2109", "20 MAR · 13:30", "SBB 302", "FINAL"],
            ["RAM1111", "22 MAR · 10:00", "E-TEST LAB", "E-TEST"],
          ].map(([code, dt, room, tag], idx) => (
            <g key={code}>
              <rect x="14" y={64 + idx * 38} width="292" height="32" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
              <text x="24" y={78 + idx * 38} fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={primary}>{code}</text>
              <text x="24" y={89 + idx * 38} fontSize="6.2" fontFamily="ui-monospace, monospace" fill={muted}>{dt}</text>
              <text x="165" y={83 + idx * 38} fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={primary}>{room}</text>
              <rect x="244" y={72 + idx * 38} width="52" height="16" rx="3" fill={tag === "E-TEST" ? "rgba(13,148,136,0.12)" : "rgba(79,70,229,0.12)"} stroke={tag === "E-TEST" ? teal : accent} strokeWidth="0.8" />
              <text x="270" y={82.5 + idx * 38} textAnchor="middle" fontSize="6" fontWeight="700" fontFamily="ui-monospace, monospace" fill={tag === "E-TEST" ? teal : accent}>{tag}</text>
            </g>
          ))}
        </g>
      )}

      {id === "map" && (
        <g>
          {/* Offline schematic grid */}
          <rect x="14" y="34" width="292" height="144" rx="5" fill={surface} stroke={stroke} strokeWidth="1" />
          {/* Roads */}
          <line x1="14" y1="84" x2="306" y2="84" stroke={stroke} strokeWidth="5" />
          <line x1="120" y1="34" x2="120" y2="178" stroke={stroke} strokeWidth="5" />
          <line x1="226" y1="34" x2="226" y2="178" stroke={stroke} strokeWidth="4" />
          {/* Buildings */}
          <rect x="28" y="44" width="74" height="30" rx="3" fill={base} stroke={stroke} strokeWidth="1" />
          <text x="65" y="62" textAnchor="middle" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={muted}>KLB</text>
          <rect x="136" y="44" width="74" height="30" rx="3" fill="rgba(79,70,229,0.14)" stroke={accent} strokeWidth="1.4" />
          <text x="173" y="62" textAnchor="middle" fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={accent}>VPB 401</text>
          <rect x="28" y="98" width="74" height="64" rx="3" fill={base} stroke={stroke} strokeWidth="1" />
          <text x="65" y="133" textAnchor="middle" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={muted}>SBB</text>
          <rect x="136" y="98" width="74" height="38" rx="3" fill={base} stroke={stroke} strokeWidth="1" />
          <text x="173" y="120" textAnchor="middle" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={muted}>VKB</text>
          {/* Pin callout */}
          <circle cx="173" cy="44" r="4.5" fill={accent} />
          <rect x="234" y="98" width="64" height="70" rx="4" fill={base} stroke={teal} strokeWidth="1" />
          <text x="266" y="114" textAnchor="middle" fontSize="6.5" fontWeight="800" fill={teal}>OFFLINE</text>
          <text x="266" y="125" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={muted}>LOCAL SVG</text>
          <text x="266" y="138" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={muted}>0 TRACKERS</text>
          <text x="266" y="151" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={muted}>0 EXT TILES</text>
        </g>
      )}
    </svg>
  );
}

function DocsWiki() {
  const { lang } = useT();
  const isTh = lang === "th";
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState("overview");

  useEffect(() => {
    document.title = isTh
      ? "เอกสารทางเทคนิค (Engineering Wiki) — Termtrail"
      : "Termtrail Engineering Wiki — Public Technical Specification";
  }, [isTh]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0.05 },
    );
    for (const ch of CHAPTERS) {
      const el = document.getElementById(ch.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CHAPTERS;
    return CHAPTERS.filter(
      (c) =>
        c.titleEn.toLowerCase().includes(q) ||
        c.titleTh.toLowerCase().includes(q) ||
        c.keywords.includes(q) ||
        c.num.includes(q),
    );
  }, [query]);

  const visibleSet = useMemo(() => new Set(filteredChapters.map((c) => c.id)), [filteredChapters]);
  const show = (id: string) => visibleSet.has(id);

  return (
    <div className="dev-docs">
      {/* Sticky Topbar */}
      <header className="docs-topbar">
        <div className="docs-topbar-inner">
          <div className="docs-brand-group">
            <a className="docs-brand" href={withBase("/")}>
              <Logo />
              <span>Termtrail</span>
            </a>
            <span className="docs-version-pill">ENGINEERING WIKI · v2/2569</span>
          </div>

          <div className="docs-topbar-actions">
            <input
              type="search"
              className="docs-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isTh ? "กรองบทหรือคำสำคัญ (เช่น OAuth, VAPID)..." : "Filter chapters (e.g. OAuth, VAPID, Qwen)..."}
              aria-label={isTh ? "ค้นหาเอกสาร" : "Filter documentation chapters"}
            />
            <button
              type="button"
              className="docs-btn docs-btn-primary"
              onClick={() => window.print()}
            >
              {isTh ? "พิมพ์ / บันทึก PDF" : "Print / Save PDF"}
            </button>
            <a className="docs-btn" href={withBase("/stats")}>
              {isTh ? "สถิติระบบ" : "Live Stats"}
            </a>
            <a className="docs-btn" href={withBase("/")}>
              {isTh ? "เปิดแอป" : "Open App"}
            </a>
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="docs-shell">
        {/* Left Sticky Wiki Navigation */}
        <aside className="docs-sidebar" aria-label="Documentation chapters">
          <p className="docs-nav-heading">{isTh ? "สารบัญเอกสาร" : "Engineering Wiki"}</p>
          <ul className="docs-nav-list">
            {filteredChapters.map((ch) => (
              <li key={ch.id}>
                <a
                  href={`#${ch.id}`}
                  className="docs-nav-link"
                  data-active={activeId === ch.id ? "true" : "false"}
                >
                  <span className="docs-nav-num">{ch.num}</span>
                  <span>{isTh ? ch.titleTh : ch.titleEn}</span>
                </a>
              </li>
            ))}
          </ul>
        </aside>

        {/* Main Technical Article */}
        <main className="docs-article">
          {/* Document Hero */}
          <section className="docs-hero">
            <p className="docs-kicker">
              TERMTRAIL PUBLIC ARCHITECTURE &amp; SECURITY SPECIFICATION · RFC-GRADE REFERENCE
            </p>
            <h1>
              {isTh
                ? "เอกสารสถาปัตยกรรมระบบ ความปลอดภัย และ API ของ Termtrail"
                : "Termtrail System Architecture, Security & Protocol Reference"}
            </h1>
            <p className="docs-hero-lead">
              {isTh
                ? "คู่มือทางเทคนิคฉบับสมบูรณ์สำหรับวิศวกรซอฟต์แวร์ ผู้อำนวยการฝ่ายเทคโนโลยี และผู้ตรวจสอบความปลอดภัย ครอบคลุมโครงสร้าง 6 ชั้น โครงข่าย Zero-Trust การยืนยันตัวตน มาตรการ PDPA โปรโตคอล HTTP ระดับ Wire Format ท่อประมวลผล AI บนเครื่องส่วนตัว และแผนภาพการทำงานแบบพิมพ์แจกได้ (A4 Print-Ready)"
                : "Canonical engineering specification authored for Staff SWEs, Security Reviewers, and University Technology Directors. Covers the 6-tier runtime, zero-inbound-port network perimeter, cryptographic auth flows, PDPA B.E. 2562 engineering controls, exact HTTP request/response wire contracts, self-hosted local Qwen 4 35B-A3B pipelines, and print-ready operational sequence diagrams."}
            </p>

            <div className="docs-meta-strip">
              <div className="docs-meta-card">
                <span>Runtime Stack</span>
                <strong>React 19 · Node 24 · SQLite WAL</strong>
              </div>
              <div className="docs-meta-card">
                <span>Client Delivery</span>
                <strong>Web + Capacitor 8 (iOS/Android)</strong>
              </div>
              <div className="docs-meta-card">
                <span>Verification Gate</span>
                <strong>200 Suites · 2,201 Tests</strong>
              </div>
              <div className="docs-meta-card">
                <span>AI Content Engine</span>
                <strong>Local Qwen 4 35B (\$0/tok)</strong>
              </div>
            </div>
          </section>

          {/* Inline Master TOC (visible on screen AND in printed PDF handout) */}
          <nav className="docs-toc-box" aria-label="Master Table of Contents">
            <h2>{isTh ? "สารบัญฉบับเต็ม (Table of Contents)" : "Master Table of Contents"}</h2>
            <ol className="docs-toc-grid">
              {CHAPTERS.map((ch) => (
                <li key={ch.id}>
                  <a href={`#${ch.id}`}>
                    <span>{ch.num}.</span>
                    <span>{isTh ? ch.titleTh : ch.titleEn}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {/* =================================================================== */}
          {/* CH 01 — SYSTEM OVERVIEW, SLOS & APP SURFACES                        */}
          {/* =================================================================== */}
          {show("overview") && (
            <section id="overview" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">01</span>
                <h2>{isTh ? "ภาพรวมระบบ SLO และหน้าจอใช้งานจริง" : "System Overview, SLOs & Application Surfaces"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail คือแพลตฟอร์มวางแผนการเรียนและช่วยเตรียมสอบสำหรับนักศึกษามหาวิทยาลัย ออกแบบด้วยหลักการ Single-Origin Modular Monolith ที่รันบนโหนดหลักเพียงเครื่องเดียว (Zero Cloud Vendor Lock-In) แยกภาระงานประมวลผล AI ที่มีต้นทุนสูงออกไปทำงานแบบอะซิงโครนัสบนฮาร์ดแวร์ภายในทั้งหมด และส่งมอบประสบการณ์เดียวกันทั้งบนเว็บ iOS และ Android ผ่าน Capacitor 8 โดยไม่ต้องรอ App Store Review ซ้ำเมื่ออัปเดต UI หรือแก้ข้อมูลหลักสูตร"
                  : "Termtrail is an academic planning, timetable, degree-audit, and AI-assisted study platform engineered as a single-origin modular monolith. Latency-sensitive student traffic terminates on an encrypted loopback Node.js + SQLite WAL origin with sub-10ms read latency, while heavy GPU speech-to-text and LLM editorial synthesis execute asynchronously on isolated local compute nodes at zero marginal cloud inference cost."}
              </p>

              <div className="docs-callout">
                <strong>Architectural Thesis: Why Modular Monolith + SQLite WAL + Local Compute?</strong>
                <p>
                  For read-heavy academic workloads (~95% reads, ~6,000+ accounts, single-region Thailand user base),
                  in-process SQLite WAL eliminates network serialization hops, ORM connection-pool exhaustion, and
                  distributed transaction failure modes. Atomic disk snapshots, instant rollback, and deterministic
                  2,201-test verification enable safe production deployments in under 60 seconds.
                </p>
              </div>

              <h3>1.1 Production Scale &amp; Service Level Objectives (SLOs)</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Metric / Objective</th>
                      <th>Production Baseline / Target</th>
                      <th>Enforcement Mechanism</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Active Scale</td>
                      <td><code>6,000+</code> student accounts · <code>869+</code> grounded lecture summaries · <code>349+</code> quiz banks (<code>8,725+</code> items)</td>
                      <td>SQLite WAL + Cloudflare edge caching for immutable hashed assets (<code>max-age=31536000</code>)</td>
                    </tr>
                    <tr>
                      <td>API Read Latency (p95)</td>
                      <td><code>&lt; 25 ms</code> origin processing · <code>&lt; 120 ms</code> end-to-end Thailand edge</td>
                      <td>In-process <code>better-sqlite3</code> prepared statements + indexed lookups</td>
                    </tr>
                    <tr>
                      <td>Deployment Verification</td>
                      <td><code>200</code> Vitest test files · <code>2,201</code> assertions passing before cutover</td>
                      <td>Atomic <code>dist.next</code> swap in <code>deploy/update.sh</code>; aborts on any failure</td>
                    </tr>
                    <tr>
                      <td>Curriculum Hotfix SLA</td>
                      <td><code>5–10 min</code> from student LINE OA report to verified live deployment</td>
                      <td>2-lane event-driven LINE support pipeline + single-command atomic deploy</td>
                    </tr>
                    <tr>
                      <td>PDPA Erasure &amp; Backup SLA</td>
                      <td>Immediate live cascade delete; <code>&le; 14 days</code> backup purge guarantee</td>
                      <td><code>PRAGMA secure_delete = ON</code> + D+6 encrypted DMG pruning + Deletion Journal replay</td>
                    </tr>
                    <tr>
                      <td>Recurring Cloud LLM Cost</td>
                      <td><code>\$0 / month</code> for lecture transcription, editorial summaries, and quiz generation</td>
                      <td>Self-hosted Dual-GPU Whisper + Local Apple Silicon <code>Qwen 4 35B-A3B</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>1.2 Production Application Surfaces (UI Wireframe Schematics)</h3>
              <p>
                {isTh
                  ? "แผนภาพ Wireframe เชิงสถาปัตยกรรมด้านล่างแสดงโครงสร้างหน้าจอหลักของ React 19 SPA พร้อมเส้นทาง REST API ด้านหลังของแต่ละหน้าจอ เพื่อให้เห็นจุดเชื่อมต่อระหว่าง UI และ Backend ชัดเจนและพิมพ์แจกได้คมชัด"
                  : "Vector architectural wireframes of Termtrail's six primary React 19 + TypeScript views, annotated with the exact backend HTTP routes backing each surface:"}
              </p>

              <div className="docs-shots-grid">
                {APP_SCREENS.map((screen) => (
                  <figure className="docs-shot-card" key={screen.file}>
                    <ScreenWireframe id={screen.file} />
                    <figcaption>
                      <strong>{isTh ? screen.titleTh : screen.titleEn}</strong>
                      <div style={{ fontFamily: "ui-monospace, monospace", fontSize: "10.5px", marginBottom: 4, color: "var(--accent-text)" }}>
                        {screen.routes}
                      </div>
                      {isTh ? screen.descTh : screen.descEn}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 02 — TIERED SYSTEM ARCHITECTURE                                  */}
          {/* =================================================================== */}
          {show("architecture") && (
            <section id="architecture" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">02</span>
                <h2>{isTh ? "สถาปัตยกรรมระบบแบบแบ่งชั้น (6 Tiers)" : "Tiered System Architecture (6 Logical Tiers)"}</h2>
              </div>

              <p>
                {isTh
                  ? "ระบบถูกแบ่งออกเป็น 6 ชั้นที่มีขอบเขตความรับผิดชอบและเส้นทางข้อมูลชัดเจน ไม่มีโหนดภายนอกใดสามารถเชื่อมต่อตรงเข้าสู่ฐานข้อมูลหรือพอร์ตต้นทางได้"
                  : "Termtrail is strictly partitioned into six logical tiers with unidirectional trust boundaries. Public clients only reach Cloudflare's anycast edge; internal compute and backup nodes communicate strictly over an authenticated WireGuard mesh or isolated LAN."}
              </p>

              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 620" role="img" aria-label="Termtrail 6-Tier System Architecture Diagram">
                  <defs>
                    <marker id="docArr" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f46e5" />
                    </marker>
                    <marker id="docArrTeal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
                    </marker>
                    <marker id="docArrAmber" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
                    </marker>
                  </defs>

                  {/* TIER 1: CLIENT SURFACES */}
                  <rect x="20" y="14" width="940" height="76" rx="10" fill="rgba(79,70,229,0.06)" stroke="#4f46e5" strokeWidth="1.5" />
                  <text x="34" y="34" fontSize="11" fontWeight="800" fill="#4f46e5">TIER 1 · CLIENT &amp; TOUCHPOINT SURFACES</text>
                  <rect x="36" y="42" width="210" height="38" rx="6" fill="var(--bg-base)" stroke="#6366f1" strokeWidth="1.2" />
                  <text x="141" y="58" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">Web SPA + PWA</text>
                  <text x="141" y="72" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">React 19 · TS · push-sw.js</text>

                  <rect x="264" y="42" width="215" height="38" rx="6" fill="var(--bg-base)" stroke="#6366f1" strokeWidth="1.2" />
                  <text x="371" y="58" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">iOS &amp; Android Apps</text>
                  <text x="371" y="72" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Capacitor 8 · Custom URL Scheme</text>

                  <rect x="498" y="42" width="215" height="38" rx="6" fill="var(--bg-base)" stroke="#6366f1" strokeWidth="1.2" />
                  <text x="605" y="58" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">Calendar &amp; Push Relays</text>
                  <text x="605" y="72" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">RFC 5545 .ics · APNs / FCM / WebPush</text>

                  <rect x="732" y="42" width="212" height="38" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="838" y="58" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">LINE OA Student Chat</text>
                  <text x="838" y="72" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Webhook POST + Reply Token</text>

                  {/* Connector T1 <-> T2 */}
                  <line x1="255" y1="90" x2="255" y2="128" stroke="#4f46e5" strokeWidth="2" markerStart="url(#docArr)" markerEnd="url(#docArr)" />
                  <text x="266" y="113" fontSize="10" fontWeight="700" fill="#4f46e5">HTTPS TLS 1.3 · Signed Session Cookie · JSON / Immutable Assets</text>
                  <line x1="838" y1="90" x2="838" y2="128" stroke="#0d9488" strokeWidth="2" markerEnd="url(#docArrTeal)" />
                  <text x="848" y="113" fontSize="10" fontWeight="700" fill="#0d9488">HMAC Webhook</text>

                  {/* TIER 2: EDGE & EXTERNAL IDPS */}
                  <rect x="20" y="130" width="940" height="72" rx="10" fill="rgba(13,148,136,0.06)" stroke="#0d9488" strokeWidth="1.5" />
                  <text x="34" y="150" fontSize="11" fontWeight="800" fill="#0d9488">TIER 2 · ZERO-TRUST EDGE, DNS &amp; EXTERNAL IDENTITY PROVIDERS</text>
                  <rect x="36" y="158" width="320" height="34" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="196" y="179" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--text-primary)">Cloudflare Edge (WAF · DDoS · CDN · TLS 1.3)</text>

                  <rect x="376" y="158" width="270" height="34" rx="6" fill="var(--bg-base)" stroke="#64748b" strokeWidth="1.2" />
                  <text x="511" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Google OAuth 2.0 &amp; Apple JWKS</text>

                  <rect x="666" y="158" width="278" height="34" rx="6" fill="var(--bg-base)" stroke="#64748b" strokeWidth="1.2" />
                  <text x="805" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">LINE Messaging API Platform</text>

                  {/* Connector T2 <-> T3 */}
                  <line x1="196" y1="202" x2="196" y2="244" stroke="#4f46e5" strokeWidth="2.2" markerStart="url(#docArr)" markerEnd="url(#docArr)" />
                  <text x="208" y="227" fontSize="10" fontWeight="700" fill="#4f46e5">Outbound-Only cloudflared QUIC/TLS Tunnel → 127.0.0.1:3300 (0 Open Router Ports)</text>

                  {/* TIER 3: APPLICATION ORIGIN */}
                  <rect x="20" y="246" width="940" height="92" rx="10" fill="rgba(79,70,229,0.08)" stroke="#4f46e5" strokeWidth="1.8" />
                  <text x="34" y="266" fontSize="11" fontWeight="800" fill="#4f46e5">TIER 3 · PRODUCTION ORIGIN MONOLITH (Node.js 24 · Express 5 · TypeScript · Loopback-Only 127.0.0.1:3300)</text>

                  <rect x="36" y="276" width="170" height="50" rx="6" fill="var(--bg-base)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="121" y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Transport &amp; Auth</text>
                  <text x="121" y="313" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">HSTS · OAuth · Apple · Sessions</text>

                  <rect x="220" y="276" width="175" height="50" rx="6" fill="var(--bg-base)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="307" y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Academic Core APIs</text>
                  <text x="307" y="313" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Programmes · Audit · .ics</text>

                  <rect x="409" y="276" width="175" height="50" rx="6" fill="var(--bg-base)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="496" y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Study &amp; Quiz Engine</text>
                  <text x="496" y="313" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Summaries · Quizzes · Notes</text>

                  <rect x="598" y="276" width="165" height="50" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="680" y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">PDPA &amp; Push Core</text>
                  <text x="680" y="313" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">VAPID · Export · Cascade Del</text>

                  <rect x="777" y="276" width="167" height="50" rx="6" fill="var(--bg-base)" stroke="#d97706" strokeWidth="1.2" />
                  <text x="860" y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">LINE Support Bus</text>
                  <text x="860" y="313" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">HMAC Ingest · Localhost SSE</text>

                  {/* Connectors T3 -> T4 & T5 */}
                  <line x1="250" y1="338" x2="250" y2="380" stroke="#4f46e5" strokeWidth="2" markerStart="url(#docArr)" markerEnd="url(#docArr)" />
                  <text x="262" y="363" fontSize="10" fontWeight="700" fill="#4f46e5">In-Process C++ FFI (better-sqlite3 WAL · secure_delete=ON)</text>

                  <line x1="860" y1="338" x2="860" y2="484" stroke="#d97706" strokeWidth="1.8" markerStart="url(#docArrAmber)" markerEnd="url(#docArrAmber)" />
                  <text x="720" y="456" fontSize="9.5" fontWeight="700" fill="#d97706">Local SSE + Reply API</text>

                  {/* TIER 4: PERSISTENCE & BACKUP VAULT */}
                  <rect x="20" y="382" width="670" height="82" rx="10" fill="rgba(15,23,42,0.05)" stroke="#64748b" strokeWidth="1.5" />
                  <text x="34" y="402" fontSize="11" fontWeight="800" fill="var(--text-primary)">TIER 4 · ACID PERSISTENCE &amp; ENCRYPTED OFF-HOST BACKUP</text>

                  <rect x="36" y="412" width="215" height="40" rx="6" fill="var(--bg-base)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="143" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">SQLite 3 WAL Primary</text>
                  <text x="143" y="443" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Users · Courses · Sessions · Audits</text>

                  <line x1="251" y1="432" x2="297" y2="432" stroke="#0d9488" strokeWidth="1.8" markerEnd="url(#docArrTeal)" />
                  <text x="274" y="424" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0d9488">AES-256</text>

                  <rect x="300" y="412" width="180" height="40" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="390" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Encrypted NAS Vault</text>
                  <text x="390" y="443" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Off-NAS Key · D+6 Prune</text>

                  <rect x="494" y="412" width="182" height="40" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="585" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Deletion Journal</text>
                  <text x="585" y="443" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">SHA-256 UUID Replay Log</text>

                  {/* Connector T5 -> T4 */}
                  <line x1="143" y1="486" x2="143" y2="454" stroke="#0d9488" strokeWidth="1.8" markerEnd="url(#docArrTeal)" />
                  <text x="154" y="476" fontSize="9.5" fontWeight="700" fill="#0d9488">Verified SQLite Content Ingest (via Tailscale SSH)</text>

                  {/* TIER 5 & 6: LOCAL AI COMPUTE & SUPPORT WORKERS */}
                  <rect x="20" y="488" width="940" height="114" rx="10" fill="rgba(217,119,6,0.06)" stroke="#d97706" strokeWidth="1.5" />
                  <text x="34" y="508" fontSize="11" fontWeight="800" fill="#d97706">TIER 5 &amp; 6 · ISOLATED ASYNC WORKERS &amp; SELF-HOSTED AI FACTORY (Zero Public Exposure)</text>

                  <rect x="36" y="520" width="210" height="68" rx="6" fill="var(--bg-base)" stroke="#d97706" strokeWidth="1.2" />
                  <text x="141" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">GPU Transcription Node</text>
                  <text x="141" y="556" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Dual-GPU (56 GB VRAM)</text>
                  <text x="141" y="571" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">2-Pass Whisper · 20s Chunks</text>

                  <line x1="246" y1="554" x2="282" y2="554" stroke="#d97706" strokeWidth="1.8" markerEnd="url(#docArrAmber)" />

                  <rect x="285" y="520" width="235" height="68" rx="6" fill="var(--bg-base)" stroke="#d97706" strokeWidth="1.2" />
                  <text x="402" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Local Qwen 4 35B-A3B Node</text>
                  <text x="402" y="556" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">llama-server :9095 · -np 2 (~95 tok/s)</text>
                  <text x="402" y="571" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Editorial + Skeptic QA + Quiz Gen</text>

                  <line x1="520" y1="554" x2="556" y2="554" stroke="#d97706" strokeWidth="1.8" markerEnd="url(#docArrAmber)" />

                  <rect x="559" y="520" width="180" height="68" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="649" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Deterministic Gates</text>
                  <text x="649" y="556" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">ground_audit.py · SHA-256</text>
                  <text x="649" y="571" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">PRIVATE_TABLES Authorizer</text>

                  <rect x="756" y="520" width="188" height="68" rx="6" fill="var(--bg-base)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="850" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">2-Lane LINE Sidecars</text>
                  <text x="850" y="556" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">L1 Triage + L2 Engineer</text>
                  <text x="850" y="571" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">2,201-Test Deploy Gate</text>
                </svg>
                <p className="docs-diagram-caption">
                  Figure 2.1 — End-to-End 6-Tier Termtrail System Architecture showing strict trust boundaries and loopback origin isolation.
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 03 — NETWORK TOPOLOGY & ZERO-TRUST PERIMETER                     */}
          {/* =================================================================== */}
          {show("network") && (
            <section id="network" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">03</span>
                <h2>{isTh ? "โครงข่ายและขอบเขตความปลอดภัย Zero-Trust" : "Network Topology & Zero-Trust Perimeter"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail ใช้โมเดล Zero Inbound Attack Surface: เราเตอร์ขาเข้าไม่เปิดพอร์ตใดๆ (0 Open Inbound Ports) โปรเซส Node.js ผูกเฉพาะ 127.0.0.1:3300 และปฏิเสธการบูตในโหมด Production หากถูกตั้งค่าให้ฟังบน 0.0.0.0 ทราฟฟิกสาธารณะทั้งหมดต้องผ่าน Cloudflare Edge และเข้าสู่โหนดหลักผ่านอุโมงค์ outbound-only (cloudflared) เท่านั้น"
                  : "Termtrail enforces a zero-inbound-port network perimeter. The residential/office edge router exposes zero listening ports to the public internet. Express refuses to boot in production unless bound strictly to a loopback interface (127.0.0.1 / ::1). Administrative SSH, SQLite content ingest, and worker coordination traverse an end-to-end encrypted Tailscale WireGuard mesh."}
              </p>

              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 340" role="img" aria-label="Termtrail Zero-Trust Network Topology">
                  <defs>
                    <marker id="netArr" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
                    </marker>
                    <marker id="netArrInd" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f46e5" />
                    </marker>
                  </defs>

                  {/* Zone 1: Public Internet */}
                  <rect x="14" y="18" width="185" height="296" rx="10" fill="rgba(100,116,139,0.06)" stroke="#64748b" strokeWidth="1.4" />
                  <text x="106" y="40" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="var(--text-secondary)">PUBLIC INTERNET</text>
                  <rect x="28" y="62" width="157" height="58" rx="6" fill="var(--bg-base)" stroke="#64748b" strokeWidth="1.2" />
                  <text x="106" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Student Devices</text>
                  <text x="106" y="101" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">HTTPS 443 · TLS 1.3</text>

                  <rect x="28" y="142" width="157" height="58" rx="6" fill="var(--bg-base)" stroke="#64748b" strokeWidth="1.2" />
                  <text x="106" y="164" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Google / Apple IdP</text>
                  <text x="106" y="181" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">OAuth 2.0 · JWKS</text>

                  <rect x="28" y="222" width="157" height="58" rx="6" fill="var(--bg-base)" stroke="#64748b" strokeWidth="1.2" />
                  <text x="106" y="244" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">LINE / Push Relays</text>
                  <text x="106" y="261" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Webhook · VAPID Ping</text>

                  {/* Zone 2: Cloudflare Edge */}
                  <rect x="234" y="18" width="175" height="296" rx="10" fill="rgba(217,119,6,0.06)" stroke="#d97706" strokeWidth="1.4" />
                  <text x="321" y="40" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#d97706">EDGE PERIMETER</text>
                  <rect x="248" y="86" width="147" height="156" rx="8" fill="var(--bg-base)" stroke="#d97706" strokeWidth="1.3" />
                  <text x="321" y="114" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--text-primary)">Cloudflare Edge</text>
                  <text x="321" y="136" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">termtrail.com DNS</text>
                  <text x="321" y="154" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">TLS 1.3 Termination</text>
                  <text x="321" y="172" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">DDoS + WAF Rules</text>
                  <text x="321" y="190" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Immutable Asset CDN</text>
                  <text x="321" y="210" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0d9488">Origin IP Hidden</text>

                  {/* Arrow Internet -> Cloudflare */}
                  <line x1="199" y1="164" x2="245" y2="164" stroke="#4f46e5" strokeWidth="2" markerStart="url(#netArrInd)" markerEnd="url(#netArrInd)" />
                  <text x="222" y="154" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#4f46e5">443</text>

                  {/* Firewall Barrier */}
                  <rect x="424" y="18" width="38" height="296" rx="6" fill="rgba(220,38,38,0.10)" stroke="#dc2626" strokeWidth="1.4" />
                  <text x="443" y="166" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#dc2626" transform="rotate(-90 443 166)">FIREWALL · 0 INBOUND PORTS OPEN</text>

                  {/* Outbound Tunnel Arrow crossing firewall */}
                  <line x1="498" y1="120" x2="398" y2="120" stroke="#0d9488" strokeWidth="2.4" markerEnd="url(#netArr)" />
                  <text x="448" y="106" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0d9488">Outbound QUIC</text>

                  {/* Zone 3: Production Origin Host */}
                  <rect x="480" y="18" width="222" height="296" rx="10" fill="rgba(79,70,229,0.07)" stroke="#4f46e5" strokeWidth="1.6" />
                  <text x="591" y="40" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#4f46e5">PRODUCTION ORIGIN HOST</text>

                  <rect x="498" y="88" width="186" height="58" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.3" />
                  <text x="591" y="110" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">cloudflared Daemon</text>
                  <text x="591" y="128" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Outbound Tunnel Connector</text>

                  <line x1="591" y1="146" x2="591" y2="180" stroke="#4f46e5" strokeWidth="2" markerStart="url(#netArrInd)" markerEnd="url(#netArrInd)" />
                  <text x="640" y="167" fontSize="9" fontWeight="700" fill="#4f46e5">127.0.0.1:3300</text>

                  <rect x="498" y="182" width="186" height="112" rx="6" fill="var(--bg-base)" stroke="#4f46e5" strokeWidth="1.4" />
                  <text x="591" y="205" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--text-primary)">Node.js 24 + SQLite</text>
                  <text x="591" y="224" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Loopback-Only Bind Guard</text>
                  <text x="591" y="242" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">trust proxy = 1 · HSTS 1yr</text>
                  <text x="591" y="260" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Localhost SSE Support Bus</text>
                  <text x="591" y="278" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">chmod 600 Secrets Vault</text>

                  {/* Zone 4: Private Mesh & Backup LAN */}
                  <rect x="742" y="18" width="224" height="296" rx="10" fill="rgba(13,148,136,0.06)" stroke="#0d9488" strokeWidth="1.4" />
                  <text x="854" y="40" textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#0d9488">WIREGUARD MESH &amp; LAN</text>

                  <rect x="758" y="64" width="192" height="66" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="854" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Local AI Control Node</text>
                  <text x="854" y="102" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Qwen 4 35B :9095 (127.0.0.1)</text>
                  <text x="854" y="116" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">SSH Deploy &amp; Ingest Only</text>

                  <rect x="758" y="148" width="192" height="66" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="854" y="170" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">GPU Worker Node</text>
                  <text x="854" y="186" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Dual-GPU Whisper · SMB/SSH</text>
                  <text x="854" y="200" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">Zero Student PII Access</text>

                  <rect x="758" y="232" width="192" height="64" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="854" y="254" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text-primary)">Backup NAS Vault (LAN)</text>
                  <text x="854" y="270" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">AES-256 DMG · No Key on NAS</text>
                  <text x="854" y="284" textAnchor="middle" fontSize="9.5" fill="var(--text-secondary)">D+6 Prune + Deletion Journal</text>

                  {/* Mesh Connectors */}
                  <line x1="702" y1="98" x2="755" y2="98" stroke="#0d9488" strokeWidth="1.8" markerStart="url(#netArr)" markerEnd="url(#netArr)" />
                  <text x="728" y="88" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0d9488">WG SSH</text>

                  <line x1="702" y1="264" x2="755" y2="264" stroke="#0d9488" strokeWidth="1.8" markerEnd="url(#netArr)" />
                  <text x="728" y="254" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0d9488">LAN SMB</text>
                </svg>
                <p className="docs-diagram-caption">
                  Figure 3.1 — Zero-Trust Network Perimeter: 0 open inbound router ports, loopback-enforced origin, and Tailscale WireGuard internal mesh.
                </p>
              </div>

              <h3>3.1 Port, Protocol &amp; Trust Boundary Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Segment</th>
                      <th>Protocol / Port</th>
                      <th>Exposure</th>
                      <th>Authentication &amp; Encryption</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Client ↔ Cloudflare Edge</td>
                      <td>HTTPS / HTTP/3 (<code>443/tcp,udp</code>)</td>
                      <td>Public Anycast</td>
                      <td>TLS 1.3, 1-year HSTS, Cloudflare WAF &amp; DDoS protection</td>
                    </tr>
                    <tr>
                      <td>Origin ↔ Cloudflare Edge</td>
                      <td>Outbound QUIC / TLS (<code>7844/udp,tcp</code>)</td>
                      <td>Outbound-only</td>
                      <td><code>cloudflared</code> tunnel credentials + mTLS; <code>0</code> inbound router ports</td>
                    </tr>
                    <tr>
                      <td><code>cloudflared</code> ↔ Express Origin</td>
                      <td>HTTP on <code>127.0.0.1:3300</code></td>
                      <td>Host Loopback Only</td>
                      <td>Kernel loopback isolation; startup fails if <code>HOST</code> is non-loopback in prod</td>
                    </tr>
                    <tr>
                      <td>Origin ↔ LINE Support Sidecars</td>
                      <td>SSE on <code>127.0.0.1:3300</code></td>
                      <td>Host Loopback Only</td>
                      <td>Bearer token (<code>LINE_SUPPORT_API_TOKEN</code>) verified via SHA-256 <code>timingSafeEqual</code></td>
                    </tr>
                    <tr>
                      <td>AI Control ↔ Production Origin</td>
                      <td>SSH over WireGuard (<code>41641/udp</code>)</td>
                      <td>Private Tailnet ACL</td>
                      <td>Ed25519 SSH keys + Tailscale E2E WireGuard encryption</td>
                    </tr>
                    <tr>
                      <td>Local Qwen 4 35B Server</td>
                      <td>OpenAI-compat HTTP <code>127.0.0.1:9095</code></td>
                      <td>AI Node Loopback</td>
                      <td>Never exposed to LAN or WAN; invoked exclusively by local Python workers</td>
                    </tr>
                    <tr>
                      <td>Production Origin → Backup NAS</td>
                      <td>Private LAN SMB/SSH</td>
                      <td>Isolated Local VLAN</td>
                      <td>Client-side AES-256 encrypted compressed DMG; passphrase stored off-NAS</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 04 — HARDWARE FLEET, SERVERS & OS SERVICES                       */}
          {/* =================================================================== */}
          {show("hardware") && (
            <section id="hardware" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">04</span>
                <h2>{isTh ? "คลัสเตอร์ฮาร์ดแวร์ เซิร์ฟเวอร์ และ OS Services" : "Hardware Fleet, Servers & OS Services"}</h2>
              </div>

              <p>
                {isTh
                  ? "ภาระงานถูกแยกออกจากกันตามลักษณะของทรัพยากร (Failure & Workload Isolation) เพื่อไม่ให้งานประมวลผล AI หรือการถอดเสียงวิดีโอส่งผลกระทบต่อเวลาตอบสนองของแอปหลักที่นักศึกษากำลังใช้งาน"
                  : "Compute roles are physically separated across four dedicated local nodes so heavy batch AI inference, GPU speech transcription, and disk backup encryption can never starve student-facing API latency."}
              </p>

              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Node Role (Generic)</th>
                      <th>Hardware Profile</th>
                      <th>Managed Services / Daemons</th>
                      <th>Data Access Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Production Origin Node</strong></td>
                      <td>Dedicated Apple Silicon desktop server (always-on, UPS-backed, SSD)</td>
                      <td>
                        <code>launchd</code>: Node.js 24 Express origin (<code>:3300</code>), <code>cloudflared</code> tunnel,
                        <code>watchdog.sh</code> (60s health probe), nightly <code>nas-backup.sh</code>, 5-min <code>nas-journal.sh</code>
                      </td>
                      <td>Live SQLite WAL database, <code>chmod 600</code> Secrets Vault, static client bundle</td>
                    </tr>
                    <tr>
                      <td><strong>Local AI &amp; Control Node</strong></td>
                      <td>Apple Silicon Workstation (128 GB Unified Memory, high-bandwidth Metal GPU)</td>
                      <td>
                        Local <code>llama-server</code> (<code>127.0.0.1:9095</code>, <code>Qwen 4 35B-A3B Q8_0</code>, <code>-np 2</code>),
                        Editorial + Skeptic QA workers, Quiz Generator, 2-Lane LINE Support Sidecars
                      </td>
                      <td>Public lecture audio/transcripts &amp; anonymized support events; zero direct DB write without deploy/ingest gate</td>
                    </tr>
                    <tr>
                      <td><strong>GPU Transcription Workstation</strong></td>
                      <td>Dual-GPU Linux/Windows Compute Host (<code>56 GB</code> combined VRAM: 32 GB + 24 GB · <code>96 GB</code> DDR5 RAM)</td>
                      <td>
                        <code>gpu_arbiter</code> VRAM coordinator, Dual-Pass Whisper Thai ASR workers (<code>.worker-claim</code> atomic locking), FFmpeg audio splitter
                      </td>
                      <td>Public lecture video/audio corpus only; <strong>zero student PII</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Encrypted Off-Host Backup Vault</strong></td>
                      <td>Dedicated RAID Storage Appliance (isolated private LAN)</td>
                      <td>SMB/NFS immutable backup share storing AES-256 encrypted DMGs &amp; UUID-hashed Deletion Journal</td>
                      <td>Ciphertext-only; decryption passphrase is <strong>never</strong> stored on the NAS</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>4.1 Fault Isolation &amp; Degradation Matrix</h3>
              <ul>
                <li><strong>GPU Workstation Offline:</strong> Zero impact on student app, login, summaries, or quizzes. Only new raw lecture transcription queues pause safely and resume via <code>.worker-claim</code> idempotency.</li>
                <li><strong>Local AI Node Offline:</strong> Zero impact on student app or previously published summaries/quizzes. New summary drafting pauses; LINE OA still accepts webhooks and sends automatic acknowledgments from the Origin Node.</li>
                <li><strong>Backup NAS Offline:</strong> Origin logs backup failure alert to operator watchdog; Deletion Journal continues spooling locally on Origin until NAS reconnects.</li>
                <li><strong>Cloudflare Edge Maintenance:</strong> <code>cloudflared</code> maintains redundant multi-PoP QUIC connections and auto-fails over across Southeast Asia PoPs without dropping origin state.</li>
              </ul>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 05 — AUTHENTICATION, SESSIONS & CRYPTOGRAPHY                     */}
          {/* =================================================================== */}
          {show("auth") && (
            <section id="auth" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">05</span>
                <h2>{isTh ? "การยืนยันตัวตน เซสชัน และการเข้ารหัส" : "Authentication, Sessions & Cryptography"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail ไม่มีระบบรหัสผ่าน (Zero Password Database) และไม่จัดเก็บรูปโปรไฟล์หรือชื่อ-นามสกุลจริงจากผู้ให้บริการ เพื่อลดความเสี่ยงด้าน Credential Stuffing และปฏิบัติตามหลัก Data Minimization ของ PDPA อย่างเคร่งครัด"
                  : "Termtrail is strictly passwordless. Authentication delegates exclusively to Google OAuth 2.0 and Sign in with Apple, persisting only a minimal internal account identifier, verified email, and provider subject ID—zero passwords and zero profile images."}
              </p>

              <h3>5.1 Cryptographic Primitives &amp; Session Design</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Component</th>
                      <th>Implementation Module</th>
                      <th>Cryptographic Specification</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Session Store</td>
                      <td><code>server/src/sessionStore.ts</code></td>
                      <td><code>SqliteSessionStore</code> backed by WAL SQLite; cookie flags: <code>HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000</code> (30 days), HMAC-signed with 256-bit <code>SESSION_SECRET</code>.</td>
                    </tr>
                    <tr>
                      <td>OAuth / Apple <code>state</code></td>
                      <td><code>server/src/appleSignIn.ts</code></td>
                      <td>Stateless HMAC-SHA256 signed payload encoding <code>{`{ kind, challenge, iat, exp }`}</code> (10-minute TTL). Prevents CSRF and login-fixation without requiring cross-site cookies during Apple's <code>POST form_post</code> callback.</td>
                    </tr>
                    <tr>
                      <td>Apple ID Token</td>
                      <td><code>server/src/appleId.ts</code></td>
                      <td>RS256 JWT signature verified against cached Apple JWKS (<code>https://appleid.apple.com/auth/keys</code>), enforcing <code>iss === "https://appleid.apple.com"</code>, exact <code>aud</code> match, and non-expired <code>exp</code>.</td>
                    </tr>
                    <tr>
                      <td>Native App Redeem</td>
                      <td><code>server/src/appSignIn.ts</code></td>
                      <td>Capacitor iOS/Android auth completes in ASWebAuthenticationSession / Chrome Custom Tab, returning a single-use 60s code bound to a client-generated PKCE-style page challenge redeemed at <code>POST /api/auth/app/redeem</code>.</td>
                    </tr>
                    <tr>
                      <td>Secret Comparison</td>
                      <td><code>server/src/auth.ts</code> &amp; <code>line.ts</code></td>
                      <td>All API tokens, webhook signatures, and redeem codes are compared by hashing both sides with SHA-256 and calling Node's <code>crypto.timingSafeEqual()</code> to prevent timing side-channels.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>5.2 Native Capacitor &amp; Cross-Site Apple <code>form_post</code> Redeem Protocol</h3>
              <p>
                Because Sign in with Apple delivers its callback via a cross-site <code>POST</code> (<code>response_mode=form_post</code>), modern browsers withhold <code>SameSite=Lax</code> cookies on that callback. Similarly, native Capacitor apps authenticate in an isolated system browser. Termtrail unifies both securely via a single-use, challenge-bound redemption exchange:
              </p>

              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label="/api/auth/app/redeem — Request"
                  code={`POST /api/auth/app/redeem HTTP/1.1
Host: termtrail.com
Content-Type: application/json
Origin: https://termtrail.com

{
  "code": "tt_redeem_9f8a7c6b5d4e3f2a1b0c9d8e7f6a",
  "challenge": "c91f4d2e8b7a601234567890abcdef12"
}`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="HTTP/1.1 200 OK — Session Issued"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Strict-Transport-Security: max-age=31536000
Set-Cookie: connect.sid=s%3A...; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000

{
  "ok": true,
  "user": {
    "id": "u_01JFK8Q9W2X7M4N6P8R0S2T4V6",
    "email": "student@example.edu",
    "providers": ["apple"]
  }
}`}
                />
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 06 — SECURITY, PDPA COMPLIANCE & SECRETS VAULT                   */}
          {/* =================================================================== */}
          {show("security") && (
            <section id="security" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">06</span>
                <h2>{isTh ? "ความปลอดภัย PDPA และการจัดการความลับ" : "Security, PDPA Compliance & Secrets Vault"}</h2>
              </div>

              <div className="docs-callout docs-callout-sec">
                <strong>Engineering-Enforced PDPA B.E. 2562 (Thailand) Compliance</strong>
                <p>
                  Every privacy guarantee in Termtrail's notice is backed by automated Vitest assertions in
                  <code> server/test/</code>—including static source scans guaranteeing zero profile-image or display-name
                  collection, SQLite authorizer hooks isolating private transcript tables, and zero third-party font/tracker requests.
                </p>
              </div>

              <h3>6.1 Defense-in-Depth Controls Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Threat / Requirement</th>
                      <th>Concrete Engineering Control</th>
                      <th>Code Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Origin Exposure / Downgrade</td>
                      <td>Production boot aborts unless <code>HOST</code> is loopback; <code>trust proxy = 1</code>; HTTP→HTTPS 301 via <code>X-Forwarded-Proto</code>; <code>Strict-Transport-Security: max-age=31536000</code>.</td>
                      <td><code>server/src/transport.ts</code></td>
                    </tr>
                    <tr>
                      <td>Third-Party IP Leakage</td>
                      <td>Self-hosted <code>@fontsource/ibm-plex-sans-thai-looped</code> weights bundled into <code>/assets/</code>. Zero Google Fonts requests; zero ad/analytics pixels.</td>
                      <td><code>client/src/main.tsx</code></td>
                    </tr>
                    <tr>
                      <td>Push Relay Eavesdropping</td>
                      <td><strong>Zero-Payload VAPID Push:</strong> APNs/FCM/Mozilla receive an empty signed wake ping only. The Service Worker wakes and fetches reminder text directly over authenticated HTTPS (<code>POST /api/push/pending</code>).</td>
                      <td><code>server/src/push.ts</code> · <code>push-sw.js</code></td>
                    </tr>
                    <tr>
                      <td>Residual Deleted Bytes on Disk</td>
                      <td><code>PRAGMA secure_delete = ON</code> overwrites freed SQLite B-tree pages with zeroes immediately upon <code>DELETE</code>, supplemented by periodic <code>VACUUM</code>.</td>
                      <td><code>server/src/db.ts</code> · <code>dbMaintenance.ts</code></td>
                    </tr>
                    <tr>
                      <td>Right to Access &amp; Erasure</td>
                      <td>1-click JSON export of all personal tables; 1-click irreversible account deletion executing foreign-key <code>ON DELETE CASCADE</code> across enrollments, study plans, notes, quizzes, and sessions.</td>
                      <td><code>accountExport.ts</code> · <code>accountDelete.ts</code></td>
                    </tr>
                    <tr>
                      <td>Backup Erasure &amp; Zero-Resurrection</td>
                      <td>Nightly <code>PRAGMA quick_check</code> → client-side AES-256 encrypted compressed DMG to NAS (passphrase stored ONLY on Origin, pruned at <code>D+6</code> for 14-day SLA). Separate UUID-hashed <code>deletionJournal.ts</code> replays erasures automatically upon any disaster restore so deleted users never resurrect.</td>
                      <td><code>deletionJournal.ts</code> · <code>deploy/nas-backup.sh</code></td>
                    </tr>
                    <tr>
                      <td>Raw Transcript Data Isolation</td>
                      <td>SQLite connection authorizer enforces a strict <code>PRIVATE_TABLES</code> deny-list on public/student query paths, verified by <code>privateTranscripts.test.ts</code>.</td>
                      <td><code>server/test/privateTranscripts.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>AI Processing Consent</td>
                      <td>Explicit opt-in flag recorded per account before any AI study-assist feature activates; revocable at any time in Settings.</td>
                      <td><code>server/src/aiConsent.ts</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>6.2 Secrets Vault &amp; Rotation Policy</h3>
              <p>
                All production credentials reside in an untracked, host-local environment file protected by POSIX <code>chmod 600</code> (owner read/write only) on the Production Origin Node, never committed to Git and never replicated onto the Backup NAS or GPU workers:
              </p>
              <ul>
                <li><code>SESSION_SECRET</code> — 256-bit CSPRNG key signing session cookies and stateless OAuth/Apple <code>state</code> HMACs.</li>
                <li><code>GOOGLE_CLIENT_SECRET</code> &amp; <code>APPLE_PRIVATE_KEY</code> — OAuth 2.0 / Sign in with Apple ES256 client credentials.</li>
                <li><code>VAPID_PUBLIC_KEY</code> / <code>VAPID_PRIVATE_KEY</code> — P-256 ECDSA keypair authenticating zero-payload push wake pings.</li>
                <li><code>LINE_CHANNEL_SECRET</code> / <code>LINE_CHANNEL_ACCESS_TOKEN</code> — HMAC-SHA256 webhook verification &amp; Reply API authentication.</li>
                <li><code>BACKUP_DMG_PASSPHRASE</code> — Stored strictly off-NAS so physical theft of NAS drives yields only AES-256 ciphertext.</li>
              </ul>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 07 — HTTP API REFERENCE (EXACT WIRE FORMATS)                     */}
          {/* =================================================================== */}
          {show("api") && (
            <section id="api" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">07</span>
                <h2>{isTh ? "เอกสาร HTTP API (Wire Formats)" : "HTTP API Reference (Exact Wire Formats)"}</h2>
              </div>

              <p>
                {isTh
                  ? "ตัวอย่าง Request และ Response ระดับ HTTP Wire Format ด้านล่างสอดคล้องกับสัญญาการทำงานจริงของ Express 5 Backend ทุก Endpoint ใช้ JSON UTF-8 ยกเว้นปฏิทินที่ใช้ text/calendar (RFC 5545)"
                  : "Canonical HTTP/1.1 wire contracts for Termtrail's primary runtime endpoints. Authenticated endpoints rely on the HttpOnly signed session cookie unless explicitly using a capability token (iCalendar) or HMAC signature (LINE webhook)."}
              </p>

              <h3>7.1 Health &amp; Liveness Probe — <code>GET /api/health</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="GET"
                  methodClass="docs-m-get"
                  label="/api/health"
                  code={`GET /api/health HTTP/1.1
Host: termtrail.com
Accept: application/json`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · JSON"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: no-store

{
  "ok": true,
  "version": "2026.12.11",
  "db": "wal",
  "uptimeSec": 184920
}`}
                />
              </div>

              <h3>7.2 Session Introspection — <code>GET /api/auth/me</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="GET"
                  methodClass="docs-m-get"
                  label="/api/auth/me"
                  code={`GET /api/auth/me HTTP/1.1
Host: termtrail.com
Cookie: connect.sid=s%3A9a4c...`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · Minimal Account State (Zero Profile Photo)"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: private, no-store

{
  "authenticated": true,
  "user": {
    "id": "u_01JFK8Q9W2X7M4N6P8R0S2T4V6",
    "email": "student@example.edu",
    "aiConsent": true,
    "majorId": "law-bkk-65",
    "entryYear": "2567"
  }
}`}
                />
              </div>

              <h3>7.3 Zero-Payload Push Pull — <code>POST /api/push/pending</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label="/api/push/pending (Called by Service Worker after empty VAPID wake)"
                  code={`POST /api/push/pending HTTP/1.1
Host: termtrail.com
Content-Type: application/json
Cookie: connect.sid=s%3A9a4c...

{
  "endpoint": "https://fcm.googleapis.com/fcm/send/eX9k..."
}`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · Direct Origin Delivery (Never touches APNs/FCM)"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "notifications": [
    {
      "id": "notif_88412",
      "title": "LAW1101 Exam Tomorrow 09:30",
      "body": "Room VPB 401 · Tap to review flashcards",
      "url": "/exams"
    }
  ]
}`}
                />
              </div>

              <h3>7.4 Tokenized iCalendar Feed — <code>GET /api/calendar-feed</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="GET"
                  methodClass="docs-m-get"
                  label="/api/calendar-feed?token=..."
                  code={`GET /api/calendar-feed?token=ics_7b4f9c2a... HTTP/1.1
Host: termtrail.com
Accept: text/calendar`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · RFC 5545 text/calendar"
                  code={`HTTP/1.1 200 OK
Content-Type: text/calendar; charset=utf-8
Cache-Control: private, max-age=300

BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Termtrail//Academic Timetable 2-2569//EN
X-WR-TIMEZONE:Asia/Bangkok
BEGIN:VEVENT
UID:law1101-s1-2569-2@termtrail.com
DTSTART;TZID=Asia/Bangkok:20261214T093000
DTEND;TZID=Asia/Bangkok:20261214T112000
SUMMARY:LAW1101 - Principles of Public Law
LOCATION:VPB 401
END:VEVENT
END:VCALENDAR`}
                />
              </div>

              <h3>7.5 Grounded Lecture Summary — <code>GET /api/lectures/summaries/:code/:no</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="GET"
                  methodClass="docs-m-get"
                  label="/api/lectures/summaries/POL2109/1"
                  code={`GET /api/lectures/summaries/POL2109/1 HTTP/1.1
Host: termtrail.com
Cookie: connect.sid=s%3A9a4c...`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · Timestamp-Grounded Summary JSON"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "courseCode": "POL2109",
  "lectureNo": 1,
  "title": "Introduction to Political Institutions",
  "sections": [
    {
      "heading": "Core Definitions & Constitutional Scope",
      "bullets": [
        { "text": "Constitutional separation of powers...", "timestampSec": 420 }
      ]
    }
  ],
  "verifiedCoverage": 0.946
}`}
                />
              </div>

              <h3>7.6 Adaptive Lecture Quiz Start — <code>POST /api/lecture-quizzes/start</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label="/api/lecture-quizzes/start"
                  code={`POST /api/lecture-quizzes/start HTTP/1.1
Host: termtrail.com
Content-Type: application/json
Cookie: connect.sid=s%3A9a4c...

{
  "courseCode": "POL2109",
  "count": 10,
  "mode": "adaptive"
}`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · Key-Stripped Attempt Payload"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "attemptId": "qa_01JFL2P9...",
  "courseCode": "POL2109",
  "questions": [
    {
      "id": "q_pol2109_04",
      "stem": "According to Lecture 1, which mechanism...",
      "choices": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "lectureNo": 1
    }
  ]
}`}
                />
              </div>

              <h3>7.7 LINE OA Webhook Ingestion — <code>POST /api/line/webhook</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label="/api/line/webhook (Raw-Body HMAC-SHA256 Verified)"
                  code={`POST /api/line/webhook HTTP/1.1
Host: termtrail.com
Content-Type: application/json
X-Line-Signature: b64(HMAC-SHA256(rawBody, LINE_CHANNEL_SECRET))

{
  "events": [
    {
      "type": "message",
      "replyToken": "nHuyWiB7yP5Zw52FIkcQobQuGDXCTA",
      "source": { "type": "user", "userId": "U4af4980629..." },
      "message": { "type": "text", "text": "LAW2104 room changed to VKB 302" }
    }
  ]
}`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · Immediate 200 OK + Localhost SSE Dispatch"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{ "ok": true }

// Origin verifies X-Line-Signature via crypto.timingSafeEqual,
// persists event in line_support_contacts, and pushes an
// SSE frame to the localhost Lane 1 Triage daemon (< 50ms).`}
                />
              </div>

              <h3>7.8 Irreversible PDPA Account Deletion — <code>POST {ACCOUNT_DELETE_ENDPOINT}</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-del"
                  label={ACCOUNT_DELETE_ENDPOINT}
                  code={`POST ${ACCOUNT_DELETE_ENDPOINT} HTTP/1.1
Host: termtrail.com
Content-Type: application/json
Cookie: connect.sid=s%3A9a4c...

{
  "confirm": "DELETE"
}`}
                />
                <CodeBlock
                  method="200"
                  methodClass="docs-m-200"
                  label="Response · Cascade Erase + Local Cache Wipe"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Set-Cookie: connect.sid=; Max-Age=0; Path=/; HttpOnly; Secure

{
  "deleted": true,
  "journalRecorded": true,
  "backupPurgeSlaDays": 14
}

// Client immediately invokes forgetThisDevice() to wipe Cache Storage
// and offline copies (verified by server/test/offlineCopy.test.ts).`}
                />
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 08 — ASYNC WORKERS & SELF-HOSTED AI PIPELINES                    */}
          {/* =================================================================== */}
          {show("workers") && (
            <section id="workers" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">08</span>
                <h2>{isTh ? "เวิร์กเกอร์แบบอะซิงโครนัสและท่อ AI บนเครื่องส่วนตัว" : "Asynchronous Workers & Self-Hosted Local AI Pipelines"}</h2>
              </div>

              <p>
                {isTh
                  ? "ท่อสร้างเนื้อหาการศึกษาทั้งหมด (ถอดเสียงเลกเชอร์ ตรวจสอบความถูกต้อง สรุปบทเรียน และสร้างคลังข้อสอบ) ทำงานแบบออฟไลน์บนฮาร์ดแวร์ส่วนตัว 100% ด้วยโมเดล Qwen 4 35B-A3B และ Dual-Pass Whisper โดยผ่านด่านตรวจเชิงกำหนด (Deterministic Audit Gates) ก่อนนำเข้าสู่ฐานข้อมูล Production"
                  : "Termtrail's lecture-to-quiz publishing factory runs entirely on self-hosted local silicon with zero per-token cloud API costs. Every generated artifact passes deterministic grounding audits, Skeptic QA review, and cryptographic SHA-256 approval gates before SQLite ingestion."}
              </p>

              <h3>8.1 Local <code>Qwen 4 35B-A3B</code> Editorial &amp; Quiz Runtime Specification</h3>
              <CodeBlock
                label="Local Inference Server Configuration (127.0.0.1:9095 — Apple Silicon 128 GB Unified Memory)"
                code={`llama-server \\
  --model Qwen4-35B-A3B-Q8_0.gguf \\
  --host 127.0.0.1 --port 9095 \\
  --parallel 2 --ctx-size 131072 \\
  --flash-attn on --cache-type-k q8_0 --cache-type-v q8_0

# Verified Production Benchmarks (POL2109 s01, 45 transcript chunks):
# - Throughput: 86–103 tokens/sec across 2 concurrent slots (-np 2)
# - Supported reasoning_effort enum: off | low | high | xhigh
# - Grounding coverage (ground_audit.py): 0.946 avg (0 lines < 0.80), 37/37 exact timestamps
# - Automated post-generation guardrails: stray-English leak detector + single-timestamp regex`}
              />

              <h3>8.2 Pipeline Stages &amp; Immutability Gates</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Stage</th>
                      <th>Worker / Script</th>
                      <th>Input → Output</th>
                      <th>Hard Quality / Security Gate</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>1. Speech-to-Text</td>
                      <td>GPU Dual-Pass Whisper Worker</td>
                      <td>Lecture audio → 20s timestamped Thai chunks</td>
                      <td>Atomic <code>.worker-claim</code> lock prevents duplicate GPU work; second pass reconciles low-confidence segments</td>
                    </tr>
                    <tr>
                      <td>2. Grounded Summary</td>
                      <td><code>qwen4_editorial.py</code> + <code>create_approved_summary.py</code></td>
                      <td>Transcript chunks → structured Thai study guide</td>
                      <td><code>ground_audit.py</code> verifies lexical grounding &ge; 0.80 &amp; exact verbatim timestamps; zero stray English tokens</td>
                    </tr>
                    <tr>
                      <td>3. Skeptic QA Gate</td>
                      <td>Independent Reviewer + <code>approval.json</code></td>
                      <td>Draft summary → SHA-256 signed approval</td>
                      <td>Ingest script refuses any summary whose content hash disagrees with <code>approval.json</code> / <code>summary-review.json</code></td>
                    </tr>
                    <tr>
                      <td>4. Quiz Synthesis</td>
                      <td><code>lecture-quiz-bank.py --local-qwen</code> + <code>lecture-quiz-review.mjs</code></td>
                      <td>Approved transcript → 25–30 MCQ bank</td>
                      <td>Key-blind Skeptic review (reviewer solves without seeing answer key), cross-course dedup, verbatim source quotes</td>
                    </tr>
                    <tr>
                      <td>5. Support Sidecars</td>
                      <td>Lane 1 Triage (SSE) + Lane 2 Code/Data Engineer</td>
                      <td>LINE webhook → verified fix + live deploy</td>
                      <td>Lane 1 replies &lt; 60s via free Reply Token; Lane 2 runs <code>npm run build</code> + <code>2,201</code> tests before hotfix cutover</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 09 — PRINTABLE USER & OPERATIONAL SWIMLANE FLOWS                 */}
          {/* =================================================================== */}
          {show("flows") && (
            <section id="flows" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">09</span>
                <h2>{isTh ? "แผนภาพลำดับการทำงานฝั่งผู้ใช้และเบื้องหลัง" : "End-to-End User & Operational Sequence Flows"}</h2>
              </div>

              <p>
                {isTh
                  ? "แยกแผนภาพลำดับการทำงานเป็น 2 กลุ่มชัดเจน เพื่อให้ทั้งวิศวกรและผู้บริหารเห็นภาพตรงกันระหว่าง (1) ขั้นตอนที่เกิดจากการใช้งานของนักศึกษา และ (2) กระบวนการเบื้องหลังด้านเนื้อหา AI และการกู้คืนระบบตาม PDPA"
                  : "Operational sequences are separated into Customer-Facing runtime flows and Non-Functional asynchronous/compliance flows so reviewers can trace latency, security, and failure boundaries independently."}
              </p>

              <h3>9.1 Customer-Facing Flows (OAuth Sign-In · Zero-Payload Push · 5-Min LINE Hotfix)</h3>
              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 330" role="img" aria-label="Customer-Facing Sequence Flows">
                  <defs>
                    <marker id="flArr" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f46e5" />
                    </marker>
                    <marker id="flArrTeal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
                    </marker>
                    <marker id="flArrAmb" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
                    </marker>
                  </defs>

                  {/* Flow A */}
                  <rect x="14" y="12" width="952" height="92" rx="8" fill="rgba(79,70,229,0.05)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="26" y="31" fontSize="10.5" fontWeight="800" fill="#4f46e5">FLOW A · PASSWORDLESS WEB &amp; CAPACITOR SIGN-IN (GOOGLE OAUTH / SIGN IN WITH APPLE)</text>
                  {[
                    ["1. Client App", "Generate challenge\nOpen Auth Session"],
                    ["2. Google / Apple", "Authenticate user\nReturn code/id_token"],
                    ["3. Origin Callback", "Verify HMAC state\n& Apple JWKS RS256"],
                    ["4. One-Time Code", "Bind 60s redeem code\nto client challenge"],
                    ["5. POST /redeem", "Issue HttpOnly Secure\nSameSite=Lax cookie"],
                  ].map(([title, sub], i) => {
                    const x = 26 + i * 188;
                    return (
                      <g key={title}>
                        <rect x={x} y="42" width="166" height="50" rx="6" fill="var(--bg-base)" stroke="#6366f1" strokeWidth="1.2" />
                        <text x={x + 83} y="60" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--text-primary)">{title}</text>
                        <text x={x + 83} y="74" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[0]}</text>
                        <text x={x + 83} y="85" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[1]}</text>
                        {i < 4 && <line x1={x + 166} y1="67" x2={x + 186} y2="67" stroke="#4f46e5" strokeWidth="1.8" markerEnd="url(#flArr)" />}
                      </g>
                    );
                  })}

                  {/* Flow B */}
                  <rect x="14" y="118" width="952" height="92" rx="8" fill="rgba(13,148,136,0.05)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="26" y="137" fontSize="10.5" fontWeight="800" fill="#0d9488">FLOW B · ZERO-PAYLOAD VAPID PUSH NOTIFICATION (ZERO THIRD-PARTY MESSAGE VISIBILITY)</text>
                  {[
                    ["1. Origin Scheduler", "Class/exam trigger\nQueue reminder in DB"],
                    ["2. VAPID P-256 Ping", "Send EMPTY payload\nto APNs / FCM relay"],
                    ["3. Service Worker", "push-sw.js wakes\non student device"],
                    ["4. POST /pending", "Fetch text directly\nfrom termtrail.com"],
                    ["5. Local OS Toast", "Display reminder;\nRelay saw 0 bytes PII"],
                  ].map(([title, sub], i) => {
                    const x = 26 + i * 188;
                    return (
                      <g key={title}>
                        <rect x={x} y="148" width="166" height="50" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                        <text x={x + 83} y="166" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--text-primary)">{title}</text>
                        <text x={x + 83} y="180" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[0]}</text>
                        <text x={x + 83} y="191" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[1]}</text>
                        {i < 4 && <line x1={x + 166} y1="173" x2={x + 186} y2="173" stroke="#0d9488" strokeWidth="1.8" markerEnd="url(#flArrTeal)" />}
                      </g>
                    );
                  })}

                  {/* Flow C */}
                  <rect x="14" y="224" width="952" height="92" rx="8" fill="rgba(217,119,6,0.05)" stroke="#d97706" strokeWidth="1.2" />
                  <text x="26" y="243" fontSize="10.5" fontWeight="800" fill="#d97706">FLOW C · LINE OA STUDENT BUG REPORT → TESTED LIVE DEPLOYMENT (5–10 MIN SLA)</text>
                  {[
                    ["1. Student in LINE", "Reports room/bug\nvia LINE OA chat"],
                    ["2. HMAC Webhook", "Verify signature\nEmit localhost SSE"],
                    ["3. Lane 1 Triage", "Reply < 60s via free\nReply Token + ticket"],
                    ["4. Lane 2 Engineer", "Patch SQL/UI + run\n2,201 Vitest checks"],
                    ["5. Atomic Cutover", "dist.next swap live\n& confirm to student"],
                  ].map(([title, sub], i) => {
                    const x = 26 + i * 188;
                    return (
                      <g key={title}>
                        <rect x={x} y="254" width="166" height="50" rx="6" fill="var(--bg-base)" stroke="#d97706" strokeWidth="1.2" />
                        <text x={x + 83} y="272" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--text-primary)">{title}</text>
                        <text x={x + 83} y="286" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[0]}</text>
                        <text x={x + 83} y="297" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[1]}</text>
                        {i < 4 && <line x1={x + 166} y1="279" x2={x + 186} y2="279" stroke="#d97706" strokeWidth="1.8" markerEnd="url(#flArrAmb)" />}
                      </g>
                    );
                  })}
                </svg>
                <p className="docs-diagram-caption">
                  Figure 9.1 — Customer-Facing Runtime Flows: Passwordless Auth, Zero-Payload Push, and Event-Driven LINE Hotfix Loop.
                </p>
              </div>

              <h3>9.2 Non-Functional Operational Flows (Local Qwen 4 Factory &amp; PDPA Zero-Resurrection Restore)</h3>
              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 226" role="img" aria-label="Non-Functional Operational Flows">
                  {/* Flow D */}
                  <rect x="14" y="12" width="952" height="92" rx="8" fill="rgba(79,70,229,0.05)" stroke="#4f46e5" strokeWidth="1.2" />
                  <text x="26" y="31" fontSize="10.5" fontWeight="800" fill="#4f46e5">FLOW D · SELF-HOSTED LECTURE-TO-QUIZ FACTORY (ZERO CLOUD LLM COST)</text>
                  {[
                    ["1. GPU Whisper", "Dual-pass Thai ASR\n20s chunks + claim"],
                    ["2. Qwen 4 35B-A3B", "Local :9095 (-np 2)\nDraft summary & MCQ"],
                    ["3. ground_audit.py", "Coverage >= 0.80\nExact timestamps"],
                    ["4. Skeptic QA", "Key-blind MCQ solve\nSHA-256 approval"],
                    ["5. Verified Ingest", "Publish to Origin DB\nPRIVATE_TABLES safe"],
                  ].map(([title, sub], i) => {
                    const x = 26 + i * 188;
                    return (
                      <g key={title}>
                        <rect x={x} y="42" width="166" height="50" rx="6" fill="var(--bg-base)" stroke="#6366f1" strokeWidth="1.2" />
                        <text x={x + 83} y="60" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--text-primary)">{title}</text>
                        <text x={x + 83} y="74" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[0]}</text>
                        <text x={x + 83} y="85" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[1]}</text>
                        {i < 4 && <line x1={x + 166} y1="67" x2={x + 186} y2="67" stroke="#4f46e5" strokeWidth="1.8" markerEnd="url(#flArr)" />}
                      </g>
                    );
                  })}

                  {/* Flow E */}
                  <rect x="14" y="118" width="952" height="92" rx="8" fill="rgba(13,148,136,0.05)" stroke="#0d9488" strokeWidth="1.2" />
                  <text x="26" y="137" fontSize="10.5" fontWeight="800" fill="#0d9488">FLOW E · PDPA ERASURE, OFF-NAS ENCRYPTED BACKUP &amp; ZERO-RESURRECTION DISASTER RESTORE</text>
                  {[
                    ["1. User Deletes", "ON DELETE CASCADE\nsecure_delete = ON"],
                    ["2. Deletion Journal", "Append SHA-256 UUID\nSync to NAS (5m)"],
                    ["3. Nightly Backup", "PRAGMA quick_check\nAES-256 DMG (D+6)"],
                    ["4. Disaster Restore", "Decrypt latest DMG\nusing off-NAS key"],
                    ["5. Journal Replay", "Re-purge journal IDs\n0 accounts resurrect"],
                  ].map(([title, sub], i) => {
                    const x = 26 + i * 188;
                    return (
                      <g key={title}>
                        <rect x={x} y="148" width="166" height="50" rx="6" fill="var(--bg-base)" stroke="#0d9488" strokeWidth="1.2" />
                        <text x={x + 83} y="166" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--text-primary)">{title}</text>
                        <text x={x + 83} y="180" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[0]}</text>
                        <text x={x + 83} y="191" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">{sub.split("\n")[1]}</text>
                        {i < 4 && <line x1={x + 166} y1="173" x2={x + 186} y2="173" stroke="#0d9488" strokeWidth="1.8" markerEnd="url(#flArrTeal)" />}
                      </g>
                    );
                  })}
                </svg>
                <p className="docs-diagram-caption">
                  Figure 9.2 — Non-Functional Operational Flows: Local Qwen 4 Content Factory and PDPA Zero-Resurrection Disaster Recovery.
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 10 — TESTING, CI/CD, OBSERVABILITY & EXTERNAL STANDARDS          */}
          {/* =================================================================== */}
          {show("ops") && (
            <section id="ops" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">10</span>
                <h2>{isTh ? "การทดสอบ CI/CD การเฝ้าระวัง และมาตรฐานอ้างอิง" : "Testing, CI/CD, Observability & Authoritative References"}</h2>
              </div>

              <h3>10.1 Automated Verification &amp; Atomic Deployment Pipeline</h3>
              <p>
                Every production deployment runs <code>deploy/update.sh</code> directly on the Production Origin Node. No build artifact is allowed to replace the serving directory until TypeScript compilation, Vite bundling, and all 200 Vitest suites (2,201 assertions) pass cleanly:
              </p>

              <CodeBlock
                label="deploy/update.sh — Atomic Build, Test & Zero-Downtime Cutover"
                code={`git fetch origin && git reset --hard origin/main
npm ci --prefer-offline
npm run build                        # Compiles React 19 SPA into client/dist.next + server tsc
npx vitest run                       # 200 test files · 2,201 assertions (PDPA, Auth, SQL, Audit)
mv client/dist client/dist.prev && mv client/dist.next client/dist
launchctl kickstart -k gui/$(id -u)/com.termtrail.app
curl -fsS http://127.0.0.1:3300/api/health   # Rollback to dist.prev immediately if non-200`}
              />

              <h3>10.2 Observability &amp; Live Telemetry</h3>
              <ul>
                <li><strong>Process Watchdog (<code>watchdog.sh</code>):</strong> Probes <code>127.0.0.1:3300/api/health</code> every 60 seconds; monitors Node RSS, event-loop p95 latency, host memory, and 5xx counters.</li>
                <li><strong>Edge Analytics:</strong> Cloudflare GraphQL telemetry ingested on-demand by <code>/stats</code> (uniques, cache hit ratio, status distribution) without injecting client-side cookies or tracking pixels.</li>
                <li><strong>Capacitor Unified Delivery:</strong> Because iOS and Android shells wrap the live HTTPS origin via Capacitor 8, validated web deployments propagate simultaneously to Web, iOS, and Android users with zero platform drift.</li>
              </ul>

              <h3>10.3 Authoritative External Specifications &amp; Standards</h3>
              <p>
                {isTh
                  ? "เอกสารมาตรฐานสากลและแหล่งอ้างอิงหลักที่สถาปัตยกรรมของ Termtrail ปฏิบัติตาม:"
                  : "Primary RFCs, vendor security specifications, and regulatory standards referenced throughout this architecture:"}
              </p>

              <div className="docs-refs-grid">
                {EXTERNAL_REFS.map((ref) => (
                  <a
                    key={ref.url}
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="docs-ref-link"
                  >
                    <div>
                      <strong>{ref.title}</strong>
                      <span>{ref.note}</span>
                    </div>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </section>
          )}
        </main>

        {/* Right Sticky On-This-Page TOC */}
        <aside className="docs-right-toc" aria-label="On this page">
          <h4>{isTh ? "ในเอกสารนี้" : "Quick Reference"}</h4>
          <ul>
            <li><a href="#overview">01 · Scale &amp; App Screens</a></li>
            <li><a href="#architecture">02 · 6-Tier Architecture</a></li>
            <li><a href="#network">03 · Zero-Trust Perimeter</a></li>
            <li><a href="#hardware">04 · Hardware &amp; Services</a></li>
            <li><a href="#auth">05 · Auth &amp; Cryptography</a></li>
            <li><a href="#security">06 · PDPA &amp; Secrets Vault</a></li>
            <li><a href="#api">07 · HTTP Wire Reference</a></li>
            <li><a href="#workers">08 · Local Qwen 4 Factory</a></li>
            <li><a href="#flows">09 · Sequence Flows</a></li>
            <li><a href="#ops">10 · CI/CD &amp; RFC Links</a></li>
          </ul>
        </aside>
      </div>
    </div>
  );
}

export default function DeveloperDocs() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <DocsWiki />
      </LanguageProvider>
    </ThemeProvider>
  );
}
