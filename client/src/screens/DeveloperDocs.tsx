import { useEffect, useMemo, useState } from "react";
import { withBase } from "../base.ts";
import Logo from "../components/Logo.tsx";
import { LanguageProvider, LanguageToggle, useT } from "../i18n.tsx";
import "./DeveloperDocs.css";

const ACCOUNT_DELETE_ENDPOINT = ["/api", "account", "delete"].join("/");

// Monochrome Whitepaper Palette + 1 Single Accent (#2563eb)
const MONO = {
  bg: "#ffffff",
  surface: "#f8fafc",
  surface2: "#f1f5f9",
  border: "#cbd5e1",
  borderLight: "#e2e8f0",
  ink: "#0f172a",
  ink2: "#475569",
  ink3: "#64748b",
  accent: "#2563eb",
  accentSoft: "#eff6ff",
  accentBorder: "#93c5fd",
} as const;

type ChapterMeta = {
  id: string;
  num: string;
  titleEn: string;
  titleTh: string;
  shortEn: string;
  keywords: string;
};

const CHAPTERS: ChapterMeta[] = [
  { id: "context", num: "01", titleEn: "System Context, SLOs, and Client Views", titleTh: "บริบทระบบ SLO และหน้าจอผู้ใช้", shortEn: "01 · Context & SLOs", keywords: "context slo sla metrics wireframes today trail studyplan timetable exams map capacitor react sqlite" },
  { id: "architecture", num: "02", titleEn: "System Architecture and Trust Boundaries", titleTh: "สถาปัตยกรรมระบบและขอบเขตความเชื่อถือ", shortEn: "02 · Architecture", keywords: "architecture tiers monolith react express sqlite edge worker cloudflare trust boundary" },
  { id: "network", num: "03", titleEn: "Network Topology and Zero-Trust Access", titleTh: "โครงข่ายและการเข้าถึงแบบ Zero-Trust", shortEn: "03 · Network & Access", keywords: "network topology zero trust cloudflared tunnel quic tailscale wireguard firewall port nas ingress" },
  { id: "compute", num: "04", titleEn: "Compute Nodes, Services, and Fault Isolation", titleTh: "โหนดประมวลผล เซอร์วิส และการแยกความเสียหาย", shortEn: "04 · Compute & Isolation", keywords: "compute topology hardware fleet server mac mini apple silicon gpu workstation nas launchd vram fault isolation" },
  { id: "identity", num: "05", titleEn: "Identity, Authentication, and Session Lifecycle", titleTh: "การยืนยันตัวตนและวงจรเซสชัน", shortEn: "05 · Identity & Auth", keywords: "identity auth oauth google apple jwks hmac state form_post redeem session cookie timingsafeequal" },
  { id: "data-governance", num: "06", titleEn: "PII Protection, Classification, and Retention", titleTh: "การคุ้มครอง PII การจำแนกข้อมูล และระยะเวลาจัดเก็บ", shortEn: "06 · PII & Retention", keywords: "pii pdpa data classification inventory retention ttl wipeout storage duration subprocessor deletion minimization" },
  { id: "security", num: "07", titleEn: "Security Controls, Threat Mitigations, and Secrets", titleTh: "มาตรการความปลอดภัย การลดภัยคุกคาม และความลับ", shortEn: "07 · Security & Secrets", keywords: "security threat model hsts loopback secure_delete vacuum fontsource vapid push consent secrets chmod 600" },
  { id: "disaster-recovery", num: "08", titleEn: "Disaster Recovery, Backups, and RPO/RTO Runbook", titleTh: "การกู้คืนระบบ แผนสำรองข้อมูล และ RPO/RTO", shortEn: "08 · Disaster Recovery", keywords: "disaster recovery dr bc rpo rto backup nas aes-256 dmg deletion journal zero resurrection runbook restore" },
  { id: "api", num: "09", titleEn: "HTTP API Specification (Wire Contracts)", titleTh: "ข้อกำหนด HTTP API (Wire Contracts)", shortEn: "09 · HTTP Contracts", keywords: "api http rest json health auth me redeem push calendar ics lecture summary quiz line webhook delete" },
  { id: "pipelines", num: "10", titleEn: "Offline Compute Pipelines and Quality Gates", titleTh: "ท่อประมวลผลออฟไลน์และด่านตรวจคุณภาพ", shortEn: "10 · Offline Pipelines", keywords: "pipelines workers whisper qwen 35b llama-server ground_audit skeptic qa quiz line support sidecar sse" },
  { id: "hardening", num: "11", titleEn: "Hardening Plan and Future-State Architecture", titleTh: "แผนยกระดับความมั่นคงและสถาปัตยกรรมอนาคต", shortEn: "11 · Hardening Plan", keywords: "hardening roadmap future state litestream off-site failover gameday dr csp rate limit key rotation registrar" },
  { id: "flows", num: "12", titleEn: "Sequence Flows (Runtime and Asynchronous)", titleTh: "แผนภาพลำดับการทำงาน (Runtime และ Async)", shortEn: "12 · Sequence Flows", keywords: "sequence flow swimlane user login push line support factory pdpa restore" },
  { id: "release", num: "13", titleEn: "Verification, Release Process, and Standards", titleTh: "การทดสอบ ขั้นตอนปล่อยรุ่น และมาตรฐานอ้างอิง", shortEn: "13 · Verification & RFCs", keywords: "testing verification vitest release engineering ci cd deploy atomic observability health watchdog rfc standards ste100" },
];

const APP_SCREENS = [
  {
    file: "today",
    titleEn: "Daily Schedule View (/today)",
    titleTh: "หน้าตารางรายวัน (/today)",
    routes: "GET /api/auth/me · GET /api/enrollments · POST /api/push/pending",
    descEn: "Shows daily class times, exam countdowns, and direct links to lecture summaries and practice quizzes.",
    descTh: "แสดงตารางเรียนรายวัน นับถอยหลังวันสอบ และลิงก์ตรงไปสรุปคำบรรยายกับแบบฝึกหัด",
  },
  {
    file: "trail",
    titleEn: "Degree Audit View (/trail)",
    titleTh: "หน้าตรวจสอบหน่วยกิต (/trail)",
    routes: "GET /api/programmes/:id · GET /api/credits · PUT /api/passed",
    descEn: "Calculates completed and remaining credits across General Ed, Core, Major, and Free Elective rules.",
    descTh: "คำนวณหน่วยกิตที่ผ่านและคงเหลือตามเกณฑ์หมวดศึกษาทั่วไป วิชาแกน วิชาเอก และวิชาเลือกเสรี",
  },
  {
    file: "studyplan",
    titleEn: "Lecture Summary View (/study)",
    titleTh: "หน้าสรุปคำบรรยายและฝึกทำ (/study)",
    routes: "GET /api/lectures/summaries/:code/:no · POST /api/lecture-quizzes/start",
    descEn: "Displays timestamp-linked lecture summaries, private student notes, and server-graded practice quizzes.",
    descTh: "แสดงสรุปคำบรรยายที่อ้างอิงเวลาจริง โน้ตส่วนตัว และข้อสอบฝึกหัดที่ตรวจคะแนนฝั่งเซิร์ฟเวอร์",
  },
  {
    file: "timetable",
    titleEn: "Timetable and Calendar Sync (/timetable)",
    titleTh: "ตารางเรียนและซิงก์ปฏิทิน (.ics)",
    routes: "GET /api/courses/search · GET /api/calendar-feed",
    descEn: "Checks weekly class schedules for time conflicts and provides a tokenized RFC 5545 calendar feed.",
    descTh: "ตรวจเวลาเรียนชนกันรายสัปดาห์ พร้อมสร้างฟีดปฏิทินมาตรฐาน RFC 5545 แบบใช้โทเคน",
  },
  {
    file: "exams",
    titleEn: "Exam Schedule View (/exams)",
    titleTh: "ตารางสอบและ e-Testing (/exams)",
    routes: "GET /api/exams · GET /api/enrollments",
    descEn: "Detects exam date conflicts across regular and e-Testing sessions and schedules zero-payload reminders.",
    descTh: "ตรวจวันสอบชนทั้งรอบปกติและ e-Testing พร้อมตั้งเวลาแจ้งเตือนแบบ Zero-Payload",
  },
  {
    file: "map",
    titleEn: "Offline Campus Map (/map)",
    titleTh: "แผนที่อาคารเรียนแบบออฟไลน์ (/map)",
    routes: "Static client bundle · 0 external tile or tracker requests",
    descEn: "Maps room codes to campus buildings inside the app bundle with zero external network calls.",
    descTh: "เชื่อมรหัสห้องเรียนกับอาคารในตัวแอปโดยไม่ส่งคำขอออกไปยังผู้ให้บริการแผนที่ภายนอก",
  },
];

const EXTERNAL_REFS = [
  { title: "ASD-STE100 — Simplified Technical English Specification", url: "https://asd-ste100.org/", note: "Controlled English standard applied to all English prose and procedures in this document." },
  { title: "RFC 6749 — The OAuth 2.0 Authorization Framework", url: "https://datatracker.ietf.org/doc/html/rfc6749", note: "Authorization Code Flow for Google OAuth and native Capacitor sign-in." },
  { title: "RFC 8292 — Voluntary Application Server Identification (VAPID)", url: "https://datatracker.ietf.org/doc/html/rfc8292", note: "ECDSA P-256 sender authentication for empty push wake signals." },
  { title: "RFC 5545 — Internet Calendaring and Scheduling (iCalendar)", url: "https://datatracker.ietf.org/doc/html/rfc5545", note: "Calendar feed format for GET /api/calendar-feed in the Asia/Bangkok time zone." },
  { title: "RFC 6797 — HTTP Strict Transport Security (HSTS)", url: "https://datatracker.ietf.org/doc/html/rfc6797", note: "Enforced by server/src/transport.ts with max-age=31536000." },
  { title: "RFC 2104 — HMAC: Keyed-Hashing for Message Authentication", url: "https://datatracker.ietf.org/doc/html/rfc2104", note: "HMAC-SHA256 verification for stateless OAuth state and LINE webhooks." },
  { title: "SQLite Write-Ahead Logging (WAL) and PRAGMA secure_delete", url: "https://www.sqlite.org/wal.html", note: "Concurrent reads, ACID writes, and zero-fill deletion of freed pages." },
  { title: "Cloudflare Zero Trust Tunnel Documentation", url: "https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/", note: "Outbound-only QUIC/TLS tunnel with zero open inbound router ports." },
  { title: "Sign in with Apple REST API and JWKS Verification", url: "https://developer.apple.com/documentation/sign_in_with_apple/fetch_apple_s_public_key_for_verifying_token_signature", note: "RS256 ID token validation against Apple rotating public keys." },
  { title: "LINE Messaging API — Webhook Signature Verification", url: "https://developers.line.biz/en/docs/messaging-api/receiving-messages/", note: "Raw-body HMAC-SHA256 signature verification and Reply API rules." },
  { title: "Tailscale Architecture (WireGuard Mesh)", url: "https://tailscale.com/blog/how-tailscale-works", note: "End-to-end encrypted private mesh for admin SSH and worker traffic." },
  { title: "Capacitor 8 — Native Cross-Platform Runtime", url: "https://capacitorjs.com/docs", note: "Wraps the React 19 web client once for iOS and Android distribution." },
  { title: "PDPC Thailand — Personal Data Protection Act B.E. 2562", url: "https://www.pdpc.or.th/", note: "Governs data minimization, AI consent, export, deletion, and backup retention." },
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
  return (
    <svg className="docs-wireframe" viewBox="0 0 320 190" role="img" aria-label={`${id} UI architectural wireframe`}>
      <rect x="0" y="0" width="320" height="190" fill={MONO.bg} />
      <rect x="0" y="0" width="320" height="24" fill={MONO.surface} />
      <line x1="0" y1="24" x2="320" y2="24" stroke={MONO.borderLight} strokeWidth="1" />
      <circle cx="12" cy="12" r="2.8" fill={MONO.border} />
      <circle cx="22" cy="12" r="2.8" fill={MONO.border} />
      <circle cx="32" cy="12" r="2.8" fill={MONO.border} />
      <rect x="46" y="7" width="160" height="10" fill={MONO.bg} stroke={MONO.borderLight} strokeWidth="0.9" />
      <text x="52" y="14.5" fontSize="6.5" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>
        termtrail.com/{id === "today" ? "" : id}
      </text>
      <rect x="266" y="7" width="44" height="10" fill={MONO.surface2} stroke={MONO.border} strokeWidth="0.8" />
      <text x="288" y="14.5" textAnchor="middle" fontSize="5.8" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>
        SCHEMATIC
      </text>

      {id === "today" && (
        <g>
          <rect x="14" y="34" width="166" height="24" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <rect x="22" y="41" width="78" height="4.5" fill={MONO.ink} opacity="0.7" />
          <rect x="22" y="49" width="118" height="3.5" fill={MONO.ink3} opacity="0.45" />
          <rect x="188" y="34" width="118" height="24" fill={MONO.accentSoft} stroke={MONO.accentBorder} strokeWidth="0.9" />
          <text x="247" y="45" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={MONO.accent}>NEXT EXAM: 12D</text>
          <text x="247" y="54" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>VAPID PUSH ARMED</text>
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <g key={i}>
              <rect x={14 + i * 42.5} y="66" width="36" height="20" fill={i === 2 ? MONO.accent : MONO.surface} stroke={i === 2 ? MONO.accent : MONO.border} strokeWidth="0.9" />
              <text x={32 + i * 42.5} y="79" textAnchor="middle" fontSize="7" fontWeight="700" fill={i === 2 ? "#ffffff" : MONO.ink2}>{d}</text>
            </g>
          ))}
          <rect x="14" y="94" width="292" height="38" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <rect x="14" y="94" width="3.5" height="38" fill={MONO.accent} />
          <text x="26" y="108" fontSize="7.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>09:30 · LAW1101 · VPB 401</text>
          <rect x="26" y="115" width="115" height="3.5" fill={MONO.ink3} opacity="0.45" />
          <rect x="210" y="105" width="42" height="16" fill={MONO.accentSoft} stroke={MONO.accentBorder} strokeWidth="0.8" />
          <text x="231" y="115.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={MONO.accent}>NOTES</text>
          <rect x="256" y="105" width="42" height="16" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.8" />
          <text x="277" y="115.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={MONO.ink2}>QUIZ</text>

          <rect x="14" y="140" width="292" height="38" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <rect x="14" y="140" width="3.5" height="38" fill={MONO.ink2} />
          <text x="26" y="154" fontSize="7.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>13:30 · POL2109 · SBB 302</text>
          <rect x="26" y="161" width="132" height="3.5" fill={MONO.ink3} opacity="0.45" />
          <rect x="210" y="151" width="88" height="16" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.8" />
          <text x="254" y="161.5" textAnchor="middle" fontSize="6" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>PREP · LECTURE NOTES</text>
        </g>
      )}

      {id === "trail" && (
        <g>
          <rect x="14" y="34" width="292" height="34" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="24" y="47" fontSize="7.5" fontWeight="700" fill={MONO.ink}>DEGREE CREDIT AUDIT · 96 / 132 CREDITS</text>
          <rect x="24" y="54" width="272" height="6" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
          <rect x="24" y="54" width="198" height="6" fill={MONO.accent} />
          {[
            ["GEN-ED", "30 / 30", 100, true, 14, 76],
            ["CORE MAJOR", "42 / 48", 87, true, 164, 76],
            ["ELECTIVES", "18 / 36", 50, false, 14, 130],
            ["FREE ELEC", "6 / 18", 33, false, 164, 130],
          ].map(([label, frac, pct, hi, x, y]) => (
            <g key={String(label)}>
              <rect x={Number(x)} y={Number(y)} width="142" height="46" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
              <text x={Number(x) + 10} y={Number(y) + 15} fontSize="7" fontWeight="800" fontFamily="ui-monospace, monospace" fill={MONO.ink}>{label}</text>
              <text x={Number(x) + 132} y={Number(y) + 15} textAnchor="end" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={hi ? MONO.accent : MONO.ink2}>{frac}</text>
              <rect x={Number(x) + 10} y={Number(y) + 23} width="122" height="5" fill={MONO.surface2} stroke={MONO.borderLight} strokeWidth="0.7" />
              <rect x={Number(x) + 10} y={Number(y) + 23} width={Number(pct) * 1.22} height="5" fill={hi ? MONO.accent : MONO.ink2} />
              <text x={Number(x) + 10} y={Number(y) + 39} fontSize="6" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>RULE SOLVER · {pct}%</text>
            </g>
          ))}
        </g>
      )}

      {id === "studyplan" && (
        <g>
          <rect x="14" y="34" width="186" height="144" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
          <text x="24" y="48" fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={MONO.ink}>POL2109 · LECTURE 01</text>
          <rect x="144" y="39" width="48" height="12" fill={MONO.surface2} stroke={MONO.border} strokeWidth="0.7" />
          <text x="168" y="47.5" textAnchor="middle" fontSize="5.8" fontWeight="700" fill={MONO.ink2}>COV 0.95</text>
          {[0, 1, 2, 3].map((row) => (
            <g key={row}>
              <rect x="24" y={60 + row * 28} width="32" height="12" fill={MONO.accentSoft} stroke={MONO.accentBorder} strokeWidth="0.7" />
              <text x="40" y={68.5 + row * 28} textAnchor="middle" fontSize="6" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.accent}>
                {`0${row + 1}:${row * 14 + 10}`}
              </text>
              <rect x="62" y={62 + row * 28} width="126" height="3.8" fill={MONO.ink} opacity="0.65" />
              <rect x="62" y={70 + row * 28} width="102" height="3.2" fill={MONO.ink3} opacity="0.45" />
            </g>
          ))}
          <rect x="208" y="34" width="98" height="68" fill={MONO.surface} stroke={MONO.accentBorder} strokeWidth="1" />
          <text x="218" y="48" fontSize="7" fontWeight="800" fill={MONO.accent}>ADAPTIVE QUIZ</text>
          <rect x="218" y="55" width="78" height="3.5" fill={MONO.ink3} opacity="0.5" />
          <rect x="218" y="64" width="78" height="12" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
          <rect x="218" y="80" width="78" height="12" fill={MONO.accent} />
          <text x="257" y="88.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#ffffff">START 10 Qs</text>

          <rect x="208" y="110" width="98" height="68" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="218" y="124" fontSize="7" fontWeight="800" fill={MONO.ink}>ANNOTATIONS</text>
          <rect x="218" y="132" width="78" height="14" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
          <rect x="218" y="152" width="78" height="14" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
        </g>
      )}

      {id === "timetable" && (
        <g>
          <rect x="14" y="32" width="184" height="20" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="22" y="45" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>0 TIME CONFLICTS DETECTED</text>
          <rect x="204" y="32" width="102" height="20" fill={MONO.accentSoft} stroke={MONO.accentBorder} strokeWidth="0.9" />
          <text x="255" y="45" textAnchor="middle" fontSize="6.3" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.accent}>SYNC RFC 5545 .ICS</text>
          <rect x="14" y="58" width="292" height="120" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
          {["MON", "TUE", "WED", "THU", "FRI"].map((day, idx) => (
            <g key={day}>
              <text x={54 + idx * 54} y="71" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>{day}</text>
              <line x1={27 + idx * 54} y1="76" x2={27 + idx * 54} y2="178" stroke={MONO.borderLight} strokeWidth="0.8" />
            </g>
          ))}
          <line x1="14" y1="76" x2="306" y2="76" stroke={MONO.border} strokeWidth="0.8" />
          <line x1="14" y1="110" x2="306" y2="110" stroke={MONO.borderLight} strokeWidth="0.7" />
          <line x1="14" y1="144" x2="306" y2="144" stroke={MONO.borderLight} strokeWidth="0.7" />
          <rect x="30" y="80" width="48" height="26" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1" />
          <text x="54" y="95" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.accent}>LAW1101</text>
          <rect x="84" y="114" width="48" height="26" fill={MONO.surface2} stroke={MONO.border} strokeWidth="1" />
          <text x="108" y="129" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>POL2109</text>
          <rect x="138" y="80" width="48" height="26" fill={MONO.surface2} stroke={MONO.border} strokeWidth="1" />
          <text x="162" y="95" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>ENG1001</text>
          <rect x="192" y="148" width="48" height="24" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1" />
          <text x="216" y="162" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.accent}>RAM1111</text>
          <rect x="246" y="114" width="54" height="26" fill={MONO.surface2} stroke={MONO.border} strokeWidth="1" />
          <text x="273" y="129" textAnchor="middle" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>ACC1101</text>
        </g>
      )}

      {id === "exams" && (
        <g>
          <rect x="14" y="34" width="292" height="22" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="24" y="48" fontSize="6.8" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>EXAM COLLISION CHECK: PASS (0 OVERLAPS)</text>
          {[
            ["LAW1101", "18 MAR · 09:30", "VPB 401", "FINAL", false],
            ["POL2109", "20 MAR · 13:30", "SBB 302", "FINAL", false],
            ["RAM1111", "22 MAR · 10:00", "E-TEST LAB", "E-TEST", true],
          ].map(([code, dt, room, tag, hi], idx) => (
            <g key={String(code)}>
              <rect x="14" y={64 + idx * 38} width="292" height="32" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
              <text x="24" y={78 + idx * 38} fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={MONO.ink}>{code}</text>
              <text x="24" y={89 + idx * 38} fontSize="6.2" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>{dt}</text>
              <text x="165" y={83 + idx * 38} fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>{room}</text>
              <rect x="244" y={72 + idx * 38} width="52" height="16" fill={hi ? MONO.accentSoft : MONO.surface} stroke={hi ? MONO.accentBorder : MONO.border} strokeWidth="0.8" />
              <text x="270" y={82.5 + idx * 38} textAnchor="middle" fontSize="6" fontWeight="700" fontFamily="ui-monospace, monospace" fill={hi ? MONO.accent : MONO.ink2}>{tag}</text>
            </g>
          ))}
        </g>
      )}

      {id === "map" && (
        <g>
          <rect x="14" y="34" width="292" height="144" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <line x1="14" y1="84" x2="306" y2="84" stroke={MONO.borderLight} strokeWidth="5" />
          <line x1="120" y1="34" x2="120" y2="178" stroke={MONO.borderLight} strokeWidth="5" />
          <line x1="226" y1="34" x2="226" y2="178" stroke={MONO.borderLight} strokeWidth="4" />
          <rect x="28" y="44" width="74" height="30" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <text x="65" y="62" textAnchor="middle" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>KLB</text>
          <rect x="136" y="44" width="74" height="30" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1.4" />
          <text x="173" y="62" textAnchor="middle" fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={MONO.accent}>VPB 401</text>
          <rect x="28" y="98" width="74" height="64" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <text x="65" y="133" textAnchor="middle" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>SBB</text>
          <rect x="136" y="98" width="74" height="38" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <text x="173" y="120" textAnchor="middle" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>VKB</text>
          <circle cx="173" cy="44" r="4" fill={MONO.accent} />
          <rect x="234" y="98" width="64" height="70" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <text x="266" y="114" textAnchor="middle" fontSize="6.5" fontWeight="800" fill={MONO.ink}>OFFLINE</text>
          <text x="266" y="125" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>LOCAL SVG</text>
          <text x="266" y="138" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>0 TRACKERS</text>
          <text x="266" y="151" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>0 EXT TILES</text>
        </g>
      )}
    </svg>
  );
}

function DocsWiki() {
  const { lang } = useT();
  const isTh = lang === "th";
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState("context");

  useEffect(() => {
    document.title = isTh
      ? "ข้อกำหนดสถาปัตยกรรมและความปลอดภัย — Termtrail"
      : "Termtrail System Design and Production Readiness Specification (ASD-STE100)";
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
            <span className="docs-version-pill">SYSTEM SPEC · ASD-STE100 · REV 2/2569</span>
          </div>

          <div className="docs-topbar-actions">
            <input
              type="search"
              className="docs-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isTh ? "กรองหัวข้อ (เช่น PII, RPO, OAuth)..." : "Filter chapters (e.g. PII, RPO, OAuth)..."}
              aria-label={isTh ? "ค้นหาเอกสาร" : "Filter documentation chapters"}
            />
            <button
              type="button"
              className="docs-btn docs-btn-primary"
              onClick={() => window.print()}
            >
              {isTh ? "พิมพ์ / บันทึก PDF" : "Print / Save PDF"}
            </button>
            <a className="docs-btn" href={withBase("/")}>
              {isTh ? "เปิดแอป" : "Open App"}
            </a>
            <LanguageToggle />
          </div>
        </div>
      </header>

      <div className="docs-shell">
        {/* Left Sticky Wiki Navigation */}
        <aside className="docs-sidebar" aria-label="Specification chapters">
          <p className="docs-nav-heading">{isTh ? "สารบัญข้อกำหนด" : "System Specification"}</p>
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
              TERMTRAIL TECHNICAL SPECIFICATION · ASD-STE100 CONTROLLED ENGLISH · PRODUCTION READINESS
            </p>
            <h1>
              {isTh
                ? "ข้อกำหนดสถาปัตยกรรม การคุ้มครองข้อมูล และการกู้คืนระบบ (Termtrail)"
                : "Termtrail System Architecture, Data Protection, and Recovery Specification"}
            </h1>
            <p className="docs-hero-lead">
              {isTh
                ? "เอกสารนี้อธิบายสถาปัตยกรรมระบบ โครงข่าย Zero-Trust การยืนยันตัวตน การคุ้มครองข้อมูลส่วนบุคคล (PDPA) แผนกู้คืนระบบ (RPO/RTO) ข้อกำหนด HTTP API และท่อประมวลผล AI ในเครื่อง สำหรับวิศวกรซอฟต์แวร์ ผู้ตรวจสอบความปลอดภัย และผู้บริหารเทคโนโลยี"
                : "This specification describes the Termtrail system architecture for software engineers, security auditors, and technology directors. It covers the six-tier runtime, zero-inbound-port network, passwordless authentication, PDPA data retention, disaster recovery procedures, HTTP wire contracts, and local compute pipelines. English text follows ASD-STE100 Simplified Technical English."}
            </p>

            <div className="docs-meta-strip">
              <div className="docs-meta-card">
                <span>Runtime Stack</span>
                <strong>React 19 · Node 24 · SQLite WAL</strong>
              </div>
              <div className="docs-meta-card">
                <span>Client Targets</span>
                <strong>Web + Capacitor 8 (iOS/Android)</strong>
              </div>
              <div className="docs-meta-card">
                <span>Release Gate</span>
                <strong>100% Automated Regression Gate</strong>
              </div>
              <div className="docs-meta-card">
                <span>Recovery Targets</span>
                <strong>RPO &le; 24h (5m Wipe) · RTO &lt; 30m</strong>
              </div>
            </div>
          </section>

          {/* Inline Master TOC */}
          <nav className="docs-toc-box" aria-label="Master Table of Contents">
            <h2>{isTh ? "สารบัญฉบับเต็ม" : "Table of Contents"}</h2>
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
          {/* CH 01 — SYSTEM CONTEXT, SLOS, AND CLIENT VIEWS                      */}
          {/* =================================================================== */}
          {show("context") && (
            <section id="context" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">01</span>
                <h2>{isTh ? "บริบทระบบ SLO และหน้าจอผู้ใช้" : "System Context, SLOs, and Client Views"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail ใช้สถาปัตยกรรมแบบ Single-Origin Modular Monolith สำหรับภาระงานที่เน้นการอ่านเป็นหลัก (~95% Read) เซิร์ฟเวอร์ Node.js และ SQLite WAL ตอบสนองคำขอของนักศึกษาภายในระดับมิลลิวินาที ส่วนงานประมวลผล AI ที่ใช้ทรัพยากรสูงทำงานแยกบนเครื่องภายในเพื่อคุมต้นทุน Cloud Inference ให้เป็นศูนย์"
                  : "Termtrail runs as a single-origin modular monolith. Student traffic is approximately 95% read requests within Thailand. An in-process Node.js and SQLite WAL server answers interactive requests in under 10 ms. Separate local compute nodes run speech transcription and LLM synthesis at zero cloud inference cost."}
              </p>

              <div className="docs-callout">
                <strong>Design Decision: Single-Origin Modular Monolith</strong>
                <p>
                  This design removes inter-service RPC hops, distributed transaction locks, and external database pools.
                  It gives predictable read latency, atomic single-file backups, fast rollbacks, and a full automated test gate
                  before each release. Offline compute nodes stay physically separate from live serving storage.
                </p>
              </div>

              <h3>1.1 Service Level Objectives (SLOs) and Capacity Limits</h3>
              <p>
                {isTh
                  ? "ตารางด้านล่างระบุเป้าหมาย SLO และขีดจำกัดเชิงสถาปัตยกรรมแบบคงที่ โดยไม่ระบุตัวเลขรายวันที่เปลี่ยนแปลงตามเวลา ตัวชี้วัดการทำงานสดถูกจำกัดสิทธิ์ไว้ในระบบเฝ้าระวังภายในสำหรับผู้ดูแลระบบเท่านั้น"
                  : "Table 1.1 defines fixed architectural SLO targets and capacity limits. It does not list daily counts that change over time. Authenticated operators monitor live metrics on internal dashboards."}
              </p>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>Target or Capacity Limit</th>
                      <th>Control Mechanism</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Single-Node Capacity</td>
                      <td>Read-dominant WAL workload (<code>~95%</code> reads). Supports <code>100k+</code> accounts on dedicated Apple Silicon NVMe.</td>
                      <td>Internal operator capacity and disk monitoring.</td>
                    </tr>
                    <tr>
                      <td>Origin Read Latency (p95)</td>
                      <td><code>&lt; 25 ms</code> at origin. <code>&lt; 120 ms</code> end-to-end at regional PoP.</td>
                      <td>In-process <code>better-sqlite3</code> prepared statements and Cloudflare immutable asset cache (<code>max-age=31536000</code>).</td>
                    </tr>
                    <tr>
                      <td>Release Verification</td>
                      <td><code>100%</code> pass rate across the full Vitest regression suite.</td>
                      <td><code>deploy/update.sh</code> blocks release cutover if any test fails.</td>
                    </tr>
                    <tr>
                      <td>Curriculum Hotfix Time</td>
                      <td><code>&lt; 15 min</code> from LINE report to verified production deploy.</td>
                      <td>Event-driven 2-lane support pipeline and atomic directory swap.</td>
                    </tr>
                    <tr>
                      <td>Account Deletion SLA</td>
                      <td>Immediate live deletion. <code>&le; 14 days</code> maximum backup retention.</td>
                      <td><code>PRAGMA secure_delete = ON</code>, D+6 encrypted backup prune, and Deletion Journal replay.</td>
                    </tr>
                    <tr>
                      <td>Cloud LLM Inference Cost</td>
                      <td><code>\$0 / token</code> for offline transcription, summaries, and quizzes.</td>
                      <td>Local Dual-GPU Whisper and local Apple Silicon <code>Qwen 4 35B-A3B</code>.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>1.2 Client Views and API Mapping (Wireframe Schematics)</h3>
              <p>
                {isTh
                  ? "แผนภาพ Wireframe ด้านล่างแสดงหน้าจอหลัก 6 หน้าของ React 19 SPA พร้อมเส้นทาง HTTP API ที่แต่ละหน้าเรียกใช้งาน"
                  : "Figure 1.1 shows wireframe schematics for the six primary React 19 views. Each caption lists the HTTP endpoints that supply data to that view."}
              </p>

              <div className="docs-shots-grid">
                {APP_SCREENS.map((screen) => (
                  <figure className="docs-shot-card" key={screen.file}>
                    <ScreenWireframe id={screen.file} />
                    <figcaption>
                      <strong>{isTh ? screen.titleTh : screen.titleEn}</strong>
                      <div className="docs-shot-routes">{screen.routes}</div>
                      {isTh ? screen.descTh : screen.descEn}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 02 — SYSTEM ARCHITECTURE AND TRUST BOUNDARIES                    */}
          {/* =================================================================== */}
          {show("architecture") && (
            <section id="architecture" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">02</span>
                <h2>{isTh ? "สถาปัตยกรรมระบบและขอบเขตความเชื่อถือ" : "System Architecture and Trust Boundaries"}</h2>
              </div>

              <p>
                {isTh
                  ? "ระบบแบ่งออกเป็น 6 ชั้นตามขอบเขตความเชื่อถืออย่างชัดเจน อุปกรณ์ภายนอกเชื่อมต่อได้เฉพาะ Cloudflare Edge เซิร์ฟเวอร์หลักรับทราฟฟิกเฉพาะ Loopback ส่วนโหนด AI และคลังสำรองข้อมูลสื่อสารผ่าน WireGuard หรือ LAN แยกส่วนเท่านั้น"
                  : "Termtrail separates the system into six isolated tiers. Public clients connect only to Cloudflare Edge. The origin server binds only to loopback. Offline compute nodes and backup storage communicate only through WireGuard or an isolated local VLAN."}
              </p>

              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 620" role="img" aria-label="Termtrail 6-Tier System Architecture Diagram">
                  <defs>
                    <marker id="docArrAccent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={MONO.accent} />
                    </marker>
                    <marker id="docArrMono" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={MONO.ink2} />
                    </marker>
                  </defs>

                  <rect x="20" y="14" width="940" height="76" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="34" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>TIER 1 · CLIENT &amp; TOUCHPOINT SURFACES</text>
                  {[
                    [36, 210, "Web SPA + PWA", "React 19 · TS · push-sw.js"],
                    [264, 215, "iOS & Android Apps", "Capacitor 8 · Custom URL Scheme"],
                    [498, 215, "Calendar & Push Relays", "RFC 5545 .ics · APNs / FCM"],
                    [732, 212, "LINE OA Student Chat", "Webhook POST + Reply Token"],
                  ].map(([x, w, title, sub]) => (
                    <g key={String(title)}>
                      <rect x={Number(x)} y="42" width={Number(w)} height="38" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                      <text x={Number(x) + Number(w) / 2} y="58" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x={Number(x) + Number(w) / 2} y="72" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub}</text>
                    </g>
                  ))}

                  <line x1="255" y1="90" x2="255" y2="128" stroke={MONO.accent} strokeWidth="1.8" markerStart="url(#docArrAccent)" markerEnd="url(#docArrAccent)" />
                  <text x="266" y="113" fontSize="10" fontWeight="700" fill={MONO.accent}>HTTPS TLS 1.3 · Signed Session Cookie · JSON / Immutable Assets</text>
                  <line x1="838" y1="90" x2="838" y2="128" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />
                  <text x="848" y="113" fontSize="10" fontWeight="700" fill={MONO.ink2}>HMAC Webhook</text>

                  <rect x="20" y="130" width="940" height="72" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="150" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>TIER 2 · ZERO-TRUST EDGE, DNS &amp; EXTERNAL IDENTITY PROVIDERS</text>
                  <rect x="36" y="158" width="320" height="34" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="196" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Cloudflare Edge (WAF · DDoS · CDN · TLS 1.3)</text>
                  <rect x="376" y="158" width="270" height="34" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="511" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Google OAuth 2.0 &amp; Apple JWKS</text>
                  <rect x="666" y="158" width="278" height="34" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="805" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>LINE Messaging API Platform</text>

                  <line x1="196" y1="202" x2="196" y2="244" stroke={MONO.accent} strokeWidth="2" markerStart="url(#docArrAccent)" markerEnd="url(#docArrAccent)" />
                  <text x="208" y="227" fontSize="10" fontWeight="700" fill={MONO.accent}>Outbound-Only cloudflared QUIC/TLS Tunnel → 127.0.0.1:3300 (0 Open Router Ports)</text>

                  <rect x="20" y="246" width="940" height="92" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1.5" />
                  <text x="34" y="266" fontSize="10.5" fontWeight="800" fill={MONO.accent}>TIER 3 · PRODUCTION ORIGIN MONOLITH (Node.js 24 · Express 5 · TypeScript · Loopback-Only 127.0.0.1:3300)</text>
                  {[
                    [36, 170, "Transport & Auth", "HSTS · OAuth · Apple · Sessions"],
                    [220, 175, "Academic Core APIs", "Programmes · Audit · .ics"],
                    [409, 175, "Study & Quiz Engine", "Summaries · Quizzes · Notes"],
                    [598, 165, "Privacy & Push Core", "VAPID · Export · Cascade Del"],
                    [777, 167, "LINE Support Bus", "HMAC Ingest · Localhost SSE"],
                  ].map(([x, w, title, sub]) => (
                    <g key={String(title)}>
                      <rect x={Number(x)} y="276" width={Number(w)} height="50" fill={MONO.bg} stroke={MONO.accentBorder} strokeWidth="1" />
                      <text x={Number(x) + Number(w) / 2} y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x={Number(x) + Number(w) / 2} y="313" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub}</text>
                    </g>
                  ))}

                  <line x1="250" y1="338" x2="250" y2="380" stroke={MONO.ink2} strokeWidth="1.8" markerStart="url(#docArrMono)" markerEnd="url(#docArrMono)" />
                  <text x="262" y="363" fontSize="10" fontWeight="700" fill={MONO.ink2}>In-Process C++ FFI (better-sqlite3 WAL · secure_delete=ON)</text>

                  <line x1="860" y1="338" x2="860" y2="484" stroke={MONO.ink2} strokeWidth="1.6" markerStart="url(#docArrMono)" markerEnd="url(#docArrMono)" />
                  <text x="720" y="456" fontSize="9.5" fontWeight="700" fill={MONO.ink2}>Local SSE + Reply API</text>

                  <rect x="20" y="382" width="670" height="82" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="402" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>TIER 4 · ACID PERSISTENCE &amp; ENCRYPTED OFF-HOST BACKUP</text>

                  <rect x="36" y="412" width="215" height="40" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="143" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>SQLite 3 WAL Primary</text>
                  <text x="143" y="443" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Users · Courses · Sessions · Audits</text>

                  <line x1="251" y1="432" x2="297" y2="432" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />
                  <text x="274" y="424" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={MONO.ink2}>AES-256</text>

                  <rect x="300" y="412" width="180" height="40" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="390" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Encrypted NAS Vault</text>
                  <text x="390" y="443" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Off-NAS Key · D+6 Prune</text>

                  <rect x="494" y="412" width="182" height="40" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="585" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Deletion Journal</text>
                  <text x="585" y="443" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>SHA-256 UUID Replay Log</text>

                  <line x1="143" y1="486" x2="143" y2="454" stroke={MONO.accent} strokeWidth="1.6" markerEnd="url(#docArrAccent)" />
                  <text x="154" y="476" fontSize="9.5" fontWeight="700" fill={MONO.accent}>Verified SQLite Content Ingest (via Tailscale SSH)</text>

                  <rect x="20" y="488" width="940" height="114" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="508" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>TIER 5 &amp; 6 · ISOLATED OFFLINE COMPUTE &amp; SUPPORT SIDECARS (Zero Public Exposure)</text>

                  <rect x="36" y="520" width="210" height="68" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="141" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>GPU Transcription Node</text>
                  <text x="141" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Dual-GPU (56 GB VRAM)</text>
                  <text x="141" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>2-Pass Whisper · 20s Chunks</text>

                  <line x1="246" y1="554" x2="282" y2="554" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />

                  <rect x="285" y="520" width="235" height="68" fill={MONO.bg} stroke={MONO.accent} strokeWidth="1.2" />
                  <text x="402" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.accent}>Local Qwen 4 35B-A3B Node</text>
                  <text x="402" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>llama-server :9095 · -np 2 (~95 tok/s)</text>
                  <text x="402" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Editorial + Skeptic QA + Quiz Gen</text>

                  <line x1="520" y1="554" x2="556" y2="554" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />

                  <rect x="559" y="520" width="180" height="68" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="649" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Deterministic Gates</text>
                  <text x="649" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>ground_audit.py · SHA-256</text>
                  <text x="649" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>PRIVATE_TABLES Authorizer</text>

                  <rect x="756" y="520" width="188" height="68" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="850" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>2-Lane LINE Sidecars</text>
                  <text x="850" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>L1 Triage + L2 Engineer</text>
                  <text x="850" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Full-Suite Deploy Gate</text>
                </svg>
                <p className="docs-diagram-caption">
                  Figure 2.1 — Six-tier Termtrail system architecture with trust boundaries and loopback origin isolation.
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 03 — NETWORK TOPOLOGY AND ZERO-TRUST ACCESS                      */}
          {/* =================================================================== */}
          {show("network") && (
            <section id="network" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">03</span>
                <h2>{isTh ? "โครงข่ายและการเข้าถึงแบบ Zero-Trust" : "Network Topology and Zero-Trust Access"}</h2>
              </div>

              <p>
                {isTh
                  ? "เครือข่ายต้นทางไม่เปิดพอร์ตขาเข้าใดๆ บนเราเตอร์ เซิร์ฟเวอร์ Express จะหยุดเริ่มทำงานในโหมด Production ทันทีหากไม่ได้ผูกกับ Loopback การเชื่อมต่อ SSH และงานนำเข้าข้อมูลภายในทั้งหมดใช้เครือข่าย Tailscale WireGuard แบบเข้ารหัสต้นทางถึงปลายทาง"
                  : "The edge router opens zero inbound ports to the public internet. In production, the Express server aborts startup if HOST is not a loopback address (127.0.0.1 or ::1). Admin SSH and content ingest use an end-to-end encrypted Tailscale WireGuard mesh."}
              </p>

              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 340" role="img" aria-label="Termtrail Zero-Trust Network Topology">
                  <defs>
                    <marker id="netArrAccent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={MONO.accent} />
                    </marker>
                    <marker id="netArrMono" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={MONO.ink2} />
                    </marker>
                  </defs>

                  <rect x="14" y="18" width="185" height="296" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="106" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.ink2}>PUBLIC INTERNET</text>
                  {[
                    [62, "Student Devices", "HTTPS 443 · TLS 1.3"],
                    [142, "Google / Apple IdP", "OAuth 2.0 · JWKS"],
                    [222, "LINE / Push Relays", "Webhook · VAPID Ping"],
                  ].map(([y, title, sub]) => (
                    <g key={String(title)}>
                      <rect x="28" y={Number(y)} width="157" height="58" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                      <text x="106" y={Number(y) + 22} textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x="106" y={Number(y) + 39} textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub}</text>
                    </g>
                  ))}

                  <rect x="234" y="18" width="175" height="296" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="321" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.ink2}>EDGE PERIMETER</text>
                  <rect x="248" y="86" width="147" height="156" fill={MONO.bg} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="321" y="114" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={MONO.ink}>Cloudflare Edge</text>
                  <text x="321" y="136" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>termtrail.com DNS</text>
                  <text x="321" y="154" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>TLS 1.3 Termination</text>
                  <text x="321" y="172" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>DDoS + WAF Rules</text>
                  <text x="321" y="190" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>Immutable Asset CDN</text>
                  <text x="321" y="210" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={MONO.accent}>Origin IP Hidden</text>

                  <line x1="199" y1="164" x2="245" y2="164" stroke={MONO.accent} strokeWidth="1.8" markerStart="url(#netArrAccent)" markerEnd="url(#netArrAccent)" />
                  <text x="222" y="154" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={MONO.accent}>443</text>

                  <rect x="424" y="18" width="38" height="296" fill={MONO.surface2} stroke={MONO.ink} strokeWidth="1.4" />
                  <text x="443" y="166" textAnchor="middle" fontSize="9.5" fontWeight="800" fill={MONO.ink} transform="rotate(-90 443 166)">FIREWALL · 0 INBOUND PORTS OPEN</text>

                  <line x1="498" y1="120" x2="398" y2="120" stroke={MONO.accent} strokeWidth="2.2" markerEnd="url(#netArrAccent)" />
                  <text x="448" y="106" textAnchor="middle" fontSize="8.5" fontWeight="800" fill={MONO.accent}>Outbound QUIC</text>

                  <rect x="480" y="18" width="222" height="296" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1.5" />
                  <text x="591" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.accent}>PRODUCTION ORIGIN HOST</text>

                  <rect x="498" y="88" width="186" height="58" fill={MONO.bg} stroke={MONO.accentBorder} strokeWidth="1.2" />
                  <text x="591" y="110" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>cloudflared Daemon</text>
                  <text x="591" y="128" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Outbound Tunnel Connector</text>

                  <line x1="591" y1="146" x2="591" y2="180" stroke={MONO.accent} strokeWidth="1.8" markerStart="url(#netArrAccent)" markerEnd="url(#netArrAccent)" />
                  <text x="640" y="167" fontSize="9" fontWeight="700" fill={MONO.accent}>127.0.0.1:3300</text>

                  <rect x="498" y="182" width="186" height="112" fill={MONO.bg} stroke={MONO.accent} strokeWidth="1.2" />
                  <text x="591" y="205" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={MONO.ink}>Node.js 24 + SQLite</text>
                  <text x="591" y="224" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>Loopback-Only Bind Guard</text>
                  <text x="591" y="242" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>trust proxy = 1 · HSTS 1yr</text>
                  <text x="591" y="260" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>Localhost SSE Support Bus</text>
                  <text x="591" y="278" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>chmod 600 Secrets Vault</text>

                  <rect x="742" y="18" width="224" height="296" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="854" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.ink2}>WIREGUARD MESH &amp; LAN</text>

                  {[
                    [64, "Local AI Control Node", "Qwen 4 35B :9095 (127.0.0.1)", "SSH Deploy & Ingest Only"],
                    [148, "GPU Worker Node", "Dual-GPU Whisper · SMB/SSH", "Zero Student PII Access"],
                    [232, "Backup NAS Vault (LAN)", "AES-256 DMG · No Key on NAS", "D+6 Prune + Deletion Journal"],
                  ].map(([y, title, sub1, sub2]) => (
                    <g key={String(title)}>
                      <rect x="758" y={Number(y)} width="192" height="66" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                      <text x="854" y={Number(y) + 22} textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x="854" y={Number(y) + 38} textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{sub1}</text>
                      <text x="854" y={Number(y) + 52} textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub2}</text>
                    </g>
                  ))}

                  <line x1="702" y1="98" x2="755" y2="98" stroke={MONO.ink2} strokeWidth="1.6" markerStart="url(#netArrMono)" markerEnd="url(#netArrMono)" />
                  <text x="728" y="88" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={MONO.ink2}>WG SSH</text>

                  <line x1="702" y1="264" x2="755" y2="264" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#netArrMono)" />
                  <text x="728" y="254" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={MONO.ink2}>LAN SMB</text>
                </svg>
                <p className="docs-diagram-caption">
                  Figure 3.1 — Zero-trust network topology with zero open inbound router ports and WireGuard mesh isolation.
                </p>
              </div>

              <h3>3.1 Ports, Protocols, and Access Controls</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Network Path</th>
                      <th>Protocol and Port</th>
                      <th>Exposure</th>
                      <th>Authentication and Encryption</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Client to Cloudflare Edge</td>
                      <td>HTTPS / HTTP/3 (<code>443/tcp,udp</code>)</td>
                      <td>Public Anycast</td>
                      <td>TLS 1.3, 1-year HSTS, Cloudflare WAF, and DDoS filters.</td>
                    </tr>
                    <tr>
                      <td>Origin to Cloudflare Edge</td>
                      <td>Outbound QUIC / TLS (<code>7844/udp,tcp</code>)</td>
                      <td>Outbound only</td>
                      <td><code>cloudflared</code> tunnel credentials and mTLS. Zero open inbound ports.</td>
                    </tr>
                    <tr>
                      <td><code>cloudflared</code> to Express Origin</td>
                      <td>HTTP on <code>127.0.0.1:3300</code></td>
                      <td>Host loopback only</td>
                      <td>OS loopback isolation. Startup aborts if <code>HOST</code> is not loopback in production.</td>
                    </tr>
                    <tr>
                      <td>Origin to LINE Support Sidecars</td>
                      <td>SSE on <code>127.0.0.1:3300</code></td>
                      <td>Host loopback only</td>
                      <td>Bearer token verified with SHA-256 and <code>crypto.timingSafeEqual()</code>.</td>
                    </tr>
                    <tr>
                      <td>AI Control Node to Origin</td>
                      <td>SSH over WireGuard (<code>41641/udp</code>)</td>
                      <td>Private Tailnet ACL</td>
                      <td>Ed25519 SSH keys and end-to-end WireGuard encryption.</td>
                    </tr>
                    <tr>
                      <td>Local Qwen 4 35B Server</td>
                      <td>HTTP on <code>127.0.0.1:9095</code></td>
                      <td>AI node loopback</td>
                      <td>Loopback only. Local Python workers call this port directly.</td>
                    </tr>
                    <tr>
                      <td>Origin to Backup NAS</td>
                      <td>Private LAN SMB / SSH</td>
                      <td>Isolated local VLAN</td>
                      <td>Client-side AES-256 encrypted DMG. The NAS never stores the passphrase.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 04 — COMPUTE NODES, SERVICES, AND FAULT ISOLATION                */}
          {/* =================================================================== */}
          {show("compute") && (
            <section id="compute" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">04</span>
                <h2>{isTh ? "โหนดประมวลผล เซอร์วิส และการแยกความเสียหาย" : "Compute Nodes, Services, and Fault Isolation"}</h2>
              </div>

              <p>
                {isTh
                  ? "ระบบแยกหน้าที่ออกเป็น 4 โหนดทางกายภาพ เพื่อไม่ให้งานถอดเสียงวิดีโอ การรันโมเดล LLM หรือการเข้ารหัสไฟล์สำรอง กระทบความเร็วตอบสนองของแอปหลัก"
                  : "Termtrail separates workloads across four physical nodes. Batch GPU transcription, local 35B LLM inference, and backup encryption cannot reduce student API performance."}
              </p>

              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Node Role</th>
                      <th>Hardware Profile</th>
                      <th>Managed Services</th>
                      <th>Data Access Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Production Origin Node</strong></td>
                      <td>Dedicated Apple Silicon desktop server with UPS and NVMe SSD.</td>
                      <td>
                        <code>launchd</code>: Node.js 24 origin (<code>:3300</code>), <code>cloudflared</code>,
                        <code>watchdog.sh</code> (60s check), nightly <code>nas-backup.sh</code>, 5-min <code>nas-journal.sh</code>.
                      </td>
                      <td>Live SQLite WAL database, <code>chmod 600</code> secrets file, static client assets.</td>
                    </tr>
                    <tr>
                      <td><strong>Local AI Control Node</strong></td>
                      <td>Apple Silicon workstation with 128 GB unified memory and Metal GPU.</td>
                      <td>
                        <code>llama-server</code> (<code>127.0.0.1:9095</code>, <code>Qwen 4 35B-A3B Q8_0</code>, <code>-np 2</code>),
                        summary and quiz workers, 2-lane LINE sidecars.
                      </td>
                      <td>Public lecture corpus and support events. No direct origin database writes without release gates.</td>
                    </tr>
                    <tr>
                      <td><strong>GPU Transcription Node</strong></td>
                      <td>Dual-GPU compute host (<code>56 GB</code> total VRAM: 32 GB + 24 GB; <code>96 GB</code> DDR5 RAM).</td>
                      <td>
                        <code>gpu_arbiter</code> VRAM scheduler, Dual-Pass Whisper Thai ASR workers (<code>.worker-claim</code> locks), FFmpeg splitter.
                      </td>
                      <td>Public lecture audio and video only. <strong>Zero student PII.</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Encrypted Backup Vault</strong></td>
                      <td>Dedicated RAID storage appliance on an isolated private LAN.</td>
                      <td>SMB/NFS share for AES-256 encrypted DMGs and the hashed Deletion Journal.</td>
                      <td>Ciphertext only. The NAS never holds decryption keys.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>4.1 Failure Isolation Behavior</h3>
              <ul>
                <li><strong>GPU Transcription Node offline:</strong> Student API, login, summaries, and quizzes keep running normally. Audio jobs wait safely in queue until a worker claims them.</li>
                <li><strong>Local AI Control Node offline:</strong> Student API and published content keep running normally. The origin node continues to receive and store LINE webhooks.</li>
                <li><strong>Backup NAS offline:</strong> The watchdog alerts operators. The origin node stores Deletion Journal entries locally and syncs them when the NAS returns.</li>
                <li><strong>Cloudflare PoP outage:</strong> <code>cloudflared</code> maintains redundant QUIC tunnels and switches to healthy regional edge nodes automatically.</li>
              </ul>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 05 — IDENTITY, AUTHENTICATION, AND SESSION LIFECYCLE             */}
          {/* =================================================================== */}
          {show("identity") && (
            <section id="identity" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">05</span>
                <h2>{isTh ? "การยืนยันตัวตนและวงจรเซสชัน" : "Identity, Authentication, and Session Lifecycle"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail ไม่มีระบบรหัสผ่าน ระบบใช้ Google OAuth 2.0 และ Sign in with Apple เท่านั้น และจัดเก็บเพียงรหัสผู้ใช้ อีเมลที่ยืนยันแล้ว และรหัสอ้างอิงจากผู้ให้บริการ โดยไม่เก็บรหัสผ่าน รูปโปรไฟล์ หรือชื่อจริง"
                  : "Termtrail does not store passwords. The server uses Google OAuth 2.0 and Sign in with Apple for user authentication. The database stores only an internal account UUID, a verified email address, and the provider subject ID. It does not store passwords or profile images."}
              </p>

              <h3>5.1 Cryptographic Controls and Session Rules</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Component</th>
                      <th>Source Module</th>
                      <th>Specification</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Session Store</td>
                      <td><code>server/src/sessionStore.ts</code></td>
                      <td><code>SqliteSessionStore</code> stores sessions in WAL SQLite. Cookies set <code>HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000</code> (30 days) and use a 256-bit <code>SESSION_SECRET</code> HMAC.</td>
                    </tr>
                    <tr>
                      <td>Stateless OAuth <code>state</code></td>
                      <td><code>server/src/appleSignIn.ts</code></td>
                      <td>Signs <code>{`{ kind, challenge, iat, exp }`}</code> with HMAC-SHA256 for 10 minutes. Stops CSRF and login fixation during cross-site Apple <code>POST form_post</code> callbacks.</td>
                    </tr>
                    <tr>
                      <td>Apple ID Token</td>
                      <td><code>server/src/appleId.ts</code></td>
                      <td>Verifies RS256 JWT signatures against cached Apple JWKS (<code>https://appleid.apple.com/auth/keys</code>). Checks exact <code>iss</code>, <code>aud</code>, and <code>exp</code> claims.</td>
                    </tr>
                    <tr>
                      <td>Native App Redeem</td>
                      <td><code>server/src/appSignIn.ts</code></td>
                      <td>Capacitor apps open a system browser session. The server returns a single-use 60-second code bound to a client challenge. The app exchanges this code at <code>POST /api/auth/app/redeem</code>.</td>
                    </tr>
                    <tr>
                      <td>Constant-Time Compare</td>
                      <td><code>server/src/auth.ts</code>, <code>line.ts</code></td>
                      <td>Hashes both inputs with SHA-256 and compares digests with <code>crypto.timingSafeEqual()</code>.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>5.2 Challenge-Bound Session Redemption Exchange</h3>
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
                  label="HTTP/1.1 200 OK — Session Cookie Issued"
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
          {/* CH 06 — PII PROTECTION, CLASSIFICATION, AND RETENTION               */}
          {/* =================================================================== */}
          {show("data-governance") && (
            <section id="data-governance" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">06</span>
                <h2>{isTh ? "การคุ้มครอง PII การจำแนกข้อมูล และระยะเวลาจัดเก็บ" : "PII Protection, Classification, and Retention"}</h2>
              </div>

              <p>
                {isTh
                  ? "บทนี้กำหนดการจำแนกข้อมูลส่วนบุคคล (PII) ระยะเวลาจัดเก็บ ขอบเขตการส่งต่อข้อมูลให้ผู้ให้บริการภายนอก และกลไกการลบข้อมูลตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) ซึ่งถูกตรวจสอบด้วยชุดทดสอบอัตโนมัติก่อนปล่อยรุ่นทุกครั้ง"
                  : "This chapter defines data tiers, PII fields, non-collection rules, external provider limits, and retention periods under Thailand PDPA B.E. 2562. Automated tests in server/test/ verify these rules before each deployment."}
              </p>

              <div className="docs-callout">
                <strong>Non-Collection Rules (Verified by Static Build Tests)</strong>
                <p>
                  Termtrail does not collect, store, or log passwords, Thai National IDs, student ID numbers, legal names,
                  profile images, phone numbers, home addresses, GPS history, or ad IDs. Static tests scan every file in
                  <code> client/src/</code> and fail the build if restricted profile-image or display-name identifiers appear.
                </p>
              </div>

              <h3>6.1 Data Classification and PII Inventory</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Tier</th>
                      <th>Data Class and Tables</th>
                      <th>Stored Fields</th>
                      <th>Access and Protection</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Tier 3 · Direct PII</strong></td>
                      <td>Account Identity (<code>users</code>, <code>user_identities</code>)</td>
                      <td>Internal UUID, verified email (or Apple Private Relay), provider <code>sub</code>, consent timestamps.</td>
                      <td>Loopback SQLite WAL, <code>ON DELETE CASCADE</code>, <code>PRAGMA secure_delete = ON</code>, AES-256 backups.</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 2 · Study State</strong></td>
                      <td>Student Records (<code>enrollments</code>, <code>passed_courses</code>, <code>study_plan_*</code>, <code>lecture_annotations</code>, <code>quiz_attempts</code>)</td>
                      <td>Selected major, entry year, course codes, private notes, sketch pages, quiz history.</td>
                      <td>Scoped to authenticated <code>user_id</code>. Supports 1-click JSON export and 1-click cascade delete with <code>forgetThisDevice()</code>.</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 2 · Auth Tokens</strong></td>
                      <td>Sessions, Push, and Calendar (<code>sessions</code>, <code>push_subscriptions</code>, <code>calendar_feeds</code>)</td>
                      <td>Signed session record, WebPush endpoint keys, revocable <code>.ics</code> capability token.</td>
                      <td><code>HttpOnly; Secure; SameSite=Lax</code>. Push relays receive zero text. Tokens delete on cascade.</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 1 · Support Data</strong></td>
                      <td>LINE Support and Diagnostics (<code>line_support_contacts</code>, <code>site_stats</code>)</td>
                      <td>LINE opaque <code>userId</code>, inbound chat text, anonymized route latency and 5xx counts.</td>
                      <td>HMAC-verified webhook ingest. Separate from student academic accounts.</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 0 · Public Catalog</strong></td>
                      <td>Curriculum and Lectures (<code>programmes</code>, <code>courses</code>, <code>lecture_summaries</code>, <code>lecture_quizzes</code>)</td>
                      <td>Public course schedules, degree rules, verified lecture summaries, practice MCQs.</td>
                      <td>Contains zero student PII. SQLite <code>PRIVATE_TABLES</code> authorizer blocks raw transcript access.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>6.2 Storage Duration and Deletion Schedule</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Data Category</th>
                      <th>Retention Duration</th>
                      <th>Deletion Mechanism</th>
                      <th>Maximum Purge Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Live Account and Study Data</td>
                      <td>Active until user deletes account.</td>
                      <td><code>POST {ACCOUNT_DELETE_ENDPOINT}</code> runs <code>ON DELETE CASCADE</code>, zero-fills freed pages (<code>secure_delete = ON</code>), and runs <code>forgetThisDevice()</code>.</td>
                      <td><code>&lt; 1 second</code> (live DB and device)</td>
                    </tr>
                    <tr>
                      <td>User Sessions</td>
                      <td><code>30 days</code> TTL.</td>
                      <td><code>SqliteSessionStore</code> deletes expired rows automatically. Logout or account deletion removes rows immediately.</td>
                      <td><code>30 days</code> (immediate on logout)</td>
                    </tr>
                    <tr>
                      <td>OAuth <code>state</code> and Redeem Codes</td>
                      <td><code>10 minutes</code> (HMAC) and <code>60 seconds</code> (redeem).</td>
                      <td>Stateless expiry or single-use atomic deletion on redemption.</td>
                      <td><code>&le; 10 minutes</code></td>
                    </tr>
                    <tr>
                      <td>Pending Push Reminders</td>
                      <td>Until delivery or <code>24 hours</code>.</td>
                      <td>Origin deletes each row after <code>POST /api/push/pending</code> returns it.</td>
                      <td><code>&le; 24 hours</code></td>
                    </tr>
                    <tr>
                      <td>Encrypted Off-Host Backups</td>
                      <td><code>6 days</code> rolling window (<code>D+6</code> prune).</td>
                      <td>Nightly <code>nas-backup.sh</code> deletes encrypted DMGs older than 6 days. This meets the 14-day PDPA ceiling with an 8-day buffer.</td>
                      <td><code>&le; 14 days</code> (target <code>6 days</code>)</td>
                    </tr>
                    <tr>
                      <td>Deletion Journal</td>
                      <td><code>14 days</code> (matches backup window).</td>
                      <td>Stores <strong>SHA-256 hashed account UUIDs only (zero PII)</strong>. Restore scripts replay this journal so deleted accounts never return.</td>
                      <td><code>14 days</code></td>
                    </tr>
                    <tr>
                      <td>SQLite Freed Pages</td>
                      <td>Zero-filled inline; periodic <code>VACUUM</code>.</td>
                      <td><code>PRAGMA secure_delete = ON</code> overwrites deleted bytes with zeroes. <code>dbMaintenance.ts</code> runs scheduled <code>VACUUM</code>.</td>
                      <td>Immediate zero-fill on <code>DELETE</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>6.3 Data Sent to External Providers</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>External Provider</th>
                      <th>Data Sent</th>
                      <th>Data Never Sent</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Cloudflare (Edge CDN/WAF)</td>
                      <td>HTTPS transport metadata and TLS-terminated HTTP requests.</td>
                      <td>SQLite database files, backup keys, internal worker traffic.</td>
                    </tr>
                    <tr>
                      <td>Google and Apple (Identity)</td>
                      <td>OAuth redirect parameters and token exchange requests.</td>
                      <td>Courses, grades, notes, quizzes, study plans.</td>
                    </tr>
                    <tr>
                      <td>APNs, FCM, and Mozilla Push</td>
                      <td>Empty VAPID P-256 wake signal (<code>0 bytes</code> of message text).</td>
                      <td>Course codes, exam rooms, notification titles or bodies.</td>
                    </tr>
                    <tr>
                      <td>LINE Platform</td>
                      <td>Support replies to students who message the LINE OA.</td>
                      <td>Termtrail user database, emails, academic history.</td>
                    </tr>
                    <tr>
                      <td>External Font, Ad, or LLM Clouds</td>
                      <td><strong>None (0 requests).</strong> The client bundles <code>@fontsource</code> fonts. Offline AI runs locally on <code>Qwen 4 35B-A3B</code>.</td>
                      <td>100% of student IP addresses, prompts, and transcripts.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 07 — SECURITY CONTROLS, THREAT MITIGATIONS, AND SECRETS          */}
          {/* =================================================================== */}
          {show("security") && (
            <section id="security" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">07</span>
                <h2>{isTh ? "มาตรการความปลอดภัย การลดภัยคุกคาม และความลับ" : "Security Controls, Threat Mitigations, and Secrets"}</h2>
              </div>

              <h3>7.1 Threat Mitigations</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Threat</th>
                      <th>Control</th>
                      <th>Code Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Origin Exposure or HTTP Downgrade</td>
                      <td>Production startup fails if <code>HOST</code> is not loopback. Origin sets <code>trust proxy = 1</code>, redirects HTTP to HTTPS, and sends <code>Strict-Transport-Security: max-age=31536000</code>.</td>
                      <td><code>server/src/transport.ts</code></td>
                    </tr>
                    <tr>
                      <td>Push Relay Eavesdropping</td>
                      <td>Origin sends an empty VAPID P-256 ping. <code>push-sw.js</code> wakes and pulls notification text directly from origin at <code>POST /api/push/pending</code>.</td>
                      <td><code>server/src/push.ts</code>, <code>push-sw.js</code></td>
                    </tr>
                    <tr>
                      <td>Residual Cache on Shared Devices</td>
                      <td>Logout, reset, and account deletion call <code>forgetThisDevice()</code>. This clears Cache Storage with a 2-second stuck-cache timeout.</td>
                      <td><code>server/test/offlineCopy.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>Raw Transcript Exposure</td>
                      <td>A SQLite authorizer blocks student and quiz queries from reading <code>PRIVATE_TABLES</code>.</td>
                      <td><code>server/test/privateTranscripts.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>Unconsented AI Processing</td>
                      <td><code>aiConsent.ts</code> requires explicit per-account opt-in before AI features run. Users can revoke consent in Settings at any time.</td>
                      <td><code>server/src/aiConsent.ts</code></td>
                    </tr>
                    <tr>
                      <td>Physical Theft of Backup Drives</td>
                      <td>Origin encrypts backups with AES-256 before writing to the NAS. The passphrase never touches the NAS.</td>
                      <td><code>deploy/nas-backup.sh</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>7.2 Secrets Storage and Custody</h3>
              <p>
                The Production Origin Node stores all secrets in a local environment file with POSIX mode <code>chmod 600</code> (owner read/write only). Secrets never enter Git, GPU worker nodes, or the Backup NAS:
              </p>
              <ul>
                <li><code>SESSION_SECRET</code> — 256-bit random key for session cookies and stateless OAuth <code>state</code> HMACs.</li>
                <li><code>GOOGLE_CLIENT_SECRET</code> and <code>APPLE_PRIVATE_KEY</code> — OAuth 2.0 and Sign in with Apple credentials.</li>
                <li><code>VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> — P-256 ECDSA keypair for empty push wake pings.</li>
                <li><code>LINE_CHANNEL_SECRET</code> and <code>LINE_CHANNEL_ACCESS_TOKEN</code> — HMAC-SHA256 webhook verification and Reply API credentials.</li>
                <li><code>BACKUP_DMG_PASSPHRASE</code> — Off-NAS AES-256 passphrase kept only on Origin and a sealed offline recovery sheet.</li>
              </ul>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 08 — DISASTER RECOVERY, BACKUPS, AND RPO/RTO RUNBOOK             */}
          {/* =================================================================== */}
          {show("disaster-recovery") && (
            <section id="disaster-recovery" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">08</span>
                <h2>{isTh ? "การกู้คืนระบบ แผนสำรองข้อมูล และ RPO/RTO" : "Disaster Recovery, Backups, and RPO/RTO Runbook"}</h2>
              </div>

              <p>
                {isTh
                  ? "แผนกู้คืนระบบถูกออกแบบเพื่อ 2 เป้าหมายพร้อมกัน: กู้คืนบริการบนเครื่องสำรองได้ภายในไม่ถึง 30 นาที และรับประกันว่าบัญชีที่นักศึกษาสั่งลบไปแล้วจะไม่กลับมาอีกเมื่อกู้คืนจากไฟล์สำรองย้อนหลัง"
                  : "The disaster recovery plan meets two goals. First, operators can restore the service on a standby node in under 30 minutes. Second, replaying the Deletion Journal prevents deleted accounts from returning when an older backup is restored."}
              </p>

              <h3>8.1 Recovery Objectives (RPO and RTO)</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Asset</th>
                      <th>Backup Method and Schedule</th>
                      <th>RPO</th>
                      <th>RTO (Cold Standby)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Primary SQLite WAL DB</td>
                      <td>Nightly <code>nas-backup.sh</code>: SQLite online backup, <code>PRAGMA quick_check</code>, AES-256 encrypted DMG to LAN NAS, D+6 prune.</td>
                      <td><code>&le; 24 hours</code></td>
                      <td><code>&lt; 30 minutes</code></td>
                    </tr>
                    <tr>
                      <td>PDPA Deletion Journal</td>
                      <td><code>nas-journal.sh</code> runs every <code>5 minutes</code>. Appends SHA-256 hashed deleted UUIDs (zero PII) to the NAS.</td>
                      <td><code>&le; 5 minutes</code></td>
                      <td>Replayed during DB restore (<code>&lt; 5 seconds</code>)</td>
                    </tr>
                    <tr>
                      <td>Application Code and Migrations</td>
                      <td>Immutable Git repository with versioned idempotent SQL migrations and <code>package-lock.json</code>.</td>
                      <td><code>0</code> (every commit)</td>
                      <td><code>&lt; 5 minutes</code> (<code>npm ci &amp;&amp; npm run build</code>)</td>
                    </tr>
                    <tr>
                      <td>Lecture and Quiz Corpus</td>
                      <td>Stored on both the Local AI Node and NAS with SHA-256 <code>approval.json</code> manifests.</td>
                      <td><code>0</code> (multi-node copy)</td>
                      <td><code>&lt; 10 minutes</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>8.2 Failure Recovery Procedures</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Failure Mode</th>
                      <th>Detection Signal</th>
                      <th>Recovery Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Faulty Release</td>
                      <td>Failed Vitest gate or non-200 response from <code>/api/health</code>.</td>
                      <td><code>deploy/update.sh</code> aborts before swap, or restores <code>dist.prev</code> automatically in under 5 seconds.</td>
                    </tr>
                    <tr>
                      <td>Process Crash or OOM</td>
                      <td><code>launchd</code> KeepAlive and 60-second <code>watchdog.sh</code> probe.</td>
                      <td><code>launchd</code> restarts Node.js immediately. SQLite WAL recovers committed writes atomically on open.</td>
                    </tr>
                    <tr>
                      <td>Total Origin Host Loss</td>
                      <td>Cloudflare tunnel disconnect alert and external health monitor.</td>
                      <td>Prepare standby Apple Silicon node, restore secrets vault, run Section 8.3 procedure, and bind <code>cloudflared</code>.</td>
                    </tr>
                    <tr>
                      <td>Credential Compromise</td>
                      <td>Anomalous logs or suspected secret exposure.</td>
                      <td>Replace keys in <code>chmod 600</code> vault and restart origin. Rotating <code>SESSION_SECRET</code> signs out all active sessions.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>8.3 Cold-Restore Procedure (Zero Account Resurrection)</h3>
              <p>Run these steps in order on the standby host before routing public traffic:</p>
              <CodeBlock
                label="Cold-Restore Runbook — Decrypt, Verify Integrity, and Replay Deletion Journal"
                code={`# 1. Mount and decrypt the latest AES-256 DMG with the off-NAS passphrase
hdiutil attach /Volumes/backup-vault/termtrail-YYYY-MM-DD.dmg -passphrase-file /secure/backup.key
cp /Volumes/TermtrailBackup/studyos.db ~/termtrail/data/studyos.db

# 2. Verify B-tree and foreign-key integrity before starting the app
sqlite3 ~/termtrail/data/studyos.db "PRAGMA integrity_check; PRAGMA foreign_key_check;"

# 3. Replay the Deletion Journal so zero deleted accounts return
node server/dist/cli/replayDeletionJournal.js \\
  --db ~/termtrail/data/studyos.db \\
  --journal /Volumes/backup-vault/deletion-journal.enc

# 4. Zero-fill freed pages, start loopback origin, and check /api/health
sqlite3 ~/termtrail/data/studyos.db "PRAGMA secure_delete = ON; VACUUM;"
launchctl kickstart -k gui/$(id -u)/com.termtrail.app
curl -fsS http://127.0.0.1:3300/api/health`}
              />
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 09 — HTTP API SPECIFICATION (WIRE CONTRACTS)                     */}
          {/* =================================================================== */}
          {show("api") && (
            <section id="api" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">09</span>
                <h2>{isTh ? "ข้อกำหนด HTTP API (Wire Contracts)" : "HTTP API Specification (Wire Contracts)"}</h2>
              </div>

              <p>
                {isTh
                  ? "ตัวอย่าง Request และ Response ระดับ HTTP/1.1 ของ Endpoint หลักในระบบ ทุกเส้นทางใช้ JSON UTF-8 ยกเว้นฟีดปฏิทินที่ใช้ text/calendar (RFC 5545)"
                  : "This chapter shows HTTP/1.1 request and response wire formats for core Termtrail endpoints. Authenticated routes require the signed HttpOnly session cookie. Calendar feeds use a capability token, and LINE webhooks use HMAC-SHA256."}
              </p>

              <h3>9.1 Liveness Probe — <code>GET /api/health</code></h3>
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
  "version": "2.2569.x",
  "db": "wal",
  "uptimeSec": 184920
}`}
                />
              </div>

              <h3>9.2 Session State — <code>GET /api/auth/me</code></h3>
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
                  label="Response · Minimal Account State (No Profile Image)"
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

              <h3>9.3 Zero-Payload Push Pull — <code>POST /api/push/pending</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label="/api/push/pending (Called by push-sw.js after empty VAPID wake)"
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
                  label="Response · Direct Origin Delivery (0 Bytes via APNs/FCM)"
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

              <h3>9.4 Tokenized iCalendar Feed — <code>GET /api/calendar-feed</code></h3>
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

              <h3>9.5 Grounded Lecture Summary — <code>GET /api/lectures/summaries/:code/:no</code></h3>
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

              <h3>9.6 Adaptive Quiz Start — <code>POST /api/lecture-quizzes/start</code></h3>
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
                  label="Response · Key-Stripped Quiz Payload"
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

              <h3>9.7 LINE OA Webhook — <code>POST /api/line/webhook</code></h3>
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
                  label="Response · Immediate 200 OK and Local SSE Push"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{ "ok": true }

// Origin checks X-Line-Signature with crypto.timingSafeEqual,
// writes the row to line_support_contacts, and pushes an SSE
// event to the local Lane 1 Triage daemon (< 50 ms).`}
                />
              </div>

              <h3>9.8 Irreversible Account Deletion — <code>POST {ACCOUNT_DELETE_ENDPOINT}</code></h3>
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
                  label="Response · Cascade Delete, Journal Write, and Cache Wipe"
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Set-Cookie: connect.sid=; Max-Age=0; Path=/; HttpOnly; Secure

{
  "deleted": true,
  "journalRecorded": true,
  "backupPurgeSlaDays": 14
}

// Client calls forgetThisDevice() to clear Cache Storage
// and offline copies (verified by server/test/offlineCopy.test.ts).`}
                />
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 10 — OFFLINE COMPUTE PIPELINES AND QUALITY GATES                 */}
          {/* =================================================================== */}
          {show("pipelines") && (
            <section id="pipelines" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">10</span>
                <h2>{isTh ? "ท่อประมวลผลออฟไลน์และด่านตรวจคุณภาพ" : "Offline Compute Pipelines and Quality Gates"}</h2>
              </div>

              <p>
                {isTh
                  ? "ท่อถอดเสียง สรุปคำบรรยาย และสร้างข้อสอบทำงานบนฮาร์ดแวร์ภายใน 100% ด้วย Dual-Pass Whisper และ Local Qwen 4 35B-A3B ข้อมูลทุกชุดต้องผ่านด่านตรวจสอบความตรงกับต้นฉบับและลายเซ็น SHA-256 ก่อนนำเข้าฐานข้อมูล Production"
                  : "All speech transcription, lecture summarization, and quiz generation run on local hardware. Every output must pass lexical grounding checks, key-blind Skeptic QA, and SHA-256 approval hash checks before SQLite ingest."}
              </p>

              <h3>10.1 Local <code>Qwen 4 35B-A3B</code> Server Configuration</h3>
              <CodeBlock
                label="Local Inference Server (127.0.0.1:9095 — Apple Silicon 128 GB Unified Memory)"
                code={`llama-server \\
  --model Qwen4-35B-A3B-Q8_0.gguf \\
  --host 127.0.0.1 --port 9095 \\
  --parallel 2 --ctx-size 131072 \\
  --flash-attn on --cache-type-k q8_0 --cache-type-v q8_0

# Verified benchmark (POL2109 s01, 45 transcript chunks):
# - Throughput: 86–103 tokens/sec across 2 slots (-np 2)
# - Supported reasoning_effort values: off | low | high | xhigh
# - Grounding coverage (ground_audit.py): 0.946 avg (0 lines < 0.80), 37/37 exact timestamps
# - Post-generation checks: stray-English detector and single-timestamp regex`}
              />

              <h3>10.2 Pipeline Stages and Blocking Gates</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Stage</th>
                      <th>Worker or Script</th>
                      <th>Transform</th>
                      <th>Blocking Verification Gate</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>1. Speech-to-Text</td>
                      <td>GPU Dual-Pass Whisper Worker</td>
                      <td>Lecture audio to 20s timestamped Thai chunks.</td>
                      <td>Atomic <code>.worker-claim</code> lock prevents duplicate jobs. Pass 2 fixes low-confidence segments.</td>
                    </tr>
                    <tr>
                      <td>2. Grounded Summary</td>
                      <td><code>qwen4_editorial.py</code>, <code>create_approved_summary.py</code></td>
                      <td>Transcript chunks to structured Thai study guide.</td>
                      <td><code>ground_audit.py</code> requires grounding coverage &ge; 0.80, exact timestamps, and zero stray English tokens.</td>
                    </tr>
                    <tr>
                      <td>3. Skeptic QA</td>
                      <td>Independent Reviewer and <code>approval.json</code></td>
                      <td>Draft summary to SHA-256 signed approval.</td>
                      <td>Ingest rejects any file whose SHA-256 digest does not match <code>approval.json</code>.</td>
                    </tr>
                    <tr>
                      <td>4. Quiz Generation</td>
                      <td><code>lecture-quiz-bank.py --local-qwen</code>, <code>lecture-quiz-review.mjs</code></td>
                      <td>Approved transcript to 25–30 MCQ bank.</td>
                      <td>Key-blind reviewer solves every item without seeing the answer key. Script removes duplicates and verifies source quotes.</td>
                    </tr>
                    <tr>
                      <td>5. Support Sidecars</td>
                      <td>Lane 1 Triage (SSE) and Lane 2 Engineer</td>
                      <td>LINE webhook to tested hotfix deploy.</td>
                      <td>Lane 1 answers in &lt; 60s. Lane 2 runs <code>npm run build</code> and the full Vitest suite before cutover.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 11 — HARDENING PLAN AND FUTURE-STATE ARCHITECTURE                */}
          {/* =================================================================== */}
          {show("hardening") && (
            <section id="hardening" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">11</span>
                <h2>{isTh ? "แผนยกระดับความมั่นคงและสถาปัตยกรรมอนาคต" : "Hardening Plan and Future-State Architecture"}</h2>
              </div>

              <p>
                {isTh
                  ? "บทนี้ระบุข้อจำกัดของสถาปัตยกรรมปัจจุบันอย่างตรงไปตรงมา พร้อมลำดับแผนยกระดับ (P0–P2) และเงื่อนไขเชิงปริมาณที่กำหนดว่าเมื่อใดควรลงทุนเพิ่ม เพื่อไม่ให้เพิ่มความซับซ้อนก่อนเวลาอันควร"
                  : "This chapter lists known limits in the current single-node design. Table 11.1 prioritizes six hardening upgrades (P0–P2) and defines the trigger for each change. This prevents premature complexity while keeping a clear path to enterprise scale."}
              </p>

              <div className="docs-callout">
                <strong>Engineering Principle: Add Complexity Only When Risk or Scale Requires It</strong>
                <p>
                  Termtrail starts as a hardened single-origin monolith to keep deploys fast and failure modes simple.
                  The top post-launch upgrades are off-site encrypted backup replication, automated restore drills, and
                  zero-logout secret rotation.
                </p>
              </div>

              <h3>11.1 Prioritized Hardening Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Priority and Upgrade</th>
                      <th>Current Limit</th>
                      <th>Target Design</th>
                      <th>Trigger</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>P0 · Off-Site Encrypted WAL Stream</strong></td>
                      <td>Origin and Backup NAS sit in the same physical site (<code>RPO &le; 24h</code>).</td>
                      <td>Stream client-encrypted WAL frames (Litestream + <code>age</code>/AES-256) to a separate Thailand object store with D+6 pruning. Cuts RPO to <code>&lt; 60 seconds</code>.</td>
                      <td>Immediate post-launch priority.</td>
                    </tr>
                    <tr>
                      <td><strong>P0 · Automated Weekly Restore Drills</strong></td>
                      <td>Operators run the cold-restore procedure manually.</td>
                      <td>Run a weekly sandbox job that decrypts the latest backup, checks <code>PRAGMA integrity_check</code>, replays the Deletion Journal, and verifies <code>0</code> canary resurrections.</td>
                      <td>Immediate post-launch priority.</td>
                    </tr>
                    <tr>
                      <td><strong>P1 · Warm Standby and Dual-ISP Uplink</strong></td>
                      <td>One origin host and one fiber uplink require cold restore (<code>RTO &lt; 30m</code>).</td>
                      <td>Add a standby Apple Silicon node, dual fiber + 5G/LTE uplink, and secondary <code>cloudflared</code> tunnel. Cuts failover RTO to <code>&lt; 2 minutes</code> (<code>99.95%</code> target).</td>
                      <td>Sustained exam-week concurrency or institutional SLA.</td>
                    </tr>
                    <tr>
                      <td><strong>P1 · Dual-Key Rotation and Hardware Custody</strong></td>
                      <td>Rotating <code>SESSION_SECRET</code> logs out all active users at once.</td>
                      <td>Verify cookies with <code>CURRENT</code> and <code>PREVIOUS</code> keys for zero-logout 90-day rotation. Store backup passphrases in macOS Secure Enclave / Keychain.</td>
                      <td>First 90-day security rotation cycle.</td>
                    </tr>
                    <tr>
                      <td><strong>P2 · Strict Nonce CSP and Origin Rate Limits</strong></td>
                      <td>Abuse filtering relies mainly on Cloudflare WAF.</td>
                      <td>Add strict <code>Content-Security-Policy</code> headers, per-route origin rate limiters on <code>/api/auth/*</code> and <code>/api/line/webhook</code>, and hash-chained admin audit logs.</td>
                      <td>Before institutional security audit.</td>
                    </tr>
                    <tr>
                      <td><strong>P2 · Official Registrar Feed and Drift Check</strong></td>
                      <td>Schedule accuracy depends on public university pages and student LINE reports.</td>
                      <td>Connect a read-only signed feed from University Registrar systems. Run a nightly diff job to detect room or exam changes early.</td>
                      <td>Formal university IT partnership.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>11.2 Scale Ceiling and Read-Replica Migration Path</h3>
              <p>
                {isTh
                  ? "SQLite WAL บน Apple Silicon NVMe รองรับทราฟฟิกอ่านจำนวนมากได้อย่างมีเสถียรภาพ หาก Write Lock Contention p95 เกิน 10 ms ในช่วงลงทะเบียนเรียน ระบบสามารถขยายออกได้โดยไม่เปลี่ยนสัญญา API ด้วย 2 ขั้นตอน: แยก Read Replica สำหรับข้อมูลหลักสูตร/สรุปคำบรรยาย และย้ายเฉพาะตาราง User Write State ไปยัง Managed PostgreSQL ในประเทศไทย"
                  : "Because ~95% of traffic is read-only, one NVMe-backed SQLite WAL origin scales well. If write-lock wait time exceeds 10 ms at p95 during peak enrollment, the modular service layer supports a two-step migration without API changes. Step 1 moves read-only catalog and summary traffic to replicated SQLite read nodes. Step 2 moves mutable user tables to Thailand-region PostgreSQL."}
              </p>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 12 — SEQUENCE FLOWS (RUNTIME AND ASYNCHRONOUS)                   */}
          {/* =================================================================== */}
          {show("flows") && (
            <section id="flows" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">12</span>
                <h2>{isTh ? "แผนภาพลำดับการทำงาน (Runtime และ Async)" : "Sequence Flows (Runtime and Asynchronous)"}</h2>
              </div>

              <p>
                {isTh
                  ? "แผนภาพด้านล่างแยกการทำงานฝั่งผู้ใช้แบบทันที (Interactive) ออกจากกระบวนการเบื้องหลังและแผนกู้คืนระบบ เพื่อให้ง่ายต่อการตรวจสอบ Latency และขอบเขตความล้มเหลว"
                  : "Figures 12.1 and 12.2 separate interactive user flows from asynchronous compute and recovery flows. Reviewers can audit latency and failure boundaries independently."}
              </p>

              <h3>12.1 Interactive Runtime Flows (Auth, Zero-Payload Push, and LINE Hotfix)</h3>
              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 330" role="img" aria-label="Interactive Runtime Sequence Flows">
                  <defs>
                    <marker id="flArrAccent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={MONO.accent} />
                    </marker>
                    <marker id="flArrMono" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={MONO.ink2} />
                    </marker>
                  </defs>

                  {[
                    {
                      y: 12,
                      highlight: true,
                      title: "FLOW A · PASSWORDLESS WEB & CAPACITOR SIGN-IN (GOOGLE OAUTH / SIGN IN WITH APPLE)",
                      steps: [
                        ["1. Client App", "Generate challenge", "Open Auth Session"],
                        ["2. Google / Apple", "Authenticate user", "Return code/id_token"],
                        ["3. Origin Callback", "Verify HMAC state", "& Apple JWKS RS256"],
                        ["4. One-Time Code", "Bind 60s redeem code", "to client challenge"],
                        ["5. POST /redeem", "Issue HttpOnly Secure", "SameSite=Lax cookie"],
                      ],
                    },
                    {
                      y: 118,
                      highlight: false,
                      title: "FLOW B · ZERO-PAYLOAD VAPID PUSH NOTIFICATION (ZERO THIRD-PARTY MESSAGE VISIBILITY)",
                      steps: [
                        ["1. Origin Scheduler", "Class/exam trigger", "Queue reminder in DB"],
                        ["2. VAPID P-256 Ping", "Send EMPTY payload", "to APNs / FCM relay"],
                        ["3. Service Worker", "push-sw.js wakes", "on student device"],
                        ["4. POST /pending", "Fetch text directly", "from termtrail.com"],
                        ["5. Local OS Toast", "Display reminder;", "Relay saw 0 bytes PII"],
                      ],
                    },
                    {
                      y: 224,
                      highlight: false,
                      title: "FLOW C · LINE OA STUDENT BUG REPORT → VERIFIED LIVE CUTOVER (< 15 MIN TARGET)",
                      steps: [
                        ["1. Student in LINE", "Reports room/bug", "via LINE OA chat"],
                        ["2. HMAC Webhook", "Verify signature", "Emit localhost SSE"],
                        ["3. Lane 1 Triage", "Reply < 60s via free", "Reply Token + ticket"],
                        ["4. Lane 2 Engineer", "Patch SQL/UI + run", "Full Vitest suite"],
                        ["5. Atomic Cutover", "dist.next swap live", "& confirm to student"],
                      ],
                    },
                  ].map((flow) => (
                    <g key={flow.title}>
                      <rect
                        x="14"
                        y={flow.y}
                        width="952"
                        height="92"
                        fill={flow.highlight ? MONO.accentSoft : MONO.surface}
                        stroke={flow.highlight ? MONO.accentBorder : MONO.border}
                        strokeWidth="1.1"
                      />
                      <text x="26" y={flow.y + 19} fontSize="10" fontWeight="800" fill={flow.highlight ? MONO.accent : MONO.ink2}>
                        {flow.title}
                      </text>
                      {flow.steps.map(([title, s1, s2], i) => {
                        const x = 26 + i * 188;
                        return (
                          <g key={title}>
                            <rect x={x} y={flow.y + 30} width="166" height="50" fill={MONO.bg} stroke={flow.highlight ? MONO.accentBorder : MONO.border} strokeWidth="1" />
                            <text x={x + 83} y={flow.y + 48} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={MONO.ink}>{title}</text>
                            <text x={x + 83} y={flow.y + 62} textAnchor="middle" fontSize="9" fill={MONO.ink2}>{s1}</text>
                            <text x={x + 83} y={flow.y + 73} textAnchor="middle" fontSize="9" fill={MONO.ink3}>{s2}</text>
                            {i < 4 && (
                              <line
                                x1={x + 166}
                                y1={flow.y + 55}
                                x2={x + 186}
                                y2={flow.y + 55}
                                stroke={flow.highlight ? MONO.accent : MONO.ink2}
                                strokeWidth="1.6"
                                markerEnd={flow.highlight ? "url(#flArrAccent)" : "url(#flArrMono)"}
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </svg>
                <p className="docs-diagram-caption">
                  Figure 12.1 — Interactive runtime flows for sign-in, zero-payload push, and LINE hotfix delivery.
                </p>
              </div>

              <h3>12.2 Asynchronous Compute and Disaster Recovery Flows</h3>
              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 226" role="img" aria-label="Asynchronous Compute and DR Sequence Flows">
                  {[
                    {
                      y: 12,
                      highlight: true,
                      title: "FLOW D · SELF-HOSTED LECTURE-TO-QUIZ FACTORY (ZERO CLOUD LLM COST)",
                      steps: [
                        ["1. GPU Whisper", "Dual-pass Thai ASR", "20s chunks + claim"],
                        ["2. Qwen 4 35B-A3B", "Local :9095 (-np 2)", "Draft summary & MCQ"],
                        ["3. ground_audit.py", "Coverage >= 0.80", "Exact timestamps"],
                        ["4. Skeptic QA", "Key-blind MCQ solve", "SHA-256 approval"],
                        ["5. Verified Ingest", "Publish to Origin DB", "PRIVATE_TABLES safe"],
                      ],
                    },
                    {
                      y: 118,
                      highlight: false,
                      title: "FLOW E · PDPA WIPEOUT, OFF-NAS ENCRYPTED BACKUP & ZERO-RESURRECTION RESTORE",
                      steps: [
                        ["1. User Deletes", "ON DELETE CASCADE", "secure_delete = ON"],
                        ["2. Deletion Journal", "Append SHA-256 UUID", "Sync to NAS (5m)"],
                        ["3. Nightly Backup", "PRAGMA quick_check", "AES-256 DMG (D+6)"],
                        ["4. Cold Restore", "Decrypt latest DMG", "using off-NAS key"],
                        ["5. Journal Replay", "Re-purge journal IDs", "0 accounts resurrect"],
                      ],
                    },
                  ].map((flow) => (
                    <g key={flow.title}>
                      <rect
                        x="14"
                        y={flow.y}
                        width="952"
                        height="92"
                        fill={flow.highlight ? MONO.accentSoft : MONO.surface}
                        stroke={flow.highlight ? MONO.accentBorder : MONO.border}
                        strokeWidth="1.1"
                      />
                      <text x="26" y={flow.y + 19} fontSize="10" fontWeight="800" fill={flow.highlight ? MONO.accent : MONO.ink2}>
                        {flow.title}
                      </text>
                      {flow.steps.map(([title, s1, s2], i) => {
                        const x = 26 + i * 188;
                        return (
                          <g key={title}>
                            <rect x={x} y={flow.y + 30} width="166" height="50" fill={MONO.bg} stroke={flow.highlight ? MONO.accentBorder : MONO.border} strokeWidth="1" />
                            <text x={x + 83} y={flow.y + 48} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={MONO.ink}>{title}</text>
                            <text x={x + 83} y={flow.y + 62} textAnchor="middle" fontSize="9" fill={MONO.ink2}>{s1}</text>
                            <text x={x + 83} y={flow.y + 73} textAnchor="middle" fontSize="9" fill={MONO.ink3}>{s2}</text>
                            {i < 4 && (
                              <line
                                x1={x + 166}
                                y1={flow.y + 55}
                                x2={x + 186}
                                y2={flow.y + 55}
                                stroke={flow.highlight ? MONO.accent : MONO.ink2}
                                strokeWidth="1.6"
                                markerEnd={flow.highlight ? "url(#flArrAccent)" : "url(#flArrMono)"}
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </svg>
                <p className="docs-diagram-caption">
                  Figure 12.2 — Asynchronous flows for local Qwen 4 content generation and PDPA zero-resurrection restore.
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 13 — VERIFICATION, RELEASE PROCESS, AND STANDARDS                */}
          {/* =================================================================== */}
          {show("release") && (
            <section id="release" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">13</span>
                <h2>{isTh ? "การทดสอบ ขั้นตอนปล่อยรุ่น และมาตรฐานอ้างอิง" : "Verification, Release Process, and Standards"}</h2>
              </div>

              <h3>13.1 Release Gate and Atomic Cutover</h3>
              <p>
                Every production release runs <code>deploy/update.sh</code> on the Production Origin Node. The script compiles TypeScript, builds the React 19 bundle into <code>dist.next</code>, and runs the full Vitest regression suite. If any test fails, the script stops and leaves the live build unchanged.
              </p>

              <CodeBlock
                label="deploy/update.sh — Atomic Build, Test, and Cutover"
                code={`git fetch origin && git reset --hard origin/main
npm ci --prefer-offline
npm run build                        # Build React 19 SPA into client/dist.next + server tsc
npx vitest run                       # Run full regression gate (PDPA, Auth, SQL, Audit)
mv client/dist client/dist.prev && mv client/dist.next client/dist
launchctl kickstart -k gui/$(id -u)/com.termtrail.app
curl -fsS http://127.0.0.1:3300/api/health   # Roll back to dist.prev if non-200`}
              />

              <h3>13.2 Health Monitoring and Cross-Platform Delivery</h3>
              <ul>
                <li><strong>Origin Watchdog (<code>watchdog.sh</code>):</strong> Probes <code>127.0.0.1:3300/api/health</code> every 60 seconds. Records Node RSS, event-loop p95 latency, host memory, and 5xx rates.</li>
                <li><strong>Cookie-Free Edge Metrics:</strong> Cloudflare GraphQL edge counts feed authenticated internal operator dashboards. The client sets zero analytics cookies and loads zero tracking scripts.</li>
                <li><strong>Single-Pipeline Rollout:</strong> Capacitor 8 iOS and Android binaries wrap the live HTTPS origin. Each verified web release updates Web, iOS, and Android users at the same time.</li>
              </ul>

              <h3>13.3 Reference Standards and Specifications</h3>
              <p>
                {isTh
                  ? "มาตรฐานสากลและข้อกำหนดทางเทคนิคหลักที่ใช้ในการออกแบบและตรวจสอบระบบ Termtrail:"
                  : "Termtrail follows these primary RFCs, platform security documents, and regulatory standards:"}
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
          <h4>{isTh ? "ในเอกสารนี้" : "On This Page"}</h4>
          <ul>
            {CHAPTERS.map((ch) => (
              <li key={ch.id}>
                <a href={`#${ch.id}`}>{ch.shortEn}</a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

export default function DeveloperDocs() {
  return (
    <LanguageProvider>
      <DocsWiki />
    </LanguageProvider>
  );
}
