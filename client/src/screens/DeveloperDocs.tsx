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
  keywords: string;
};

const CHAPTERS: ChapterMeta[] = [
  { id: "context", num: "01", titleEn: "System Context, SLOs, and Client Views", titleTh: "บริบทระบบ SLO และหน้าจอผู้ใช้", keywords: "context slo sla metrics wireframes today trail studyplan timetable exams map capacitor react sqlite" },
  { id: "architecture", num: "02", titleEn: "System Architecture and Trust Boundaries", titleTh: "สถาปัตยกรรมระบบและขอบเขตความเชื่อถือ", keywords: "architecture tiers monolith react express sqlite edge worker cloudflare trust boundary" },
  { id: "network", num: "03", titleEn: "Network Topology and Zero-Trust Access", titleTh: "โครงข่ายและการเข้าถึงแบบ Zero-Trust", keywords: "network topology zero trust cloudflared tunnel quic tailscale wireguard firewall port nas ingress" },
  { id: "compute", num: "04", titleEn: "Compute Nodes, Services, and Fault Isolation", titleTh: "โหนดประมวลผล เซอร์วิส และการแยกความเสียหาย", keywords: "compute topology hardware fleet server mac mini apple silicon gpu workstation nas launchd vram fault isolation" },
  { id: "identity", num: "05", titleEn: "Identity, Authentication, and Session Lifecycle", titleTh: "การยืนยันตัวตนและวงจรเซสชัน", keywords: "identity auth oauth google apple jwks hmac state form_post redeem session cookie timingsafeequal" },
  { id: "data-governance", num: "06", titleEn: "PII Protection, Classification, and Retention", titleTh: "การคุ้มครอง PII การจำแนกข้อมูล และระยะเวลาจัดเก็บ", keywords: "pii pdpa data classification inventory retention ttl wipeout storage duration subprocessor deletion minimization" },
  { id: "security", num: "07", titleEn: "Security Controls, Threat Mitigations, and Secrets", titleTh: "มาตรการความปลอดภัย การลดภัยคุกคาม และความลับ", keywords: "security threat model hsts loopback secure_delete vacuum fontsource vapid push consent secrets chmod 600" },
  { id: "disaster-recovery", num: "08", titleEn: "Disaster Recovery, Backups, and RPO/RTO Runbook", titleTh: "การกู้คืนระบบ แผนสำรองข้อมูล และ RPO/RTO", keywords: "disaster recovery dr bc rpo rto backup nas aes-256 dmg deletion journal zero resurrection runbook restore" },
  { id: "api", num: "09", titleEn: "HTTP API Specification (Wire Contracts)", titleTh: "ข้อกำหนด HTTP API (Wire Contracts)", keywords: "api http rest json health auth me redeem push calendar ics lecture summary quiz line webhook delete" },
  { id: "pipelines", num: "10", titleEn: "Offline Compute Pipelines and Quality Gates", titleTh: "ท่อประมวลผลออฟไลน์และด่านตรวจคุณภาพ", keywords: "pipelines workers whisper qwen 35b llama-server ground_audit skeptic qa quiz line support sidecar sse" },
  { id: "flows", num: "11", titleEn: "Sequence Flows (Runtime and Asynchronous)", titleTh: "แผนภาพลำดับการทำงาน (Runtime และ Async)", keywords: "sequence flow swimlane user login push line support factory pdpa restore" },
  { id: "release", num: "12", titleEn: "Verification, Release Process, and Standards", titleTh: "การทดสอบ ขั้นตอนปล่อยรุ่น และมาตรฐานอ้างอิง", keywords: "testing verification vitest release engineering ci cd deploy atomic observability health watchdog rfc standards ste100" },
  { id: "hardening", num: "13", titleEn: "Hardening Plan and Future-State Architecture", titleTh: "แผนยกระดับความมั่นคงและสถาปัตยกรรมอนาคต", keywords: "hardening roadmap future state litestream off-site failover gameday dr csp rate limit key rotation registrar" },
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
  {
    title: "ASD-STE100 — Simplified Technical English Specification",
    url: "https://asd-ste100.org/",
    noteEn: "Controlled English standard applied to all English prose and procedures in this document.",
    noteTh: "มาตรฐานภาษาอังกฤษเชิงเทคนิคแบบควบคุมที่ใช้กับเนื้อหาและขั้นตอนภาษาอังกฤษในเอกสารนี้",
  },
  {
    title: "RFC 6749 — The OAuth 2.0 Authorization Framework",
    url: "https://datatracker.ietf.org/doc/html/rfc6749",
    noteEn: "Authorization Code Flow for Google OAuth and native Capacitor sign-in.",
    noteTh: "มาตรฐาน Authorization Code Flow สำหรับ Google OAuth และการเข้าสู่ระบบผ่าน Capacitor",
  },
  {
    title: "RFC 8292 — Voluntary Application Server Identification (VAPID)",
    url: "https://datatracker.ietf.org/doc/html/rfc8292",
    noteEn: "ECDSA P-256 sender authentication for empty push wake signals.",
    noteTh: "การยืนยันตัวตนผู้ส่งด้วย ECDSA P-256 สำหรับสัญญาณปลุก Push แบบไม่แนบเนื้อหา",
  },
  {
    title: "RFC 5545 — Internet Calendaring and Scheduling (iCalendar)",
    url: "https://datatracker.ietf.org/doc/html/rfc5545",
    noteEn: "Calendar feed format for GET /api/calendar-feed in the Asia/Bangkok time zone.",
    noteTh: "รูปแบบฟีดปฏิทินสำหรับ GET /api/calendar-feed ในเขตเวลา Asia/Bangkok",
  },
  {
    title: "RFC 6797 — HTTP Strict Transport Security (HSTS)",
    url: "https://datatracker.ietf.org/doc/html/rfc6797",
    noteEn: "Enforced by server/src/transport.ts with max-age=31536000.",
    noteTh: "บังคับใช้ใน server/src/transport.ts ด้วยค่า max-age=31536000",
  },
  {
    title: "RFC 2104 — HMAC: Keyed-Hashing for Message Authentication",
    url: "https://datatracker.ietf.org/doc/html/rfc2104",
    noteEn: "HMAC-SHA256 verification for stateless OAuth state and LINE webhooks.",
    noteTh: "การตรวจสอบลายเซ็น HMAC-SHA256 สำหรับ OAuth state และ LINE Webhook",
  },
  {
    title: "SQLite Write-Ahead Logging (WAL) and PRAGMA secure_delete",
    url: "https://www.sqlite.org/wal.html",
    noteEn: "Concurrent reads, ACID writes, and zero-fill deletion of freed pages.",
    noteTh: "การอ่านพร้อมกันแบบไม่บล็อก ความทนทานแบบ ACID และการเขียนทับข้อมูลที่ลบด้วยศูนย์",
  },
  {
    title: "Cloudflare Zero Trust Tunnel Documentation",
    url: "https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/",
    noteEn: "Outbound-only QUIC/TLS tunnel with zero open inbound router ports.",
    noteTh: "อุโมงค์ QUIC/TLS แบบเชื่อมต่อขาออกเท่านั้นโดยไม่ต้องเปิดพอร์ตขาเข้าบนเราเตอร์",
  },
  {
    title: "Sign in with Apple REST API and JWKS Verification",
    url: "https://developer.apple.com/documentation/sign_in_with_apple/fetch_apple_s_public_key_for_verifying_token_signature",
    noteEn: "RS256 ID token validation against Apple rotating public keys.",
    noteTh: "การตรวจลายเซ็น RS256 ID Token กับชุดกุญแจสาธารณะ JWKS ของ Apple",
  },
  {
    title: "LINE Messaging API — Webhook Signature Verification",
    url: "https://developers.line.biz/en/docs/messaging-api/receiving-messages/",
    noteEn: "Raw-body HMAC-SHA256 signature verification and Reply API rules.",
    noteTh: "การตรวจลายเซ็น HMAC-SHA256 จาก Raw Body และหลักเกณฑ์ Reply API ของ LINE",
  },
  {
    title: "Tailscale Architecture (WireGuard Mesh)",
    url: "https://tailscale.com/blog/how-tailscale-works",
    noteEn: "End-to-end encrypted private mesh for admin SSH and worker traffic.",
    noteTh: "โครงข่าย WireGuard แบบเข้ารหัสต้นทางถึงปลายทางสำหรับ SSH และงานภายใน",
  },
  {
    title: "Capacitor 8 — Native Cross-Platform Runtime",
    url: "https://capacitorjs.com/docs",
    noteEn: "Wraps the React 19 web client once for iOS and Android distribution.",
    noteTh: "ห่อหุ้มเว็บแอป React 19 ครั้งเดียวเพื่อส่งมอบบนทั้ง iOS และ Android",
  },
  {
    title: "PDPC Thailand — Personal Data Protection Act B.E. 2562",
    url: "https://www.pdpc.or.th/",
    noteEn: "Governs data minimization, AI consent, export, deletion, and backup retention.",
    noteTh: "กฎหมายคุ้มครองข้อมูลส่วนบุคคล ครอบคลุมการเก็บเท่าที่จำเป็น ความยินยอม AI การส่งออก ลบ และสำรองข้อมูล",
  },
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

function ScreenWireframe({ id, isTh }: { id: string; isTh: boolean }) {
  const tx = (en: string, th: string) => (isTh ? th : en);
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
      <rect x="260" y="7" width="50" height="10" fill={MONO.surface2} stroke={MONO.border} strokeWidth="0.8" />
      <text x="285" y="14.5" textAnchor="middle" fontSize="5.8" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>
        {tx("SCHEMATIC", "แผนภาพ UI")}
      </text>

      {id === "today" && (
        <g>
          <rect x="14" y="34" width="166" height="24" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <rect x="22" y="41" width="78" height="4.5" fill={MONO.ink} opacity="0.7" />
          <rect x="22" y="49" width="118" height="3.5" fill={MONO.ink3} opacity="0.45" />
          <rect x="188" y="34" width="118" height="24" fill={MONO.accentSoft} stroke={MONO.accentBorder} strokeWidth="0.9" />
          <text x="247" y="45" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={MONO.accent}>{tx("NEXT EXAM: 12D", "สอบถัดไป: 12 วัน")}</text>
          <text x="247" y="54" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>{tx("VAPID PUSH ARMED", "พร้อมแจ้งเตือน VAPID")}</text>
          {(isTh ? ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"] : ["M", "T", "W", "T", "F", "S", "S"]).map((d, i) => (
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
          <text x="231" y="115.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={MONO.accent}>{tx("NOTES", "สรุป")}</text>
          <rect x="256" y="105" width="42" height="16" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.8" />
          <text x="277" y="115.5" textAnchor="middle" fontSize="6" fontWeight="700" fill={MONO.ink2}>{tx("QUIZ", "ฝึกทำ")}</text>

          <rect x="14" y="140" width="292" height="38" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
          <rect x="14" y="140" width="3.5" height="38" fill={MONO.ink2} />
          <text x="26" y="154" fontSize="7.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>13:30 · POL2109 · SBB 302</text>
          <rect x="26" y="161" width="132" height="3.5" fill={MONO.ink3} opacity="0.45" />
          <rect x="210" y="151" width="88" height="16" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.8" />
          <text x="254" y="161.5" textAnchor="middle" fontSize="6" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>{tx("PREP · LECTURE NOTES", "เตรียมเรียน · สรุปคำบรรยาย")}</text>
        </g>
      )}

      {id === "trail" && (
        <g>
          <rect x="14" y="34" width="292" height="34" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="24" y="47" fontSize="7.5" fontWeight="700" fill={MONO.ink}>{tx("DEGREE CREDIT AUDIT · 96 / 132 CREDITS", "ตรวจสอบหน่วยกิต · 96 / 132 หน่วยกิต")}</text>
          <rect x="24" y="54" width="272" height="6" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
          <rect x="24" y="54" width="198" height="6" fill={MONO.accent} />
          {[
            [tx("GEN-ED", "ศึกษาทั่วไป"), "30 / 30", 100, true, 14, 76],
            [tx("CORE MAJOR", "วิชาเอกบังคับ"), "42 / 48", 87, true, 164, 76],
            [tx("ELECTIVES", "วิชาเอกเลือก"), "18 / 36", 50, false, 14, 130],
            [tx("FREE ELEC", "วิชาเลือกเสรี"), "6 / 18", 33, false, 164, 130],
          ].map(([label, frac, pct, hi, x, y]) => (
            <g key={String(label)}>
              <rect x={Number(x)} y={Number(y)} width="142" height="46" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
              <text x={Number(x) + 10} y={Number(y) + 15} fontSize="7" fontWeight="800" fontFamily="ui-monospace, monospace" fill={MONO.ink}>{label}</text>
              <text x={Number(x) + 132} y={Number(y) + 15} textAnchor="end" fontSize="7" fontWeight="700" fontFamily="ui-monospace, monospace" fill={hi ? MONO.accent : MONO.ink2}>{frac}</text>
              <rect x={Number(x) + 10} y={Number(y) + 23} width="122" height="5" fill={MONO.surface2} stroke={MONO.borderLight} strokeWidth="0.7" />
              <rect x={Number(x) + 10} y={Number(y) + 23} width={Number(pct) * 1.22} height="5" fill={hi ? MONO.accent : MONO.ink2} />
              <text x={Number(x) + 10} y={Number(y) + 39} fontSize="6" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>{tx("RULE SOLVER", "คำนวณเกณฑ์")} · {pct}%</text>
            </g>
          ))}
        </g>
      )}

      {id === "studyplan" && (
        <g>
          <rect x="14" y="34" width="186" height="144" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
          <text x="24" y="48" fontSize="7.5" fontWeight="800" fontFamily="ui-monospace, monospace" fill={MONO.ink}>{tx("POL2109 · LECTURE 01", "POL2109 · ครั้งที่ 1")}</text>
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
          <text x="218" y="48" fontSize="7" fontWeight="800" fill={MONO.accent}>{tx("ADAPTIVE QUIZ", "แบบฝึกหัด")}</text>
          <rect x="218" y="55" width="78" height="3.5" fill={MONO.ink3} opacity="0.5" />
          <rect x="218" y="64" width="78" height="12" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
          <rect x="218" y="80" width="78" height="12" fill={MONO.accent} />
          <text x="257" y="88.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#ffffff">{tx("START 10 Qs", "เริ่มทำ 10 ข้อ")}</text>

          <rect x="208" y="110" width="98" height="68" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="218" y="124" fontSize="7" fontWeight="800" fill={MONO.ink}>{tx("ANNOTATIONS", "โน้ตส่วนตัว")}</text>
          <rect x="218" y="132" width="78" height="14" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
          <rect x="218" y="152" width="78" height="14" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.8" />
        </g>
      )}

      {id === "timetable" && (
        <g>
          <rect x="14" y="32" width="184" height="20" fill={MONO.surface} stroke={MONO.border} strokeWidth="0.9" />
          <text x="22" y="45" fontSize="6.5" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink2}>{tx("0 TIME CONFLICTS DETECTED", "ตรวจแล้ว: ไม่มีเวลาเรียนชน")}</text>
          <rect x="204" y="32" width="102" height="20" fill={MONO.accentSoft} stroke={MONO.accentBorder} strokeWidth="0.9" />
          <text x="255" y="45" textAnchor="middle" fontSize="6.3" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.accent}>{tx("SYNC RFC 5545 .ICS", "ซิงก์ปฏิทิน .ICS")}</text>
          <rect x="14" y="58" width="292" height="120" fill={MONO.bg} stroke={MONO.border} strokeWidth="0.9" />
          {(isTh ? ["จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์"] : ["MON", "TUE", "WED", "THU", "FRI"]).map((day, idx) => (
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
          <text x="24" y="48" fontSize="6.8" fontWeight="700" fontFamily="ui-monospace, monospace" fill={MONO.ink}>{tx("EXAM COLLISION CHECK: PASS (0 OVERLAPS)", "ตรวจวันสอบชน: ผ่าน (ไม่มีสอบชน)")}</text>
          {[
            ["LAW1101", "18 MAR · 09:30", "VPB 401", tx("FINAL", "ปลายภาค"), false],
            ["POL2109", "20 MAR · 13:30", "SBB 302", tx("FINAL", "ปลายภาค"), false],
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
          <text x="266" y="114" textAnchor="middle" fontSize="6.5" fontWeight="800" fill={MONO.ink}>{tx("OFFLINE", "ออฟไลน์")}</text>
          <text x="266" y="125" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>{tx("LOCAL SVG", "เวกเตอร์ในแอป")}</text>
          <text x="266" y="138" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>{tx("0 TRACKERS", "0 ตัวติดตาม")}</text>
          <text x="266" y="151" textAnchor="middle" fontSize="5.8" fontFamily="ui-monospace, monospace" fill={MONO.ink3}>{tx("0 EXT TILES", "ไม่เรียกแผนที่นอก")}</text>
        </g>
      )}
    </svg>
  );
}

function DocsWiki() {
  const { lang } = useT();
  const isTh = lang === "th";
  const tx = (en: string, th: string) => (isTh ? th : en);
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
            <span className="docs-version-pill">
              {tx("SYSTEM SPEC · ASD-STE100 · REV 2/2569", "เอกสารข้อกำหนดระบบ · รุ่น 2/2569")}
            </span>
          </div>

          <div className="docs-topbar-actions">
            <input
              type="search"
              className="docs-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tx("Filter chapters (e.g. PII, RPO, OAuth)...", "กรองหัวข้อ (เช่น PII, RPO, OAuth)...")}
              aria-label={tx("Filter documentation chapters", "ค้นหาหัวข้อในเอกสาร")}
            />
            <button
              type="button"
              className="docs-btn docs-btn-primary"
              onClick={() => window.print()}
            >
              {tx("Print / Save PDF", "พิมพ์ / บันทึก PDF")}
            </button>
            <a className="docs-btn" href={withBase("/")}>
              {tx("Open App", "เปิดแอป")}
            </a>
            <LanguageToggle />
          </div>
        </div>
      </header>

      <div className="docs-shell">
        {/* Left Sticky Wiki Navigation */}
        <aside className="docs-sidebar" aria-label="Specification chapters">
          <p className="docs-nav-heading">{tx("System Specification", "สารบัญข้อกำหนด")}</p>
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
              {tx(
                "TERMTRAIL TECHNICAL SPECIFICATION · ASD-STE100 CONTROLLED ENGLISH · PRODUCTION READINESS",
                "ข้อกำหนดทางเทคนิค TERMTRAIL · สถาปัตยกรรม ความปลอดภัย PDPA และความพร้อมระดับ PRODUCTION",
              )}
            </p>
            <h1>
              {tx(
                "Termtrail System Architecture, Data Protection, and Recovery Specification",
                "ข้อกำหนดสถาปัตยกรรม การคุ้มครองข้อมูล และการกู้คืนระบบ (Termtrail)",
              )}
            </h1>
            <p className="docs-hero-lead">
              {tx(
                "This specification covers the six-tier runtime, zero-inbound-port network, passwordless authentication, PDPA data retention, disaster recovery procedures, HTTP wire contracts, and local compute pipelines.",
                "ข้อกำหนดนี้ครอบคลุมสถาปัตยกรรม 6 ชั้น โครงข่ายที่ไม่เปิดพอร์ตขาเข้า การยืนยันตัวตนแบบไร้รหัสผ่าน การจัดเก็บและลบข้อมูลตาม PDPA ขั้นตอนการกู้คืนระบบ ข้อกำหนด HTTP API และท่อประมวลผล AI บนเครื่องภายใน",
              )}
            </p>

            <div className="docs-meta-strip">
              <div className="docs-meta-card">
                <span>{tx("Runtime Stack", "ชุดเทคโนโลยีหลัก")}</span>
                <strong>React 19 · Node 24 · SQLite WAL</strong>
              </div>
              <div className="docs-meta-card">
                <span>{tx("Client Targets", "แพลตฟอร์มผู้ใช้")}</span>
                <strong>Web + Capacitor 8 (iOS/Android)</strong>
              </div>
              <div className="docs-meta-card">
                <span>{tx("Release Gate", "ด่านตรวจปล่อยรุ่น")}</span>
                <strong>{tx("100% Automated Regression Gate", "ผ่านชุดทดสอบอัตโนมัติ 100%")}</strong>
              </div>
              <div className="docs-meta-card">
                <span>{tx("Recovery Targets", "เป้าหมายกู้คืน (DR)")}</span>
                <strong>RPO &le; 24h (5m Wipe) · RTO &lt; 30m</strong>
              </div>
            </div>
          </section>

          {/* Inline Master TOC */}
          <nav className="docs-toc-box" aria-label="Master Table of Contents">
            <h2>{tx("Table of Contents", "สารบัญฉบับเต็ม")}</h2>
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
                <h2>{tx("System Context, SLOs, and Client Views", "บริบทระบบ SLO และหน้าจอผู้ใช้")}</h2>
              </div>

              <p>
                {tx(
                  "Termtrail runs as a single-origin modular monolith. Student traffic is approximately 95% read requests within Thailand. An in-process Node.js and SQLite WAL server answers interactive requests in under 10 ms. Separate local compute nodes run speech transcription and LLM synthesis at zero cloud inference cost.",
                  "Termtrail ทำงานด้วยสถาปัตยกรรม Single-Origin Modular Monolith ทราฟฟิกของนักศึกษาประมาณ 95% เป็นการอ่านข้อมูลในประเทศไทย เซิร์ฟเวอร์ Node.js และ SQLite WAL ในโปรเซสเดียวกันตอบสนองคำขอได้ต่ำกว่า 10 มิลลิวินาที โหนดประมวลผลภายในที่แยกต่างหากทำหน้าที่ถอดเสียงและสร้างเนื้อหาด้วย LLM โดยไม่มีค่า Cloud Inference",
                )}
              </p>

              <div className="docs-callout">
                <strong>{tx("Design Decision: Single-Origin Modular Monolith", "เหตุผลเชิงออกแบบ: Single-Origin Modular Monolith")}</strong>
                <p>
                  {tx(
                    "This design removes inter-service RPC hops, distributed transaction locks, and external database pools. It gives predictable read latency, atomic single-file backups, fast rollbacks, and a full automated test gate before each release. Offline compute nodes stay physically separate from live serving storage.",
                    "สถาปัตยกรรมนี้ตัดการเรียก RPC ข้ามเซอร์วิส ล็อกทรานแซกชันแบบกระจาย และ Connection Pool ภายนอกออกทั้งหมด ทำให้เวลาตอบสนองคงที่ สำรองฐานข้อมูลไฟล์เดียวแบบ Atomic ย้อนกลับได้เร็ว และตรวจผ่านชุดทดสอบอัตโนมัติครบทุกครั้งก่อนปล่อยรุ่น โดยแยกเครื่องประมวลผลออฟไลน์ออกจากฐานข้อมูลหลักอย่างสิ้นเชิง",
                  )}
                </p>
              </div>

              <h3>{tx("1.1 Service Level Objectives (SLOs) and Capacity Limits", "1.1 เป้าหมายระดับการให้บริการ (SLO) และขีดจำกัดระบบ")}</h3>
              <p>
                {tx(
                  "Table 1.1 defines fixed architectural SLO targets and capacity limits. It does not list daily counts that change over time. Authenticated operators monitor live metrics on internal dashboards.",
                  "ตาราง 1.1 กำหนดเป้าหมาย SLO และขีดความสามารถเชิงสถาปัตยกรรมแบบคงที่ โดยไม่ระบุตัวเลขรายวันที่เปลี่ยนตลอดเวลา ผู้ดูแลระบบที่ยืนยันตัวตนแล้วจะติดตามตัวชี้วัดสดผ่านแดชบอร์ดภายใน",
                )}
              </p>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Metric", "ตัวชี้วัด")}</th>
                      <th>{tx("Target or Capacity Limit", "เป้าหมายหรือขีดความสามารถ")}</th>
                      <th>{tx("Control Mechanism", "กลไกควบคุม")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Single-Node Capacity", "ขีดความสามารถโหนดหลัก")}</td>
                      <td>
                        {isTh ? (
                          <>ภาระงานอ่านเป็นหลักแบบ WAL (<code>~95%</code> อ่าน) รองรับ <code>100k+</code> บัญชีบนเครื่อง Apple Silicon NVMe</>
                        ) : (
                          <>Read-dominant WAL workload (<code>~95%</code> reads). Supports <code>100k+</code> accounts on dedicated Apple Silicon NVMe.</>
                        )}
                      </td>
                      <td>{tx("Internal operator capacity and disk monitoring.", "เฝ้าระวังความจุและดิสก์ภายในโดยผู้ดูแลระบบ")}</td>
                    </tr>
                    <tr>
                      <td>{tx("Origin Read Latency (p95)", "ความหน่วงการอ่านที่ต้นทาง (p95)")}</td>
                      <td>
                        {isTh ? (
                          <><code>&lt; 25 ms</code> ที่เซิร์ฟเวอร์ต้นทาง และ <code>&lt; 120 ms</code> จากโหนด Edge ในภูมิภาค</>
                        ) : (
                          <><code>&lt; 25 ms</code> at origin. <code>&lt; 120 ms</code> end-to-end at regional PoP.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>ใช้ <code>better-sqlite3</code> prepared statements ในโปรเซส และแคชไฟล์สถิตบน Cloudflare (<code>max-age=31536000</code>)</>
                        ) : (
                          <>In-process <code>better-sqlite3</code> prepared statements and Cloudflare immutable asset cache (<code>max-age=31536000</code>).</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Release Verification", "การตรวจก่อนปล่อยรุ่น")}</td>
                      <td>
                        {isTh ? (
                          <>ผ่าน <code>100%</code> ในชุดทดสอบอัตโนมัติ Vitest ทั้งหมด</>
                        ) : (
                          <><code>100%</code> pass rate across the full Vitest regression suite.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <><code>deploy/update.sh</code> ยกเลิกการสลับรุ่นทันทีหากมีเทสต์ใดไม่ผ่าน</>
                        ) : (
                          <><code>deploy/update.sh</code> blocks release cutover if any test fails.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Curriculum Hotfix Time", "เวลาแก้ไขข้อมูลหลักสูตร")}</td>
                      <td>
                        {isTh ? (
                          <><code>&lt; 15 นาที</code> จากแจ้งผ่าน LINE OA จนถึงปล่อยรุ่นที่ผ่านการทดสอบ</>
                        ) : (
                          <><code>&lt; 15 min</code> from LINE report to verified production deploy.</>
                        )}
                      </td>
                      <td>{tx("Event-driven 2-lane support pipeline and atomic directory swap.", "ระบบซัพพอร์ต 2 เลนแบบ Event-Driven และการสลับไดเรกทอรีแบบ Atomic")}</td>
                    </tr>
                    <tr>
                      <td>{tx("Account Deletion SLA", "กรอบเวลาลบบัญชี (PDPA)")}</td>
                      <td>
                        {isTh ? (
                          <>ลบจากฐานข้อมูลสดทันที และคงอยู่ในไฟล์สำรองไม่เกิน <code>&le; 14 วัน</code></>
                        ) : (
                          <>Immediate live deletion. <code>&le; 14 days</code> maximum backup retention.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>ใช้ <code>PRAGMA secure_delete = ON</code>, ลบไฟล์สำรองเข้ารหัสที่ D+6 และเล่นซ้ำ Deletion Journal</>
                        ) : (
                          <><code>PRAGMA secure_delete = ON</code>, D+6 encrypted backup prune, and Deletion Journal replay.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Cloud LLM Inference Cost", "ต้นทุน Cloud LLM")}</td>
                      <td>
                        {isTh ? (
                          <><code>\$0 / โทเคน</code> สำหรับการถอดเสียง สรุปคำบรรยาย และสร้างข้อสอบออฟไลน์</>
                        ) : (
                          <><code>\$0 / token</code> for offline transcription, summaries, and quizzes.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>รัน Dual-GPU Whisper และ <code>Qwen 4 35B-A3B</code> บนเครื่องภายใน</>
                        ) : (
                          <>Local Dual-GPU Whisper and local Apple Silicon <code>Qwen 4 35B-A3B</code>.</>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("1.2 Client Views and API Mapping (Wireframe Schematics)", "1.2 หน้าจอผู้ใช้และการเชื่อมต่อ API (แผนภาพ Wireframe)")}</h3>
              <p>
                {tx(
                  "Figure 1.1 shows wireframe schematics for the six primary React 19 views. Each caption lists the HTTP endpoints that supply data to that view.",
                  "ภาพ 1.1 แสดงแผนภาพ Wireframe ของหน้าจอหลัก 6 หน้าใน React 19 SPA พร้อมระบุเส้นทาง HTTP API ที่แต่ละหน้าจอเรียกใช้",
                )}
              </p>

              <div className="docs-shots-grid">
                {APP_SCREENS.map((screen) => (
                  <figure className="docs-shot-card" key={screen.file}>
                    <ScreenWireframe id={screen.file} isTh={isTh} />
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
                <h2>{tx("System Architecture and Trust Boundaries", "สถาปัตยกรรมระบบและขอบเขตความเชื่อถือ")}</h2>
              </div>

              <p>
                {tx(
                  "Termtrail separates the system into six isolated tiers. Public clients connect only to Cloudflare Edge. The origin server binds only to loopback. Offline compute nodes and backup storage communicate only through WireGuard or an isolated local VLAN.",
                  "Termtrail แยกระบบออกเป็น 6 ชั้นที่มีขอบเขตความเชื่อถือชัดเจน อุปกรณ์ภายนอกเชื่อมต่อได้เฉพาะ Cloudflare Edge เซิร์ฟเวอร์ต้นทางรับทราฟฟิกเฉพาะ Loopback โหนดประมวลผลออฟไลน์และคลังสำรองข้อมูลสื่อสารผ่าน WireGuard หรือ VLAN ภายในเท่านั้น",
                )}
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
                  <text x="34" y="34" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>
                    {tx("TIER 1 · CLIENT & TOUCHPOINT SURFACES", "ชั้นที่ 1 · แอปผู้ใช้และจุดเชื่อมต่อทั้งหมด")}
                  </text>
                  {[
                    [36, 210, tx("Web SPA + PWA", "เว็บแอป SPA + PWA"), "React 19 · TS · push-sw.js"],
                    [264, 215, tx("iOS & Android Apps", "แอป iOS และ Android"), tx("Capacitor 8 · Custom URL Scheme", "Capacitor 8 · ลิงก์กลับแอป")],
                    [498, 215, tx("Calendar & Push Relays", "ปฏิทินและ Push Relay"), "RFC 5545 .ics · APNs / FCM"],
                    [732, 212, tx("LINE OA Student Chat", "แชต LINE OA นักศึกษา"), tx("Webhook POST + Reply Token", "Webhook POST + โทเคนตอบกลับ")],
                  ].map(([x, w, title, sub]) => (
                    <g key={String(title)}>
                      <rect x={Number(x)} y="42" width={Number(w)} height="38" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                      <text x={Number(x) + Number(w) / 2} y="58" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x={Number(x) + Number(w) / 2} y="72" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub}</text>
                    </g>
                  ))}

                  <line x1="255" y1="90" x2="255" y2="128" stroke={MONO.accent} strokeWidth="1.8" markerStart="url(#docArrAccent)" markerEnd="url(#docArrAccent)" />
                  <text x="266" y="113" fontSize="10" fontWeight="700" fill={MONO.accent}>
                    {tx("HTTPS TLS 1.3 · Signed Session Cookie · JSON / Immutable Assets", "HTTPS TLS 1.3 · คุกกี้เซสชันลงนาม · JSON / ไฟล์สถิต")}
                  </text>
                  <line x1="838" y1="90" x2="838" y2="128" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />
                  <text x="848" y="113" fontSize="10" fontWeight="700" fill={MONO.ink2}>HMAC Webhook</text>

                  <rect x="20" y="130" width="940" height="72" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="150" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>
                    {tx("TIER 2 · ZERO-TRUST EDGE, DNS & EXTERNAL IDENTITY PROVIDERS", "ชั้นที่ 2 · ขอบเครือข่าย ZERO-TRUST, DNS และผู้ให้บริการยืนยันตัวตน")}
                  </text>
                  <rect x="36" y="158" width="320" height="34" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="196" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Cloudflare Edge (WAF · DDoS · CDN · TLS 1.3)</text>
                  <rect x="376" y="158" width="270" height="34" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="511" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>Google OAuth 2.0 &amp; Apple JWKS</text>
                  <rect x="666" y="158" width="278" height="34" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="805" y="179" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>LINE Messaging API Platform</text>

                  <line x1="196" y1="202" x2="196" y2="244" stroke={MONO.accent} strokeWidth="2" markerStart="url(#docArrAccent)" markerEnd="url(#docArrAccent)" />
                  <text x="208" y="227" fontSize="10" fontWeight="700" fill={MONO.accent}>
                    {tx("Outbound-Only cloudflared QUIC/TLS Tunnel → 127.0.0.1:3300 (0 Open Router Ports)", "อุโมงค์ cloudflared ขาออกเท่านั้น → 127.0.0.1:3300 (ไม่เปิดพอร์ตขาเข้า)")}
                  </text>

                  <rect x="20" y="246" width="940" height="92" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1.5" />
                  <text x="34" y="266" fontSize="10.5" fontWeight="800" fill={MONO.accent}>
                    {tx("TIER 3 · PRODUCTION ORIGIN MONOLITH (Node.js 24 · Express 5 · TypeScript · Loopback-Only 127.0.0.1:3300)", "ชั้นที่ 3 · เซิร์ฟเวอร์ต้นทางหลัก (Node.js 24 · Express 5 · TypeScript · เฉพาะ Loopback 127.0.0.1:3300)")}
                  </text>
                  {[
                    [36, 170, tx("Transport & Auth", "ขนส่งและยืนยันตัวตน"), "HSTS · OAuth · Apple · Sessions"],
                    [220, 175, tx("Academic Core APIs", "API หลักสูตรและตาราง"), tx("Programmes · Audit · .ics", "หลักสูตร · ตรวจหน่วยกิต · .ics")],
                    [409, 175, tx("Study & Quiz Engine", "ระบบสรุปและข้อสอบ"), tx("Summaries · Quizzes · Notes", "สรุป · ข้อสอบ · โน้ต")],
                    [598, 165, tx("Privacy & Push Core", "PDPA และ Push"), tx("VAPID · Export · Cascade Del", "VAPID · ส่งออก · ลบ Cascade")],
                    [777, 167, tx("LINE Support Bus", "ระบบรับแชต LINE"), tx("HMAC Ingest · Localhost SSE", "ตรวจ HMAC · Localhost SSE")],
                  ].map(([x, w, title, sub]) => (
                    <g key={String(title)}>
                      <rect x={Number(x)} y="276" width={Number(w)} height="50" fill={MONO.bg} stroke={MONO.accentBorder} strokeWidth="1" />
                      <text x={Number(x) + Number(w) / 2} y="297" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x={Number(x) + Number(w) / 2} y="313" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub}</text>
                    </g>
                  ))}

                  <line x1="250" y1="338" x2="250" y2="380" stroke={MONO.ink2} strokeWidth="1.8" markerStart="url(#docArrMono)" markerEnd="url(#docArrMono)" />
                  <text x="262" y="363" fontSize="10" fontWeight="700" fill={MONO.ink2}>
                    {tx("In-Process C++ FFI (better-sqlite3 WAL · secure_delete=ON)", "เชื่อมต่อในโปรเซส (better-sqlite3 WAL · secure_delete=ON)")}
                  </text>

                  <line x1="860" y1="338" x2="860" y2="484" stroke={MONO.ink2} strokeWidth="1.6" markerStart="url(#docArrMono)" markerEnd="url(#docArrMono)" />
                  <text x="720" y="456" fontSize="9.5" fontWeight="700" fill={MONO.ink2}>Local SSE + Reply API</text>

                  <rect x="20" y="382" width="670" height="82" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="402" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>
                    {tx("TIER 4 · ACID PERSISTENCE & ENCRYPTED OFF-HOST BACKUP", "ชั้นที่ 4 · ฐานข้อมูล ACID และคลังสำรองข้อมูลเข้ารหัสนอกเครื่องหลัก")}
                  </text>

                  <rect x="36" y="412" width="215" height="40" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="143" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{tx("SQLite 3 WAL Primary", "ฐานข้อมูลหลัก SQLite 3 WAL")}</text>
                  <text x="143" y="443" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("Users · Courses · Sessions · Audits", "ผู้ใช้ · วิชา · เซสชัน · แผนเรียน")}</text>

                  <line x1="251" y1="432" x2="297" y2="432" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />
                  <text x="274" y="424" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={MONO.ink2}>AES-256</text>

                  <rect x="300" y="412" width="180" height="40" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="390" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{tx("Encrypted NAS Vault", "คลังสำรอง NAS เข้ารหัส")}</text>
                  <text x="390" y="443" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("Off-NAS Key · D+6 Prune", "คีย์นอก NAS · ลบชุดเก่า D+6")}</text>

                  <rect x="494" y="412" width="182" height="40" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="585" y="429" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{tx("Deletion Journal", "บันทึกการลบ (Journal)")}</text>
                  <text x="585" y="443" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("SHA-256 UUID Replay Log", "แฮช UUID สำหรับเล่นซ้ำ")}</text>

                  <line x1="143" y1="486" x2="143" y2="454" stroke={MONO.accent} strokeWidth="1.6" markerEnd="url(#docArrAccent)" />
                  <text x="154" y="476" fontSize="9.5" fontWeight="700" fill={MONO.accent}>
                    {tx("Verified SQLite Content Ingest (via Tailscale SSH)", "นำเข้าเนื้อหาที่ผ่านตรวจแล้ว (ผ่าน Tailscale SSH)")}
                  </text>

                  <rect x="20" y="488" width="940" height="114" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="34" y="508" fontSize="10.5" fontWeight="800" fill={MONO.ink2}>
                    {tx("TIER 5 & 6 · ISOLATED OFFLINE COMPUTE & SUPPORT SIDECARS (Zero Public Exposure)", "ชั้นที่ 5 และ 6 · โหนดประมวลผลออฟไลน์และตัวช่วยซัพพอร์ต (ไม่เปิดสู่สาธารณะ)")}
                  </text>

                  <rect x="36" y="520" width="210" height="68" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="141" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{tx("GPU Transcription Node", "โหนดถอดเสียง GPU")}</text>
                  <text x="141" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>Dual-GPU (56 GB VRAM)</text>
                  <text x="141" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("2-Pass Whisper · 20s Chunks", "Whisper 2 รอบ · ช่วงละ 20 วิ")}</text>

                  <line x1="246" y1="554" x2="282" y2="554" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />

                  <rect x="285" y="520" width="235" height="68" fill={MONO.bg} stroke={MONO.accent} strokeWidth="1.2" />
                  <text x="402" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.accent}>{tx("Local Qwen 4 35B-A3B Node", "โหนด Qwen 4 35B-A3B ภายใน")}</text>
                  <text x="402" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>llama-server :9095 · -np 2 (~95 tok/s)</text>
                  <text x="402" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("Editorial + Skeptic QA + Quiz Gen", "สรุปบทเรียน + ตรวจทาน + ออกข้อสอบ")}</text>

                  <line x1="520" y1="554" x2="556" y2="554" stroke={MONO.ink2} strokeWidth="1.6" markerEnd="url(#docArrMono)" />

                  <rect x="559" y="520" width="180" height="68" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="649" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{tx("Deterministic Gates", "ด่านตรวจเชิงกำหนด")}</text>
                  <text x="649" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>ground_audit.py · SHA-256</text>
                  <text x="649" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("PRIVATE_TABLES Authorizer", "ตัวกั้นตาราง PRIVATE_TABLES")}</text>

                  <rect x="756" y="520" width="188" height="68" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                  <text x="850" y="540" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{tx("2-Lane LINE Sidecars", "ซัพพอร์ต LINE 2 เลน")}</text>
                  <text x="850" y="556" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("L1 Triage + L2 Engineer", "เลน 1 คัดกรอง + เลน 2 แก้โค้ด")}</text>
                  <text x="850" y="571" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("Full-Suite Deploy Gate", "ผ่านเทสต์ทั้งหมดก่อนปล่อยรุ่น")}</text>
                </svg>
                <p className="docs-diagram-caption">
                  {tx(
                    "Figure 2.1 — Six-tier Termtrail system architecture with trust boundaries and loopback origin isolation.",
                    "ภาพ 2.1 — สถาปัตยกรรมระบบ Termtrail แบบ 6 ชั้น พร้อมขอบเขตความเชื่อถือและการแยกต้นทางบน Loopback",
                  )}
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
                <h2>{tx("Network Topology and Zero-Trust Access", "โครงข่ายและการเข้าถึงแบบ Zero-Trust")}</h2>
              </div>

              <p>
                {tx(
                  "The edge router opens zero inbound ports to the public internet. In production, the Express server aborts startup if HOST is not a loopback address (127.0.0.1 or ::1). Admin SSH and content ingest use an end-to-end encrypted Tailscale WireGuard mesh.",
                  "เราเตอร์ขาเข้าไม่เปิดพอร์ตใดๆ สู่สาธารณะ ในโหมด Production เซิร์ฟเวอร์ Express จะหยุดเริ่มทำงานทันทีหาก HOST ไม่ใช่ที่อยู่ Loopback (127.0.0.1 หรือ ::1) การเชื่อมต่อ SSH ของผู้ดูแลและการนำเข้าเนื้อหาใช้เครือข่าย Tailscale WireGuard แบบเข้ารหัสต้นทางถึงปลายทาง",
                )}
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
                  <text x="106" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.ink2}>{tx("PUBLIC INTERNET", "อินเทอร์เน็ตสาธารณะ")}</text>
                  {[
                    [62, tx("Student Devices", "อุปกรณ์นักศึกษา"), "HTTPS 443 · TLS 1.3"],
                    [142, tx("Google / Apple IdP", "Google / Apple IdP"), "OAuth 2.0 · JWKS"],
                    [222, tx("LINE / Push Relays", "LINE / Push Relays"), tx("Webhook · VAPID Ping", "Webhook · VAPID เปล่า")],
                  ].map(([y, title, sub]) => (
                    <g key={String(title)}>
                      <rect x="28" y={Number(y)} width="157" height="58" fill={MONO.bg} stroke={MONO.border} strokeWidth="1" />
                      <text x="106" y={Number(y) + 22} textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>{title}</text>
                      <text x="106" y={Number(y) + 39} textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{sub}</text>
                    </g>
                  ))}

                  <rect x="234" y="18" width="175" height="296" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="321" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.ink2}>{tx("EDGE PERIMETER", "ขอบเครือข่าย EDGE")}</text>
                  <rect x="248" y="86" width="147" height="156" fill={MONO.bg} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="321" y="114" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={MONO.ink}>Cloudflare Edge</text>
                  <text x="321" y="136" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>termtrail.com DNS</text>
                  <text x="321" y="154" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("TLS 1.3 Termination", "ถอดรหัส TLS 1.3")}</text>
                  <text x="321" y="172" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("DDoS + WAF Rules", "ป้องกัน DDoS + WAF")}</text>
                  <text x="321" y="190" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("Immutable Asset CDN", "แคชไฟล์สถิต CDN")}</text>
                  <text x="321" y="210" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={MONO.accent}>{tx("Origin IP Hidden", "ซ่อน IP เครื่องต้นทาง")}</text>

                  <line x1="199" y1="164" x2="245" y2="164" stroke={MONO.accent} strokeWidth="1.8" markerStart="url(#netArrAccent)" markerEnd="url(#netArrAccent)" />
                  <text x="222" y="154" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={MONO.accent}>443</text>

                  <rect x="424" y="18" width="38" height="296" fill={MONO.surface2} stroke={MONO.ink} strokeWidth="1.4" />
                  <text x="443" y="166" textAnchor="middle" fontSize="9.5" fontWeight="800" fill={MONO.ink} transform="rotate(-90 443 166)">
                    {tx("FIREWALL · 0 INBOUND PORTS OPEN", "ไฟร์วอลล์ · ไม่เปิดพอร์ตขาเข้า (0 พอร์ต)")}
                  </text>

                  <line x1="498" y1="120" x2="398" y2="120" stroke={MONO.accent} strokeWidth="2.2" markerEnd="url(#netArrAccent)" />
                  <text x="448" y="106" textAnchor="middle" fontSize="8.5" fontWeight="800" fill={MONO.accent}>{tx("Outbound QUIC", "QUIC ขาออก")}</text>

                  <rect x="480" y="18" width="222" height="296" fill={MONO.accentSoft} stroke={MONO.accent} strokeWidth="1.5" />
                  <text x="591" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.accent}>{tx("PRODUCTION ORIGIN HOST", "โหนดต้นทางหลัก (ORIGIN)")}</text>

                  <rect x="498" y="88" width="186" height="58" fill={MONO.bg} stroke={MONO.accentBorder} strokeWidth="1.2" />
                  <text x="591" y="110" textAnchor="middle" fontSize="11" fontWeight="700" fill={MONO.ink}>cloudflared Daemon</text>
                  <text x="591" y="128" textAnchor="middle" fontSize="9.5" fill={MONO.ink3}>{tx("Outbound Tunnel Connector", "ตัวเชื่อมอุโมงค์ขาออก")}</text>

                  <line x1="591" y1="146" x2="591" y2="180" stroke={MONO.accent} strokeWidth="1.8" markerStart="url(#netArrAccent)" markerEnd="url(#netArrAccent)" />
                  <text x="640" y="167" fontSize="9" fontWeight="700" fill={MONO.accent}>127.0.0.1:3300</text>

                  <rect x="498" y="182" width="186" height="112" fill={MONO.bg} stroke={MONO.accent} strokeWidth="1.2" />
                  <text x="591" y="205" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={MONO.ink}>Node.js 24 + SQLite</text>
                  <text x="591" y="224" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("Loopback-Only Bind Guard", "ผูกเฉพาะ Loopback เท่านั้น")}</text>
                  <text x="591" y="242" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("trust proxy = 1 · HSTS 1yr", "trust proxy = 1 · HSTS 1 ปี")}</text>
                  <text x="591" y="260" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("Localhost SSE Support Bus", "ระบบ SSE ซัพพอร์ตภายใน")}</text>
                  <text x="591" y="278" textAnchor="middle" fontSize="9.5" fill={MONO.ink2}>{tx("chmod 600 Secrets Vault", "ไฟล์ความลับ chmod 600")}</text>

                  <rect x="742" y="18" width="224" height="296" fill={MONO.surface} stroke={MONO.border} strokeWidth="1.2" />
                  <text x="854" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill={MONO.ink2}>{tx("WIREGUARD MESH & LAN", "เครือข่าย WIREGUARD และ LAN")}</text>

                  {[
                    [64, tx("Local AI Control Node", "โหนดควบคุมและ AI ภายใน"), "Qwen 4 35B :9095 (127.0.0.1)", tx("SSH Deploy & Ingest Only", "เฉพาะ SSH ปล่อยรุ่นและนำเข้า")],
                    [148, tx("GPU Worker Node", "โหนดถอดเสียง GPU"), "Dual-GPU Whisper · SMB/SSH", tx("Zero Student PII Access", "ไม่เข้าถึงข้อมูล PII นักศึกษา")],
                    [232, tx("Backup NAS Vault (LAN)", "คลังสำรอง NAS (LAN)"), tx("AES-256 DMG · No Key on NAS", "DMG AES-256 · ไม่มีคีย์บน NAS"), tx("D+6 Prune + Deletion Journal", "ลบชุดเก่า D+6 + Deletion Journal")],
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
                  {tx(
                    "Figure 3.1 — Zero-trust network topology with zero open inbound router ports and WireGuard mesh isolation.",
                    "ภาพ 3.1 — โครงสร้างเครือข่าย Zero-Trust ที่ไม่เปิดพอร์ตขาเข้าบนเราเตอร์ และแยกทราฟฟิกภายในด้วย WireGuard",
                  )}
                </p>
              </div>

              <h3>{tx("3.1 Ports, Protocols, and Access Controls", "3.1 ตารางพอร์ต โปรโตคอล และขอบเขตความปลอดภัย")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Network Path", "เส้นทางเครือข่าย")}</th>
                      <th>{tx("Protocol and Port", "โปรโตคอลและพอร์ต")}</th>
                      <th>{tx("Exposure", "การเปิดเผย")}</th>
                      <th>{tx("Authentication and Encryption", "การยืนยันตัวตนและการเข้ารหัส")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Client to Cloudflare Edge", "อุปกรณ์ผู้ใช้ → Cloudflare Edge")}</td>
                      <td>HTTPS / HTTP/3 (<code>443/tcp,udp</code>)</td>
                      <td>{tx("Public Anycast", "สาธารณะ (Anycast)")}</td>
                      <td>{tx("TLS 1.3, 1-year HSTS, Cloudflare WAF, and DDoS filters.", "TLS 1.3, HSTS 1 ปี, Cloudflare WAF และระบบกัน DDoS")}</td>
                    </tr>
                    <tr>
                      <td>{tx("Origin to Cloudflare Edge", "โหนดต้นทาง → Cloudflare Edge")}</td>
                      <td>{tx("Outbound QUIC / TLS", "ขาออก QUIC / TLS")} (<code>7844/udp,tcp</code>)</td>
                      <td>{tx("Outbound only", "เชื่อมต่อขาออกเท่านั้น")}</td>
                      <td>
                        {isTh ? (
                          <>รหัสรับรองอุโมงค์ <code>cloudflared</code> + mTLS และไม่เปิดพอร์ตขาเข้า (<code>0</code> พอร์ต)</>
                        ) : (
                          <><code>cloudflared</code> tunnel credentials and mTLS. Zero open inbound ports.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td><code>cloudflared</code> → Express Origin</td>
                      <td>HTTP on <code>127.0.0.1:3300</code></td>
                      <td>{tx("Host loopback only", "เฉพาะ Loopback ภายในเครื่อง")}</td>
                      <td>
                        {isTh ? (
                          <>แยกด้วย Loopback ของระบบปฏิบัติการ และหยุดเริ่มทำงานหาก <code>HOST</code> ไม่ใช่ Loopback ในโหมด Production</>
                        ) : (
                          <>OS loopback isolation. Startup aborts if <code>HOST</code> is not loopback in production.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Origin to LINE Support Sidecars", "โหนดต้นทาง → LINE Support Sidecars")}</td>
                      <td>SSE on <code>127.0.0.1:3300</code></td>
                      <td>{tx("Host loopback only", "เฉพาะ Loopback ภายในเครื่อง")}</td>
                      <td>
                        {isTh ? (
                          <>ตรวจ Bearer Token ด้วย SHA-256 และ <code>crypto.timingSafeEqual()</code></>
                        ) : (
                          <>Bearer token verified with SHA-256 and <code>crypto.timingSafeEqual()</code>.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("AI Control Node to Origin", "โหนด AI → โหนดต้นทาง")}</td>
                      <td>SSH / WireGuard (<code>41641/udp</code>)</td>
                      <td>{tx("Private Tailnet ACL", "เฉพาะ Tailnet ส่วนตัว")}</td>
                      <td>{tx("Ed25519 SSH keys and end-to-end WireGuard encryption.", "กุญแจ SSH Ed25519 และการเข้ารหัส WireGuard ต้นทางถึงปลายทาง")}</td>
                    </tr>
                    <tr>
                      <td>{tx("Local Qwen 4 35B Server", "เซิร์ฟเวอร์ Qwen 4 35B ภายใน")}</td>
                      <td>HTTP on <code>127.0.0.1:9095</code></td>
                      <td>{tx("AI node loopback", "เฉพาะ Loopback โหนด AI")}</td>
                      <td>{tx("Loopback only. Local Python workers call this port directly.", "ผูกเฉพาะ Loopback เรียกใช้โดย Python Worker ในเครื่องเท่านั้น")}</td>
                    </tr>
                    <tr>
                      <td>{tx("Origin to Backup NAS", "โหนดต้นทาง → คลังสำรอง NAS")}</td>
                      <td>{tx("Private LAN SMB / SSH", "LAN ส่วนตัว SMB / SSH")}</td>
                      <td>{tx("Isolated local VLAN", "VLAN ภายในแยกส่วน")}</td>
                      <td>{tx("Client-side AES-256 encrypted DMG. The NAS never stores the passphrase.", "ไฟล์ DMG เข้ารหัส AES-256 จากฝั่งต้นทาง โดย NAS ไม่เก็บรหัสผ่านถอดรหัส")}</td>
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
                <h2>{tx("Compute Nodes, Services, and Fault Isolation", "โหนดประมวลผล เซอร์วิส และการแยกความเสียหาย")}</h2>
              </div>

              <p>
                {tx(
                  "Termtrail separates workloads across four physical nodes. Batch GPU transcription, local 35B LLM inference, and backup encryption cannot reduce student API performance.",
                  "Termtrail แยกภาระงานออกเป็น 4 โหนดทางกายภาพ เพื่อไม่ให้งานถอดเสียงด้วย GPU การรันโมเดล LLM 35B หรือการเข้ารหัสไฟล์สำรอง กระทบความเร็วตอบสนองของ API นักศึกษา",
                )}
              </p>

              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Node Role", "บทบาทโหนด")}</th>
                      <th>{tx("Hardware Profile", "สเปกฮาร์ดแวร์")}</th>
                      <th>{tx("Managed Services", "เซอร์วิสที่ทำงาน")}</th>
                      <th>{tx("Data Access Scope", "ขอบเขตการเข้าถึงข้อมูล")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>{tx("Production Origin Node", "โหนดต้นทางหลัก (Production Origin)")}</strong></td>
                      <td>{tx("Dedicated Apple Silicon desktop server with UPS and NVMe SSD.", "เซิร์ฟเวอร์ Apple Silicon เปิดตลอด 24 ชม. พร้อมเครื่องสำรองไฟ UPS และ NVMe SSD")}</td>
                      <td>
                        <code>launchd</code>: Node.js 24 origin (<code>:3300</code>), <code>cloudflared</code>,
                        <code>watchdog.sh</code> (60s), <code>nas-backup.sh</code>, <code>nas-journal.sh</code> (5m)
                      </td>
                      <td>
                        {isTh ? (
                          <>ฐานข้อมูล SQLite WAL สด, ไฟล์ความลับ <code>chmod 600</code> และไฟล์หน้าเว็บสถิต</>
                        ) : (
                          <>Live SQLite WAL database, <code>chmod 600</code> secrets file, static client assets.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td><strong>{tx("Local AI Control Node", "โหนดควบคุมและประมวลผล AI ภายใน")}</strong></td>
                      <td>{tx("Apple Silicon workstation with 128 GB unified memory and Metal GPU.", "เวิร์กสเตชัน Apple Silicon หน่วยความจำรวม 128 GB พร้อม Metal GPU")}</td>
                      <td>
                        <code>llama-server</code> (<code>127.0.0.1:9095</code>, <code>Qwen 4 35B-A3B Q8_0</code>, <code>-np 2</code>),
                        {tx(" summary and quiz workers, 2-lane LINE sidecars.", " ตัวสรุปเลกเชอร์และสร้างข้อสอบ, LINE Support 2 เลน")}
                      </td>
                      <td>{tx("Public lecture corpus and support events. No direct origin database writes without release gates.", "คลังคำบรรยายสาธารณะและเหตุการณ์ซัพพอร์ต ไม่เขียนฐานข้อมูลหลักตรงโดยไม่ผ่านด่านตรวจ")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("GPU Transcription Node", "โหนดถอดเสียงด้วย GPU")}</strong></td>
                      <td>
                        {isTh ? (
                          <>โหนด Dual-GPU (<code>56 GB</code> VRAM รวม: 32 GB + 24 GB · <code>96 GB</code> DDR5 RAM)</>
                        ) : (
                          <>Dual-GPU compute host (<code>56 GB</code> total VRAM: 32 GB + 24 GB; <code>96 GB</code> DDR5 RAM).</>
                        )}
                      </td>
                      <td>
                        <code>gpu_arbiter</code>, Dual-Pass Whisper Thai ASR (<code>.worker-claim</code>), FFmpeg
                      </td>
                      <td>
                        {isTh ? (
                          <>ไฟล์เสียงและวิดีโอคำบรรยายสาธารณะเท่านั้น <strong>ไม่มีข้อมูลส่วนบุคคล (PII) ของนักศึกษา</strong></>
                        ) : (
                          <>Public lecture audio and video only. <strong>Zero student PII.</strong></>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td><strong>{tx("Encrypted Backup Vault", "คลังสำรองข้อมูลเข้ารหัส (NAS)")}</strong></td>
                      <td>{tx("Dedicated RAID storage appliance on an isolated private LAN.", "อุปกรณ์จัดเก็บข้อมูล RAID บนเครือข่าย LAN ส่วนตัวแบบแยกส่วน")}</td>
                      <td>{tx("SMB/NFS share for AES-256 encrypted DMGs and the hashed Deletion Journal.", "แชร์ SMB/NFS เก็บไฟล์ DMG เข้ารหัส AES-256 และ Deletion Journal แบบแฮช")}</td>
                      <td>{tx("Ciphertext only. The NAS never holds decryption keys.", "เก็บเฉพาะข้อมูลที่เข้ารหัสแล้วเท่านั้น ไม่มีรหัสผ่านสำหรับถอดรหัสบน NAS")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("4.1 Failure Isolation Behavior", "4.1 พฤติกรรมการแยกความเสียหายเมื่อโหนดขัดข้อง")}</h3>
              <ul>
                <li>
                  <strong>{tx("GPU Transcription Node offline:", "โหนดถอดเสียง GPU หยุดทำงาน:")}</strong>{" "}
                  {tx(
                    "Student API, login, summaries, and quizzes keep running normally. Audio jobs wait safely in queue until a worker claims them.",
                    "แอปหลัก การเข้าสู่ระบบ สรุปคำบรรยาย และข้อสอบยังทำงานได้ตามปกติ เฉพาะคิวถอดเสียงใหม่จะรอในคิวอย่างปลอดภัย",
                  )}
                </li>
                <li>
                  <strong>{tx("Local AI Control Node offline:", "โหนด AI ภายในหยุดทำงาน:")}</strong>{" "}
                  {tx(
                    "Student API and published content keep running normally. The origin node continues to receive and store LINE webhooks.",
                    "แอปหลักและเนื้อหาที่เผยแพร่แล้วยังใช้งานได้ตามปกติ โหนดหลักยังรับและบันทึก LINE Webhook ต่อเนื่อง",
                  )}
                </li>
                <li>
                  <strong>{tx("Backup NAS offline:", "คลังสำรอง NAS ขาดการเชื่อมต่อ:")}</strong>{" "}
                  {tx(
                    "The watchdog alerts operators. The origin node stores Deletion Journal entries locally and syncs them when the NAS returns.",
                    "ระบบ Watchdog แจ้งเตือนผู้ดูแลทันที และโหนดหลักจะเก็บบันทึก Deletion Journal ไว้ในเครื่องก่อนแล้วซิงก์อัตโนมัติเมื่อ NAS กลับมา",
                  )}
                </li>
                <li>
                  <strong>{tx("Cloudflare PoP outage:", "จุดเชื่อมต่อ Cloudflare ขัดข้อง:")}</strong>{" "}
                  {tx(
                    "cloudflared maintains redundant QUIC tunnels and switches to healthy regional edge nodes automatically.",
                    "cloudflared เปิดอุโมงค์ QUIC สำรองหลายเส้นทางและสลับไปยังโหนด Edge ที่ปกติในภูมิภาคโดยอัตโนมัติ",
                  )}
                </li>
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
                <h2>{tx("Identity, Authentication, and Session Lifecycle", "การยืนยันตัวตนและวงจรเซสชัน")}</h2>
              </div>

              <p>
                {tx(
                  "Termtrail does not store passwords. The server uses Google OAuth 2.0 and Sign in with Apple for user authentication. The database stores only an internal account UUID, a verified email address, and the provider subject ID. It does not store passwords or profile images.",
                  "Termtrail ไม่จัดเก็บรหัสผ่าน เซิร์ฟเวอร์ใช้ Google OAuth 2.0 และ Sign in with Apple เพื่อยืนยันตัวตน ฐานข้อมูลเก็บเพียง UUID บัญชีภายใน อีเมลที่ยืนยันแล้ว และรหัสผู้ใช้จากผู้ให้บริการ โดยไม่เก็บรหัสผ่านหรือรูปโปรไฟล์",
                )}
              </p>

              <h3>{tx("5.1 Cryptographic Controls and Session Rules", "5.1 มาตรการเข้ารหัสและกฎของเซสชัน")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Component", "องค์ประกอบ")}</th>
                      <th>{tx("Source Module", "โมดูลซอร์สโค้ด")}</th>
                      <th>{tx("Specification", "ข้อกำหนดทางเทคนิค")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Session Store", "ที่เก็บเซสชัน")}</td>
                      <td><code>server/src/sessionStore.ts</code></td>
                      <td>
                        {isTh ? (
                          <><code>SqliteSessionStore</code> เก็บเซสชันใน SQLite WAL ตั้งค่าคุกกี้ <code>HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000</code> (30 วัน) และลงนาม HMAC ด้วย <code>SESSION_SECRET</code> 256 บิต</>
                        ) : (
                          <><code>SqliteSessionStore</code> stores sessions in WAL SQLite. Cookies set <code>HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000</code> (30 days) and use a 256-bit <code>SESSION_SECRET</code> HMAC.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Stateless OAuth state", "OAuth state แบบไร้สถานะ")}</td>
                      <td><code>server/src/appleSignIn.ts</code></td>
                      <td>
                        {isTh ? (
                          <>ลงนาม <code>{`{ kind, challenge, iat, exp }`}</code> ด้วย HMAC-SHA256 อายุ 10 นาที ป้องกัน CSRF และ Login Fixation ระหว่าง Callback แบบข้ามโดเมน <code>POST form_post</code> ของ Apple</>
                        ) : (
                          <>Signs <code>{`{ kind, challenge, iat, exp }`}</code> with HMAC-SHA256 for 10 minutes. Stops CSRF and login fixation during cross-site Apple <code>POST form_post</code> callbacks.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Apple ID Token", "การตรวจ Apple ID Token")}</td>
                      <td><code>server/src/appleId.ts</code></td>
                      <td>
                        {isTh ? (
                          <>ตรวจลายเซ็น RS256 JWT กับ Apple JWKS (<code>https://appleid.apple.com/auth/keys</code>) พร้อมตรวจ <code>iss</code>, <code>aud</code> และ <code>exp</code></>
                        ) : (
                          <>Verifies RS256 JWT signatures against cached Apple JWKS (<code>https://appleid.apple.com/auth/keys</code>). Checks exact <code>iss</code>, <code>aud</code>, and <code>exp</code> claims.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Native App Redeem", "การแลกโค้ดบนแอปมือถือ")}</td>
                      <td><code>server/src/appSignIn.ts</code></td>
                      <td>
                        {isTh ? (
                          <>แอป Capacitor เปิดเบราว์เซอร์ระบบเพื่อล็อกอิน แล้วรับรหัสใช้ครั้งเดียวอายุ 60 วินาทีที่ผูกกับ Challenge จากไคลเอนต์ เพื่อแลกคุกกี้ที่ <code>POST /api/auth/app/redeem</code></>
                        ) : (
                          <>Capacitor apps open a system browser session. The server returns a single-use 60-second code bound to a client challenge. The app exchanges this code at <code>POST /api/auth/app/redeem</code>.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Constant-Time Compare", "การเทียบค่าแบบเวลาคงที่")}</td>
                      <td><code>server/src/auth.ts</code>, <code>line.ts</code></td>
                      <td>
                        {isTh ? (
                          <>แฮชทั้งสองฝั่งด้วย SHA-256 แล้วเทียบด้วย <code>crypto.timingSafeEqual()</code> เพื่อป้องกัน Timing Attack</>
                        ) : (
                          <>Hashes both inputs with SHA-256 and compares digests with <code>crypto.timingSafeEqual()</code>.</>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("5.2 Challenge-Bound Session Redemption Exchange", "5.2 ตัวอย่างโปรโตคอลแลกรหัสเข้าสู่ระบบแบบผูก Challenge")}</h3>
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
                <h2>{tx("PII Protection, Classification, and Retention", "การคุ้มครอง PII การจำแนกข้อมูล และระยะเวลาจัดเก็บ")}</h2>
              </div>

              <p>
                {tx(
                  "This chapter defines data tiers, PII fields, non-collection rules, external provider limits, and retention periods under Thailand PDPA B.E. 2562. Automated tests in server/test/ verify these rules before each deployment.",
                  "บทนี้กำหนดชั้นความลับของข้อมูล รายการข้อมูลส่วนบุคคล (PII) กฎการไม่เก็บข้อมูลเกินจำเป็น ขอบเขตการส่งต่อให้ผู้ให้บริการภายนอก และระยะเวลาจัดเก็บตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) โดยชุดทดสอบใน server/test/ จะตรวจยืนยันกฎเหล่านี้ก่อนปล่อยรุ่นทุกครั้ง",
                )}
              </p>

              <div className="docs-callout">
                <strong>{tx("Non-Collection Rules (Verified by Static Build Tests)", "กฎการไม่จัดเก็บข้อมูลส่วนบุคคลเกินจำเป็น (ตรวจอัตโนมัติใน CI)")}</strong>
                <p>
                  {isTh ? (
                    <>Termtrail ไม่จัดเก็บหรือบันทึกรหัสผ่าน เลขบัตรประชาชน รหัสนักศึกษา ชื่อ-นามสกุลจริง รูปโปรไฟล์ เบอร์โทรศัพท์ ที่อยู่ ประวัติพิกัด GPS หรือรหัสโฆษณา ชุดทดสอบแบบ Static จะสแกนทุกไฟล์ใน <code>client/src/</code> และทำให้การ Build ไม่ผ่านทันทีหากมีการนำตัวแปรรูปโปรไฟล์หรือชื่อแสดงผลเข้ามาใช้</>
                  ) : (
                    <>Termtrail does not collect, store, or log passwords, Thai National IDs, student ID numbers, legal names, profile images, phone numbers, home addresses, GPS history, or ad IDs. Static tests scan every file in <code>client/src/</code> and fail the build if restricted profile-image or display-name identifiers appear.</>
                  )}
                </p>
              </div>

              <h3>{tx("6.1 Data Classification and PII Inventory", "6.1 การจำแนกชั้นข้อมูลและรายการ PII")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Tier", "ระดับชั้น")}</th>
                      <th>{tx("Data Class and Tables", "ประเภทข้อมูลและตาราง")}</th>
                      <th>{tx("Stored Fields", "ฟิลด์ที่จัดเก็บจริง")}</th>
                      <th>{tx("Access and Protection", "การควบคุมและคุ้มครอง")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>{tx("Tier 3 · Direct PII", "ชั้น 3 · PII โดยตรง")}</strong></td>
                      <td>{tx("Account Identity", "ข้อมูลตัวตนบัญชี")} (<code>users</code>, <code>user_identities</code>)</td>
                      <td>
                        {isTh ? (
                          <>UUID ภายใน, อีเมลที่ยืนยันแล้ว (หรือ Apple Private Relay), รหัส <code>sub</code> จากผู้ให้บริการ และเวลาให้ความยินยอม</>
                        ) : (
                          <>Internal UUID, verified email (or Apple Private Relay), provider <code>sub</code>, consent timestamps.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>SQLite WAL บน Loopback, ลบแบบ <code>ON DELETE CASCADE</code>, <code>PRAGMA secure_delete = ON</code> และสำรองแบบเข้ารหัส AES-256</>
                        ) : (
                          <>Loopback SQLite WAL, <code>ON DELETE CASCADE</code>, <code>PRAGMA secure_delete = ON</code>, AES-256 backups.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td><strong>{tx("Tier 2 · Study State", "ชั้น 2 · ข้อมูลการเรียน")}</strong></td>
                      <td>{tx("Student Records", "แผนการเรียนและโน้ต")} (<code>enrollments</code>, <code>passed_courses</code>, <code>study_plan_*</code>, <code>lecture_annotations</code>, <code>quiz_attempts</code>)</td>
                      <td>{tx("Selected major, entry year, course codes, private notes, sketch pages, quiz history.", "สาขาวิชา ปีที่เข้าศึกษา รหัสวิชา โน้ตส่วนตัว หน้าสเกตช์ และประวัติการทำข้อสอบ")}</td>
                      <td>
                        {isTh ? (
                          <>เข้าถึงได้เฉพาะ <code>user_id</code> ที่ล็อกอิน รองรับการส่งออก JSON 1 คลิก และลบบัญชีพร้อมล้างเครื่องด้วย <code>forgetThisDevice()</code></>
                        ) : (
                          <>Scoped to authenticated <code>user_id</code>. Supports 1-click JSON export and 1-click cascade delete with <code>forgetThisDevice()</code>.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td><strong>{tx("Tier 2 · Auth Tokens", "ชั้น 2 · โทเคนและเซสชัน")}</strong></td>
                      <td>{tx("Sessions, Push, and Calendar", "เซสชัน แจ้งเตือน และปฏิทิน")} (<code>sessions</code>, <code>push_subscriptions</code>, <code>calendar_feeds</code>)</td>
                      <td>
                        {isTh ? (
                          <>ข้อมูลเซสชันที่ลงนาม กุญแจปลายทาง WebPush และโทเคนปฏิทิน <code>.ics</code> ที่เพิกถอนได้</>
                        ) : (
                          <>Signed session record, WebPush endpoint keys, revocable <code>.ics</code> capability token.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <><code>HttpOnly; Secure; SameSite=Lax</code> ไม่ส่งข้อความแจ้งเตือนผ่าน Push Relay และลบทิ้งตาม Cascade</>
                        ) : (
                          <><code>HttpOnly; Secure; SameSite=Lax</code>. Push relays receive zero text. Tokens delete on cascade.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td><strong>{tx("Tier 1 · Support Data", "ชั้น 1 · ข้อมูลซัพพอร์ต")}</strong></td>
                      <td>{tx("LINE Support and Diagnostics", "แชตซัพพอร์ต LINE และวินิจฉัยระบบ")} (<code>line_support_contacts</code>, <code>site_stats</code>)</td>
                      <td>
                        {isTh ? (
                          <>รหัส <code>userId</code> แบบทึบของ LINE ข้อความแจ้งปัญหา และสถิติความหน่วง/5xx แบบไม่ระบุตัวตน</>
                        ) : (
                          <>LINE opaque <code>userId</code>, inbound chat text, anonymized route latency and 5xx counts.</>
                        )}
                      </td>
                      <td>{tx("HMAC-verified webhook ingest. Separate from student academic accounts.", "รับข้อมูลผ่าน Webhook ที่ตรวจ HMAC และแยกออกจากบัญชีการเรียนของนักศึกษา")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("Tier 0 · Public Catalog", "ชั้น 0 · ข้อมูลหลักสูตรสาธารณะ")}</strong></td>
                      <td>{tx("Curriculum and Lectures", "หลักสูตรและสรุปคำบรรยาย")} (<code>programmes</code>, <code>courses</code>, <code>lecture_summaries</code>, <code>lecture_quizzes</code>)</td>
                      <td>{tx("Public course schedules, degree rules, verified lecture summaries, practice MCQs.", "ตารางเรียนสาธารณะ โครงสร้างหลักสูตร สรุปคำบรรยายที่ตรวจสอบแล้ว และคลังข้อสอบฝึกหัด")}</td>
                      <td>
                        {isTh ? (
                          <>ไม่มีข้อมูล PII ของนักศึกษา และใช้ตัวตรวจสิทธิ์ SQLite <code>PRIVATE_TABLES</code> กันตารางถอดเสียงดิบ</>
                        ) : (
                          <>Contains zero student PII. SQLite <code>PRIVATE_TABLES</code> authorizer blocks raw transcript access.</>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("6.2 Storage Duration and Deletion Schedule", "6.2 ระยะเวลาจัดเก็บและกำหนดการลบข้อมูลอัตโนมัติ")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Data Category", "ประเภทข้อมูล")}</th>
                      <th>{tx("Retention Duration", "ระยะเวลาจัดเก็บ")}</th>
                      <th>{tx("Deletion Mechanism", "กลไกการลบและล้างพื้นที่")}</th>
                      <th>{tx("Maximum Purge Time", "เพดานเวลาลบถาวร")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Live Account and Study Data", "บัญชีและข้อมูลการเรียนในระบบสด")}</td>
                      <td>{tx("Active until user deletes account.", "จัดเก็บจนกว่าผู้ใช้จะสั่งลบบัญชี")}</td>
                      <td>
                        {isTh ? (
                          <><code>POST {ACCOUNT_DELETE_ENDPOINT}</code> ลบด้วย <code>ON DELETE CASCADE</code> เขียนทับหน้าข้อมูลด้วยศูนย์ (<code>secure_delete = ON</code>) และล้างแคชบนเครื่องด้วย <code>forgetThisDevice()</code></>
                        ) : (
                          <><code>POST {ACCOUNT_DELETE_ENDPOINT}</code> runs <code>ON DELETE CASCADE</code>, zero-fills freed pages (<code>secure_delete = ON</code>), and runs <code>forgetThisDevice()</code>.</>
                        )}
                      </td>
                      <td><code>&lt; 1 {tx("second", "วินาที")}</code> ({tx("live DB and device", "ฐานข้อมูลสดและอุปกรณ์")})</td>
                    </tr>
                    <tr>
                      <td>{tx("User Sessions", "เซสชันการเข้าสู่ระบบ")}</td>
                      <td><code>30 {tx("days", "วัน")}</code> TTL</td>
                      <td>
                        {isTh ? (
                          <><code>SqliteSessionStore</code> ล้างแถวที่หมดอายุอัตโนมัติ และลบทันทีเมื่อออกจากระบบหรือลบบัญชี</>
                        ) : (
                          <><code>SqliteSessionStore</code> deletes expired rows automatically. Logout or account deletion removes rows immediately.</>
                        )}
                      </td>
                      <td><code>30 {tx("days", "วัน")}</code> ({tx("immediate on logout", "ทันทีเมื่อออกจากระบบ")})</td>
                    </tr>
                    <tr>
                      <td>{tx("OAuth state and Redeem Codes", "OAuth state และรหัสแลกเซสชัน")}</td>
                      <td><code>10 {tx("min", "นาที")}</code> (HMAC) · <code>60 {tx("sec", "วินาที")}</code> (redeem)</td>
                      <td>{tx("Stateless expiry or single-use atomic deletion on redemption.", "หมดอายุอัตโนมัติแบบไร้สถานะ หรือถูกทำลายทันทีหลังแลกใช้งาน 1 ครั้ง")}</td>
                      <td><code>&le; 10 {tx("minutes", "นาที")}</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Pending Push Reminders", "คิวแจ้งเตือนรอส่ง")}</td>
                      <td>{tx("Until delivery or 24 hours.", "จนกว่าจะส่งถึงอุปกรณ์ หรือสูงสุด 24 ชั่วโมง")}</td>
                      <td>
                        {isTh ? (
                          <>ต้นทางลบแถวแจ้งเตือนทันทีหลังจาก <code>POST /api/push/pending</code> ส่งข้อมูลให้ผู้ใช้แล้ว</>
                        ) : (
                          <>Origin deletes each row after <code>POST /api/push/pending</code> returns it.</>
                        )}
                      </td>
                      <td><code>&le; 24 {tx("hours", "ชั่วโมง")}</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Encrypted Off-Host Backups", "ไฟล์สำรองเข้ารหัสนอกเครื่องหลัก")}</td>
                      <td><code>6 {tx("days", "วัน")}</code> ({tx("D+6 prune", "ลบอัตโนมัติที่ D+6")})</td>
                      <td>
                        {isTh ? (
                          <>สคริปต์ <code>nas-backup.sh</code> รายคืนลบไฟล์ DMG เข้ารหัสที่เก่ากว่า 6 วัน เพื่อให้ต่ำกว่าเพดาน 14 วันตาม PDPA โดยมีระยะเผื่อ 8 วัน</>
                        ) : (
                          <>Nightly <code>nas-backup.sh</code> deletes encrypted DMGs older than 6 days. This meets the 14-day PDPA ceiling with an 8-day buffer.</>
                        )}
                      </td>
                      <td><code>&le; 14 {tx("days", "วัน")}</code> ({tx("target 6 days", "เป้าหมาย 6 วัน")})</td>
                    </tr>
                    <tr>
                      <td>{tx("Deletion Journal", "บันทึกการลบบัญชี (Deletion Journal)")}</td>
                      <td><code>14 {tx("days", "วัน")}</code> ({tx("matches backup window", "ตรงกับรอบไฟล์สำรอง")})</td>
                      <td>
                        {isTh ? (
                          <>เก็บเฉพาะ <strong>SHA-256 ของ UUID บัญชีที่ถูกลบ (ไม่มี PII)</strong> เพื่อนำไปเล่นซ้ำตอนกู้คืนระบบ ป้องกันบัญชีที่ถูกลบฟื้นคืนชีพ</>
                        ) : (
                          <>Stores <strong>SHA-256 hashed account UUIDs only (zero PII)</strong>. Restore scripts replay this journal so deleted accounts never return.</>
                        )}
                      </td>
                      <td><code>14 {tx("days", "วัน")}</code></td>
                    </tr>
                    <tr>
                      <td>{tx("SQLite Freed Pages", "พื้นที่ว่างบนดิสก์ SQLite")}</td>
                      <td>{tx("Zero-filled inline; periodic VACUUM.", "เขียนทับด้วยศูนย์ทันที และทำ VACUUM ตามรอบ")}</td>
                      <td>
                        {isTh ? (
                          <><code>PRAGMA secure_delete = ON</code> เขียนทับไบต์ที่ลบด้วยศูนย์ทันที และ <code>dbMaintenance.ts</code> รัน <code>VACUUM</code> ตามกำหนด</>
                        ) : (
                          <><code>PRAGMA secure_delete = ON</code> overwrites deleted bytes with zeroes. <code>dbMaintenance.ts</code> runs scheduled <code>VACUUM</code>.</>
                        )}
                      </td>
                      <td>{tx("Immediate zero-fill on DELETE", "เขียนทับด้วยศูนย์ทันทีเมื่อ DELETE")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("6.3 Data Sent to External Providers", "6.3 ขอบเขตข้อมูลที่ส่งออกไปยังผู้ให้บริการภายนอก")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("External Provider", "ผู้ให้บริการภายนอก")}</th>
                      <th>{tx("Data Sent", "ข้อมูลที่ส่งออก")}</th>
                      <th>{tx("Data Never Sent", "ข้อมูลที่ไม่ส่งออกเด็ดขาด")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Cloudflare (Edge CDN/WAF)</td>
                      <td>{tx("HTTPS transport metadata and TLS-terminated HTTP requests.", "เมทาดาทาการเชื่อมต่อ HTTPS และคำขอ HTTP ที่ถอดรหัส TLS ที่ Edge")}</td>
                      <td>{tx("SQLite database files, backup keys, internal worker traffic.", "ไฟล์ฐานข้อมูล SQLite รหัสผ่านสำรองข้อมูล และทราฟฟิกโหนดภายใน")}</td>
                    </tr>
                    <tr>
                      <td>Google / Apple ({tx("Identity", "ยืนยันตัวตน")})</td>
                      <td>{tx("OAuth redirect parameters and token exchange requests.", "พารามิเตอร์เปลี่ยนเส้นทาง OAuth และคำขอแลกโทเคน")}</td>
                      <td>{tx("Courses, grades, notes, quizzes, study plans.", "รายวิชา เกรด โน้ตส่วนตัว ข้อสอบ และแผนการอ่าน")}</td>
                    </tr>
                    <tr>
                      <td>APNs / FCM / Mozilla Push</td>
                      <td>
                        {isTh ? (
                          <>สัญญาณปลุก VAPID P-256 เปล่า (<code>0 ไบต์</code> ของข้อความแจ้งเตือน)</>
                        ) : (
                          <>Empty VAPID P-256 wake signal (<code>0 bytes</code> of message text).</>
                        )}
                      </td>
                      <td>{tx("Course codes, exam rooms, notification titles or bodies.", "รหัสวิชา ห้องสอบ หัวข้อ หรือข้อความแจ้งเตือนใดๆ")}</td>
                    </tr>
                    <tr>
                      <td>LINE Platform</td>
                      <td>{tx("Support replies to students who message the LINE OA.", "ข้อความตอบกลับนักศึกษาที่ทักเข้ามาทาง LINE OA")}</td>
                      <td>{tx("Termtrail user database, emails, academic history.", "ฐานข้อมูลบัญชี Termtrail อีเมล หรือประวัติการเรียน")}</td>
                    </tr>
                    <tr>
                      <td>{tx("External Font, Ad, or LLM Clouds", "คลาวด์ฟอนต์ โฆษณา หรือ LLM ภายนอก")}</td>
                      <td>
                        {isTh ? (
                          <><strong>ไม่มี (0 คำขอ)</strong> ฟอนต์ถูกฝังในแอปด้วย <code>@fontsource</code> และ AI ออฟไลน์รันในเครื่องด้วย <code>Qwen 4 35B-A3B</code></>
                        ) : (
                          <><strong>None (0 requests).</strong> The client bundles <code>@fontsource</code> fonts. Offline AI runs locally on <code>Qwen 4 35B-A3B</code>.</>
                        )}
                      </td>
                      <td>{tx("100% of student IP addresses, prompts, and transcripts.", "100% ของ IP นักศึกษา ข้อความคำสั่ง และบทถอดเสียง")}</td>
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
                <h2>{tx("Security Controls, Threat Mitigations, and Secrets", "มาตรการความปลอดภัย การลดภัยคุกคาม และความลับ")}</h2>
              </div>

              <h3>{tx("7.1 Threat Mitigations", "7.1 มาตรการรับมือภัยคุกคาม")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Threat", "ภัยคุกคาม")}</th>
                      <th>{tx("Control", "มาตรการควบคุมเชิงวิศวกรรม")}</th>
                      <th>{tx("Code Reference", "ไฟล์อ้างอิง")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Origin Exposure or HTTP Downgrade", "การเข้าถึงต้นทางโดยตรงหรือลดระดับ HTTP")}</td>
                      <td>
                        {isTh ? (
                          <>ระบบไม่ยอมบูตใน Production หาก <code>HOST</code> ไม่ใช่ Loopback ตั้ง <code>trust proxy = 1</code> เปลี่ยน HTTP เป็น HTTPS และส่ง <code>Strict-Transport-Security: max-age=31536000</code></>
                        ) : (
                          <>Production startup fails if <code>HOST</code> is not loopback. Origin sets <code>trust proxy = 1</code>, redirects HTTP to HTTPS, and sends <code>Strict-Transport-Security: max-age=31536000</code>.</>
                        )}
                      </td>
                      <td><code>server/src/transport.ts</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Push Relay Eavesdropping", "การดักอ่านข้อความบน Push Relay")}</td>
                      <td>
                        {isTh ? (
                          <>ส่งสัญญาณปลุก VAPID P-256 เปล่า แล้วให้ <code>push-sw.js</code> ดึงเนื้อหาแจ้งเตือนตรงจากต้นทางผ่าน HTTPS ที่ <code>POST /api/push/pending</code></>
                        ) : (
                          <>Origin sends an empty VAPID P-256 ping. <code>push-sw.js</code> wakes and pulls notification text directly from origin at <code>POST /api/push/pending</code>.</>
                        )}
                      </td>
                      <td><code>server/src/push.ts</code>, <code>push-sw.js</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Residual Cache on Shared Devices", "แคชตกค้างบนอุปกรณ์ที่ใช้ร่วมกัน")}</td>
                      <td>
                        {isTh ? (
                          <>การออกจากระบบ รีเซ็ต และลบบัญชีเรียกใช้ <code>forgetThisDevice()</code> เพื่อล้าง Cache Storage ทั้งหมด พร้อมตัวตัดเวลา 2 วินาทีกันแคชค้าง</>
                        ) : (
                          <>Logout, reset, and account deletion call <code>forgetThisDevice()</code>. This clears Cache Storage with a 2-second stuck-cache timeout.</>
                        )}
                      </td>
                      <td><code>server/test/offlineCopy.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Raw Transcript Exposure", "การเข้าถึงบทถอดเสียงดิบโดยไม่ได้รับอนุญาต")}</td>
                      <td>
                        {isTh ? (
                          <>ตัวตรวจสิทธิ์ SQLite ปฏิเสธการอ่านตารางใน <code>PRIVATE_TABLES</code> จากเส้นทางฝั่งนักศึกษาและสคริปต์สร้างข้อสอบ</>
                        ) : (
                          <>A SQLite authorizer blocks student and quiz queries from reading <code>PRIVATE_TABLES</code>.</>
                        )}
                      </td>
                      <td><code>server/test/privateTranscripts.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Unconsented AI Processing", "การส่งข้อมูลให้ AI โดยไม่ยินยอม")}</td>
                      <td>
                        {isTh ? (
                          <><code>aiConsent.ts</code> บังคับให้ผู้ใช้กดยินยอมรายบัญชีก่อนเปิดฟีเจอร์ AI และถอนความยินยอมได้ทุกเมื่อในการตั้งค่า</>
                        ) : (
                          <><code>aiConsent.ts</code> requires explicit per-account opt-in before AI features run. Users can revoke consent in Settings at any time.</>
                        )}
                      </td>
                      <td><code>server/src/aiConsent.ts</code></td>
                    </tr>
                    <tr>
                      <td>{tx("Physical Theft of Backup Drives", "การโจรกรรมฮาร์ดดิสก์สำรองข้อมูล")}</td>
                      <td>{tx("Origin encrypts backups with AES-256 before writing to the NAS. The passphrase never touches the NAS.", "โหนดหลักเข้ารหัสไฟล์สำรองด้วย AES-256 ก่อนส่งไป NAS โดยรหัสผ่านถอดรหัสไม่เคยถูกเก็บบน NAS")}</td>
                      <td><code>deploy/nas-backup.sh</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("7.2 Secrets Storage and Custody", "7.2 การจัดเก็บและดูแลความลับของระบบ")}</h3>
              <p>
                {isTh ? (
                  <>โหนดต้นทางหลักเก็บความลับทั้งหมดไว้ในไฟล์ Environment ภายในเครื่องที่ตั้งสิทธิ์ POSIX เป็น <code>chmod 600</code> (อ่าน/เขียนได้เฉพาะเจ้าของบัญชีระบบ) ไม่เคยบันทึกเข้า Git ไม่ส่งไปโหนด GPU และไม่คัดลอกไปยัง NAS:</>
                ) : (
                  <>The Production Origin Node stores all secrets in a local environment file with POSIX mode <code>chmod 600</code> (owner read/write only). Secrets never enter Git, GPU worker nodes, or the Backup NAS:</>
                )}
              </p>
              <ul>
                <li><code>SESSION_SECRET</code> — {tx("256-bit random key for session cookies and stateless OAuth state HMACs.", "กุญแจสุ่ม 256 บิต สำหรับลงนามคุกกี้เซสชันและ OAuth state HMAC")}</li>
                <li><code>GOOGLE_CLIENT_SECRET</code> &amp; <code>APPLE_PRIVATE_KEY</code> — {tx("OAuth 2.0 and Sign in with Apple credentials.", "ข้อมูลรับรองสำหรับ Google OAuth 2.0 และ Sign in with Apple")}</li>
                <li><code>VAPID_PUBLIC_KEY</code> &amp; <code>VAPID_PRIVATE_KEY</code> — {tx("P-256 ECDSA keypair for empty push wake pings.", "คู่กุญแจ ECDSA P-256 สำหรับยืนยันสัญญาณปลุก Push เปล่า")}</li>
                <li><code>LINE_CHANNEL_SECRET</code> &amp; <code>LINE_CHANNEL_ACCESS_TOKEN</code> — {tx("HMAC-SHA256 webhook verification and Reply API credentials.", "กุญแจตรวจลายเซ็น HMAC-SHA256 ของ Webhook และโทเคน Reply API")}</li>
                <li><code>BACKUP_DMG_PASSPHRASE</code> — {tx("Off-NAS AES-256 passphrase kept only on Origin and a sealed offline recovery sheet.", "รหัสผ่าน AES-256 ที่เก็บนอก NAS โดยอยู่เฉพาะบนเครื่องต้นทางและเอกสารกู้คืนออฟไลน์")}</li>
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
                <h2>{tx("Disaster Recovery, Backups, and RPO/RTO Runbook", "การกู้คืนระบบ แผนสำรองข้อมูล และ RPO/RTO")}</h2>
              </div>

              <p>
                {tx(
                  "The disaster recovery plan meets two goals. First, operators can restore the service on a standby node in under 30 minutes. Second, replaying the Deletion Journal prevents deleted accounts from returning when an older backup is restored.",
                  "แผนกู้คืนระบบออกแบบเพื่อ 2 เป้าหมายพร้อมกัน หนึ่งคือผู้ดูแลสามารถกู้คืนบริการบนเครื่องสำรองได้ภายในไม่ถึง 30 นาที สองคือการเล่นซ้ำ Deletion Journal ช่วยป้องกันไม่ให้บัญชีที่ถูกลบไปแล้วกลับมาอีกเมื่อกู้คืนไฟล์สำรองย้อนหลัง",
                )}
              </p>

              <h3>{tx("8.1 Recovery Objectives (RPO and RTO)", "8.1 เป้าหมายการกู้คืน (RPO และ RTO)")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Asset", "สินทรัพย์ข้อมูล")}</th>
                      <th>{tx("Backup Method and Schedule", "วิธีและรอบการสำรองข้อมูล")}</th>
                      <th>RPO</th>
                      <th>RTO ({tx("Cold Standby", "เครื่องสำรอง")})</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Primary SQLite WAL DB", "ฐานข้อมูลหลัก SQLite WAL")}</td>
                      <td>
                        {isTh ? (
                          <><code>nas-backup.sh</code> รายคืน: สำรองแบบออนไลน์, ตรวจ <code>PRAGMA quick_check</code>, เข้ารหัส DMG AES-256 ไปยัง LAN NAS และลบชุดเก่าที่ D+6</>
                        ) : (
                          <>Nightly <code>nas-backup.sh</code>: SQLite online backup, <code>PRAGMA quick_check</code>, AES-256 encrypted DMG to LAN NAS, D+6 prune.</>
                        )}
                      </td>
                      <td><code>&le; 24 {tx("hours", "ชั่วโมง")}</code></td>
                      <td><code>&lt; 30 {tx("minutes", "นาที")}</code></td>
                    </tr>
                    <tr>
                      <td>{tx("PDPA Deletion Journal", "บันทึกการลบ PDPA")}</td>
                      <td>
                        {isTh ? (
                          <><code>nas-journal.sh</code> ทำงานทุก <code>5 นาที</code> บันทึก SHA-256 ของ UUID บัญชีที่ลบ (ไม่มี PII) ไปยัง NAS</>
                        ) : (
                          <><code>nas-journal.sh</code> runs every <code>5 minutes</code>. Appends SHA-256 hashed deleted UUIDs (zero PII) to the NAS.</>
                        )}
                      </td>
                      <td><code>&le; 5 {tx("minutes", "นาที")}</code></td>
                      <td>{tx("Replayed during DB restore", "เล่นซ้ำระหว่างกู้ฐานข้อมูล")} (<code>&lt; 5 {tx("sec", "วินาที")}</code>)</td>
                    </tr>
                    <tr>
                      <td>{tx("Application Code and Migrations", "ซอร์สโค้ดและ SQL Migrations")}</td>
                      <td>
                        {isTh ? (
                          <>คลัง Git พร้อมสคริปต์ SQL Migration แบบ Idempotent และ <code>package-lock.json</code></>
                        ) : (
                          <>Immutable Git repository with versioned idempotent SQL migrations and <code>package-lock.json</code>.</>
                        )}
                      </td>
                      <td><code>0</code> ({tx("every commit", "ทุกคอมมิต")})</td>
                      <td><code>&lt; 5 {tx("min", "นาที")}</code> (<code>npm ci &amp;&amp; npm run build</code>)</td>
                    </tr>
                    <tr>
                      <td>{tx("Lecture and Quiz Corpus", "คลังคำบรรยายและข้อสอบ")}</td>
                      <td>
                        {isTh ? (
                          <>จัดเก็บซ้ำซ้อนทั้งบนโหนด AI ภายในและ NAS พร้อมไฟล์ลายเซ็น <code>approval.json</code> SHA-256</>
                        ) : (
                          <>Stored on both the Local AI Node and NAS with SHA-256 <code>approval.json</code> manifests.</>
                        )}
                      </td>
                      <td><code>0</code> ({tx("multi-node copy", "สำเนาหลายโหนด")})</td>
                      <td><code>&lt; 10 {tx("minutes", "นาที")}</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("8.2 Failure Recovery Procedures", "8.2 ขั้นตอนการกู้คืนตามลักษณะเหตุขัดข้อง")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Failure Mode", "เหตุขัดข้อง")}</th>
                      <th>{tx("Detection Signal", "สัญญาณตรวจจับ")}</th>
                      <th>{tx("Recovery Action", "แนวทางกู้คืน")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("Faulty Release", "รุ่นใหม่มีข้อผิดพลาด")}</td>
                      <td>{tx("Failed Vitest gate or non-200 response from /api/health.", "ชุดทดสอบ Vitest ไม่ผ่าน หรือ /api/health ไม่ตอบ 200")}</td>
                      <td>
                        {isTh ? (
                          <><code>deploy/update.sh</code> ยกเลิกก่อนสลับรุ่น หรือย้อนกลับไปใช้ <code>dist.prev</code> อัตโนมัติภายในไม่ถึง 5 วินาที</>
                        ) : (
                          <><code>deploy/update.sh</code> aborts before swap, or restores <code>dist.prev</code> automatically in under 5 seconds.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Process Crash or OOM", "โปรเซสล่มหรือหน่วยความจำเต็ม")}</td>
                      <td>
                        {isTh ? (
                          <><code>launchd</code> KeepAlive และสคริปต์ <code>watchdog.sh</code> ตรวจทุก 60 วินาที</>
                        ) : (
                          <><code>launchd</code> KeepAlive and 60-second <code>watchdog.sh</code> probe.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <><code>launchd</code> เริ่มโปรเซส Node.js ใหม่ทันที และ SQLite WAL กู้คืนรายการที่ Commit แล้วอย่างสมบูรณ์เมื่อเปิดไฟล์</>
                        ) : (
                          <><code>launchd</code> restarts Node.js immediately. SQLite WAL recovers committed writes atomically on open.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Total Origin Host Loss", "เครื่องหลักเสียหายทั้งหมด")}</td>
                      <td>{tx("Cloudflare tunnel disconnect alert and external health monitor.", "แจ้งเตือนอุโมงค์ Cloudflare หลุดและตัวตรวจสุขภาพภายนอก")}</td>
                      <td>
                        {isTh ? (
                          <>เตรียมเครื่องสำรอง Apple Silicon กู้ไฟล์ความลับ รันขั้นตอนในหัวข้อ 8.3 และเชื่อมต่ออุโมงค์ <code>cloudflared</code></>
                        ) : (
                          <>Prepare standby Apple Silicon node, restore secrets vault, run Section 8.3 procedure, and bind <code>cloudflared</code>.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("Credential Compromise", "ความลับหรือคีย์รั่วไหล")}</td>
                      <td>{tx("Anomalous logs or suspected secret exposure.", "พบบันทึกผิดปกติหรือสงสัยว่าคีย์รั่วไหล")}</td>
                      <td>
                        {isTh ? (
                          <>เปลี่ยนคีย์ในไฟล์ <code>chmod 600</code> แล้วรีสตาร์ตต้นทาง การเปลี่ยน <code>SESSION_SECRET</code> จะบังคับออกจากระบบทุกเซสชันทันที</>
                        ) : (
                          <>Replace keys in <code>chmod 600</code> vault and restart origin. Rotating <code>SESSION_SECRET</code> signs out all active sessions.</>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("8.3 Cold-Restore Procedure (Zero Account Resurrection)", "8.3 ขั้นตอนกู้คืนบนเครื่องสำรอง (ป้องกันบัญชีที่ถูกลบฟื้นคืนชีพ)")}</h3>
              <p>{tx("Run these steps in order on the standby host before routing public traffic:", "ดำเนินการตามลำดับด้านล่างบนเครื่องสำรองก่อนเปิดรับทราฟฟิกสาธารณะ:")}</p>
              <CodeBlock
                label={tx(
                  "Cold-Restore Runbook — Decrypt, Verify Integrity, and Replay Deletion Journal",
                  "Runbook กู้คืนระบบ — ถอดรหัส ตรวจความสมบูรณ์ และเล่นซ้ำ Deletion Journal",
                )}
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
                <h2>{tx("HTTP API Specification (Wire Contracts)", "ข้อกำหนด HTTP API (Wire Contracts)")}</h2>
              </div>

              <p>
                {tx(
                  "This chapter shows HTTP/1.1 request and response wire formats for core Termtrail endpoints. Authenticated routes require the signed HttpOnly session cookie. Calendar feeds use a capability token, and LINE webhooks use HMAC-SHA256.",
                  "บทนี้แสดงรูปแบบ HTTP/1.1 Request และ Response ของ Endpoint หลัก เส้นทางที่ต้องยืนยันตัวตนจะใช้คุกกี้เซสชัน HttpOnly ที่ลงนามแล้ว ฟีดปฏิทินใช้โทเคนเฉพาะ และ LINE Webhook ใช้ลายเซ็น HMAC-SHA256",
                )}
              </p>

              <h3>9.1 {tx("Liveness Probe", "ตรวจสถานะการทำงาน")} — <code>GET /api/health</code></h3>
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

              <h3>9.2 {tx("Session State", "ตรวจสอบสถานะเซสชัน")} — <code>GET /api/auth/me</code></h3>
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
                  label={tx("Response · Minimal Account State (No Profile Image)", "Response · ข้อมูลบัญชีขั้นต่ำ (ไม่มีรูปโปรไฟล์)")}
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

              <h3>9.3 {tx("Zero-Payload Push Pull", "ดึงแจ้งเตือนแบบ Zero-Payload")} — <code>POST /api/push/pending</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label={tx("/api/push/pending (Called by push-sw.js after empty VAPID wake)", "/api/push/pending (เรียกโดย push-sw.js หลังรับสัญญาณปลุก VAPID เปล่า)")}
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
                  label={tx("Response · Direct Origin Delivery (0 Bytes via APNs/FCM)", "Response · ส่งข้อความตรงจากต้นทาง (0 ไบต์ผ่าน APNs/FCM)")}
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

              <h3>9.4 {tx("Tokenized iCalendar Feed", "ฟีดปฏิทิน RFC 5545 แบบโทเคน")} — <code>GET /api/calendar-feed</code></h3>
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

              <h3>9.5 {tx("Grounded Lecture Summary", "สรุปคำบรรยายอ้างอิงเวลาจริง")} — <code>GET /api/lectures/summaries/:code/:no</code></h3>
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

              <h3>9.6 {tx("Adaptive Quiz Start", "เริ่มชุดข้อสอบฝึกหัด")} — <code>POST /api/lecture-quizzes/start</code></h3>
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
                  label={tx("Response · Key-Stripped Quiz Payload", "Response · ข้อสอบแบบตัดเฉลยออกฝั่งเซิร์ฟเวอร์")}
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

              <h3>9.7 {tx("LINE OA Webhook", "รับเหตุการณ์จาก LINE OA")} — <code>POST /api/line/webhook</code></h3>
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
                  label={tx("Response · Immediate 200 OK and Local SSE Push", "Response · ตอบ 200 OK ทันทีพร้อมส่ง SSE ภายใน")}
                  code={`HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{ "ok": true }

// Origin checks X-Line-Signature with crypto.timingSafeEqual,
// writes the row to line_support_contacts, and pushes an SSE
// event to the local Lane 1 Triage daemon (< 50 ms).`}
                />
              </div>

              <h3>9.8 {tx("Irreversible Account Deletion", "ลบบัญชีถาวร (PDPA)")} — <code>POST {ACCOUNT_DELETE_ENDPOINT}</code></h3>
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
                  label={tx("Response · Cascade Delete, Journal Write, and Cache Wipe", "Response · ลบแบบ Cascade บันทึก Journal และล้างแคชอุปกรณ์")}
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
                <h2>{tx("Offline Compute Pipelines and Quality Gates", "ท่อประมวลผลออฟไลน์และด่านตรวจคุณภาพ")}</h2>
              </div>

              <p>
                {tx(
                  "All speech transcription, lecture summarization, and quiz generation run on local hardware. Every output must pass lexical grounding checks, key-blind Skeptic QA, and SHA-256 approval hash checks before SQLite ingest.",
                  "งานถอดเสียง สรุปคำบรรยาย และสร้างข้อสอบทั้งหมดทำงานบนฮาร์ดแวร์ภายใน ผลลัพธ์ทุกชุดต้องผ่านการตรวจความตรงกับต้นฉบับ การตรวจข้อสอบแบบไม่เห็นเฉลย (Key-Blind Skeptic QA) และการตรวจแฮช SHA-256 ก่อนนำเข้าสู่ SQLite",
                )}
              </p>

              <h3>
                {isTh ? (
                  <>10.1 การตั้งค่าเซิร์ฟเวอร์ <code>Qwen 4 35B-A3B</code> ภายใน</>
                ) : (
                  <>10.1 Local <code>Qwen 4 35B-A3B</code> Server Configuration</>
                )}
              </h3>
              <CodeBlock
                label={tx(
                  "Local Inference Server (127.0.0.1:9095 — Apple Silicon 128 GB Unified Memory)",
                  "เซิร์ฟเวอร์ประมวลผลภายใน (127.0.0.1:9095 — Apple Silicon หน่วยความจำรวม 128 GB)",
                )}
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

              <h3>{tx("10.2 Pipeline Stages and Blocking Gates", "10.2 ขั้นตอนในท่อประมวลผลและด่านตรวจบังคับ")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Stage", "ขั้นตอน")}</th>
                      <th>{tx("Worker or Script", "เวิร์กเกอร์หรือสคริปต์")}</th>
                      <th>{tx("Transform", "การแปลงข้อมูล")}</th>
                      <th>{tx("Blocking Verification Gate", "ด่านตรวจที่บังคับผ่าน")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{tx("1. Speech-to-Text", "1. ถอดเสียงคำบรรยาย")}</td>
                      <td>GPU Dual-Pass Whisper Worker</td>
                      <td>{tx("Lecture audio to 20s timestamped Thai chunks.", "เสียงคำบรรยายเป็นช่วงข้อความภาษาไทยทุก 20 วินาทีพร้อมเวลา")}</td>
                      <td>
                        {isTh ? (
                          <>ล็อกไฟล์ <code>.worker-claim</code> แบบ Atomic กันงานซ้ำ และรอบที่ 2 แก้ช่วงที่ความมั่นใจต่ำ</>
                        ) : (
                          <>Atomic <code>.worker-claim</code> lock prevents duplicate jobs. Pass 2 fixes low-confidence segments.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("2. Grounded Summary", "2. สรุปคำบรรยายอ้างอิงเวลา")}</td>
                      <td><code>qwen4_editorial.py</code>, <code>create_approved_summary.py</code></td>
                      <td>{tx("Transcript chunks to structured Thai study guide.", "บทถอดเสียงเป็นคู่มือทบทวนภาษาไทยแบบมีโครงสร้าง")}</td>
                      <td>
                        {isTh ? (
                          <><code>ground_audit.py</code> บังคับคะแนนความตรงต้นฉบับ &ge; 0.80 เวลาตรงเป๊ะ และไม่มีคำอังกฤษหลุดปน</>
                        ) : (
                          <><code>ground_audit.py</code> requires grounding coverage &ge; 0.80, exact timestamps, and zero stray English tokens.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("3. Skeptic QA", "3. ตรวจทานอิสระ (Skeptic QA)")}</td>
                      <td>{tx("Independent Reviewer", "ผู้ตรวจทานอิสระ")} &amp; <code>approval.json</code></td>
                      <td>{tx("Draft summary to SHA-256 signed approval.", "ฉบับร่างเป็นไฟล์อนุมัติพร้อมลายเซ็น SHA-256")}</td>
                      <td>
                        {isTh ? (
                          <>ตัวนำเข้าข้อมูลปฏิเสธทุกไฟล์ที่ค่า SHA-256 ไม่ตรงกับ <code>approval.json</code></>
                        ) : (
                          <>Ingest rejects any file whose SHA-256 digest does not match <code>approval.json</code>.</>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>{tx("4. Quiz Generation", "4. สร้างคลังข้อสอบ")}</td>
                      <td><code>lecture-quiz-bank.py --local-qwen</code>, <code>lecture-quiz-review.mjs</code></td>
                      <td>{tx("Approved transcript to 25–30 MCQ bank.", "บทถอดเสียงที่ผ่านตรวจเป็นคลังปรนัย 25–30 ข้อ")}</td>
                      <td>{tx("Key-blind reviewer solves every item without seeing the answer key. Script removes duplicates and verifies source quotes.", "ผู้ตรวจลองทำข้อสอบทุกข้อโดยไม่เห็นเฉลย สคริปต์คัดข้อซ้ำออกและตรวจคำอ้างอิงจากคำบรรยาย")}</td>
                    </tr>
                    <tr>
                      <td>{tx("5. Support Sidecars", "5. ซัพพอร์ต LINE 2 เลน")}</td>
                      <td>Lane 1 Triage (SSE) &amp; Lane 2 Engineer</td>
                      <td>{tx("LINE webhook to tested hotfix deploy.", "ข้อความแจ้งปัญหาจาก LINE เป็นแพตช์ที่ผ่านเทสต์ขึ้นระบบจริง")}</td>
                      <td>
                        {isTh ? (
                          <>เลน 1 ตอบกลับภายใน &lt; 60 วินาที เลน 2 รัน <code>npm run build</code> และชุดทดสอบ Vitest ทั้งหมดก่อนสลับรุ่น</>
                        ) : (
                          <>Lane 1 answers in &lt; 60s. Lane 2 runs <code>npm run build</code> and the full Vitest suite before cutover.</>
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 11 — SEQUENCE FLOWS (RUNTIME AND ASYNCHRONOUS)                   */}
          {/* =================================================================== */}
          {show("flows") && (
            <section id="flows" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">11</span>
                <h2>{tx("Sequence Flows (Runtime and Asynchronous)", "แผนภาพลำดับการทำงาน (Runtime และ Async)")}</h2>
              </div>

              <p>
                {tx(
                  "Figures 11.1 and 11.2 separate interactive user flows from asynchronous compute and recovery flows. Reviewers can audit latency and failure boundaries independently.",
                  "ภาพ 11.1 และ 11.2 แยกลำดับการทำงานฝั่งผู้ใช้แบบทันทีออกจากงานประมวลผลเบื้องหลังและแผนกู้คืนระบบ เพื่อให้ตรวจสอบความหน่วงและขอบเขตความล้มเหลวแยกกันได้ชัดเจน",
                )}
              </p>

              <h3>{tx("11.1 Interactive Runtime Flows (Auth, Zero-Payload Push, and LINE Hotfix)", "11.1 ลำดับการทำงานฝั่งผู้ใช้ (เข้าสู่ระบบ, Zero-Payload Push และแพตช์ผ่าน LINE)")}</h3>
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
                      title: tx(
                        "FLOW A · PASSWORDLESS WEB & CAPACITOR SIGN-IN (GOOGLE OAUTH / SIGN IN WITH APPLE)",
                        "ลำดับ A · เข้าสู่ระบบไร้รหัสผ่านบนเว็บและแอป (GOOGLE OAUTH / SIGN IN WITH APPLE)",
                      ),
                      steps: [
                        [tx("1. Client App", "1. แอปผู้ใช้"), tx("Generate challenge", "สร้าง Challenge"), tx("Open Auth Session", "เปิดหน้าล็อกอินระบบ")],
                        ["2. Google / Apple", tx("Authenticate user", "ยืนยันตัวตนผู้ใช้"), tx("Return code/id_token", "ส่งคืน code/id_token")],
                        [tx("3. Origin Callback", "3. ต้นทางตรวจสิทธิ์"), tx("Verify HMAC state", "ตรวจ HMAC state"), tx("& Apple JWKS RS256", "และ Apple JWKS RS256")],
                        [tx("4. One-Time Code", "4. รหัสใช้ครั้งเดียว"), tx("Bind 60s redeem code", "ผูกรหัส 60 วิกับ"), tx("to client challenge", "Challenge ของผู้ใช้")],
                        ["5. POST /redeem", tx("Issue HttpOnly Secure", "ออกคุกกี้ HttpOnly"), tx("SameSite=Lax cookie", "Secure SameSite=Lax")],
                      ],
                    },
                    {
                      y: 118,
                      highlight: false,
                      title: tx(
                        "FLOW B · ZERO-PAYLOAD VAPID PUSH NOTIFICATION (ZERO THIRD-PARTY MESSAGE VISIBILITY)",
                        "ลำดับ B · แจ้งเตือน VAPID แบบ ZERO-PAYLOAD (ผู้ให้บริการกลางไม่เห็นข้อความ)",
                      ),
                      steps: [
                        [tx("1. Origin Scheduler", "1. ตัวตั้งเวลาต้นทาง"), tx("Class/exam trigger", "ถึงเวลาก่อนเรียน/สอบ"), tx("Queue reminder in DB", "บันทึกคิวในฐานข้อมูล")],
                        [tx("2. VAPID P-256 Ping", "2. ส่ง VAPID เปล่า"), tx("Send EMPTY payload", "ส่งสัญญาณเปล่า 0 ไบต์"), tx("to APNs / FCM relay", "ไป APNs / FCM")],
                        ["3. Service Worker", tx("push-sw.js wakes", "push-sw.js ตื่นขึ้น"), tx("on student device", "บนเครื่องนักศึกษา")],
                        ["4. POST /pending", tx("Fetch text directly", "ดึงข้อความตรงจาก"), tx("from termtrail.com", "termtrail.com")],
                        [tx("5. Local OS Toast", "5. แสดงแจ้งเตือน"), tx("Display reminder;", "แสดงข้อความบนเครื่อง"), tx("Relay saw 0 bytes PII", "Relay เห็น 0 ไบต์")],
                      ],
                    },
                    {
                      y: 224,
                      highlight: false,
                      title: tx(
                        "FLOW C · LINE OA STUDENT BUG REPORT → VERIFIED LIVE CUTOVER (< 15 MIN TARGET)",
                        "ลำดับ C · นักศึกษาแจ้งปัญหาผ่าน LINE OA → แก้และปล่อยรุ่นจริง (< 15 นาที)",
                      ),
                      steps: [
                        [tx("1. Student in LINE", "1. นักศึกษาทัก LINE"), tx("Reports room/bug", "แจ้งห้อง/ตาราง/บั๊ก"), tx("via LINE OA chat", "ผ่านแชต LINE OA")],
                        ["2. HMAC Webhook", tx("Verify signature", "ตรวจลายเซ็น HMAC"), tx("Emit localhost SSE", "ส่งเหตุการณ์ SSE ภายใน")],
                        [tx("3. Lane 1 Triage", "3. เลน 1 คัดกรอง"), tx("Reply < 60s via free", "ตอบกลับ < 60 วิ"), tx("Reply Token + ticket", "พร้อมเปิดทิกเก็ต")],
                        [tx("4. Lane 2 Engineer", "4. เลน 2 แก้โค้ด"), tx("Patch SQL/UI + run", "แก้ SQL/UI และรัน"), tx("Full Vitest suite", "ชุดทดสอบ Vitest ครบ")],
                        [tx("5. Atomic Cutover", "5. สลับรุ่น Atomic"), tx("dist.next swap live", "สลับ dist.next ขึ้นจริง"), tx("& confirm to student", "พร้อมแจ้งยืนยันนักศึกษา")],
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
                  {tx(
                    "Figure 11.1 — Interactive runtime flows for sign-in, zero-payload push, and LINE hotfix delivery.",
                    "ภาพ 11.1 — ลำดับการทำงานฝั่งผู้ใช้สำหรับการเข้าสู่ระบบ การแจ้งเตือนแบบ Zero-Payload และการแก้ปัญหาผ่าน LINE OA",
                  )}
                </p>
              </div>

              <h3>{tx("11.2 Asynchronous Compute and Disaster Recovery Flows", "11.2 ลำดับการทำงานเบื้องหลัง (ท่อ AI และแผนกู้คืนระบบ)")}</h3>
              <div className="docs-diagram-card">
                <svg className="docs-svg" viewBox="0 0 980 226" role="img" aria-label="Asynchronous Compute and DR Sequence Flows">
                  {[
                    {
                      y: 12,
                      highlight: true,
                      title: tx(
                        "FLOW D · SELF-HOSTED LECTURE-TO-QUIZ FACTORY (ZERO CLOUD LLM COST)",
                        "ลำดับ D · ท่อผลิตสรุปคำบรรยายและข้อสอบบนเครื่องภายใน (ต้นทุน Cloud LLM 0 บาท)",
                      ),
                      steps: [
                        ["1. GPU Whisper", tx("Dual-pass Thai ASR", "ถอดเสียงไทย 2 รอบ"), tx("20s chunks + claim", "แบ่ง 20 วิ + ล็อกงาน")],
                        ["2. Qwen 4 35B-A3B", tx("Local :9095 (-np 2)", "รันภายใน :9095 (-np 2)"), tx("Draft summary & MCQ", "ร่างสรุปและข้อสอบ")],
                        ["3. ground_audit.py", tx("Coverage >= 0.80", "ความตรงต้นฉบับ >= 0.80"), tx("Exact timestamps", "เวลาอ้างอิงตรงเป๊ะ")],
                        ["4. Skeptic QA", tx("Key-blind MCQ solve", "ลองทำโดยไม่เห็นเฉลย"), tx("SHA-256 approval", "อนุมัติด้วย SHA-256")],
                        [tx("5. Verified Ingest", "5. นำเข้าฐานข้อมูล"), tx("Publish to Origin DB", "เผยแพร่ขึ้นโหนดหลัก"), tx("PRIVATE_TABLES safe", "กั้น PRIVATE_TABLES")],
                      ],
                    },
                    {
                      y: 118,
                      highlight: false,
                      title: tx(
                        "FLOW E · PDPA WIPEOUT, OFF-NAS ENCRYPTED BACKUP & ZERO-RESURRECTION RESTORE",
                        "ลำดับ E · การลบบัญชี PDPA การสำรองเข้ารหัสนอก NAS และการกู้คืนแบบไม่คืนชีพข้อมูล",
                      ),
                      steps: [
                        [tx("1. User Deletes", "1. ผู้ใช้สั่งลบบัญชี"), "ON DELETE CASCADE", "secure_delete = ON"],
                        [tx("2. Deletion Journal", "2. บันทึก Journal"), tx("Append SHA-256 UUID", "เพิ่มแฮช SHA-256 UUID"), tx("Sync to NAS (5m)", "ซิงก์ไป NAS ทุก 5 นาที")],
                        [tx("3. Nightly Backup", "3. สำรองรายคืน"), "PRAGMA quick_check", tx("AES-256 DMG (D+6)", "DMG AES-256 (ลบ D+6)")],
                        [tx("4. Cold Restore", "4. กู้คืนเครื่องสำรอง"), tx("Decrypt latest DMG", "ถอดรหัส DMG ล่าสุด"), tx("using off-NAS key", "ด้วยคีย์นอก NAS")],
                        [tx("5. Journal Replay", "5. เล่นซ้ำ Journal"), tx("Re-purge journal IDs", "ลบซ้ำตาม UUID แฮช"), tx("0 accounts resurrect", "0 บัญชีฟื้นคืนชีพ")],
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
                  {tx(
                    "Figure 11.2 — Asynchronous flows for local Qwen 4 content generation and PDPA zero-resurrection restore.",
                    "ภาพ 11.2 — ลำดับงานเบื้องหลังสำหรับท่อผลิตเนื้อหา Qwen 4 ภายใน และการกู้คืนระบบแบบไม่คืนชีพข้อมูลที่ลบตาม PDPA",
                  )}
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 12 — VERIFICATION, RELEASE PROCESS, AND STANDARDS                */}
          {/* =================================================================== */}
          {show("release") && (
            <section id="release" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">12</span>
                <h2>{tx("Verification, Release Process, and Standards", "การทดสอบ ขั้นตอนปล่อยรุ่น และมาตรฐานอ้างอิง")}</h2>
              </div>

              <h3>{tx("12.1 Release Gate and Atomic Cutover", "12.1 ด่านทดสอบก่อนปล่อยรุ่นและการสลับรุ่นแบบ Atomic")}</h3>
              <p>
                {isTh ? (
                  <>ทุกการปล่อยรุ่นจริงรันผ่าน <code>deploy/update.sh</code> บนโหนดต้นทางหลัก สคริปต์จะคอมไพล์ TypeScript สร้างชุดไฟล์ React 19 ลงใน <code>dist.next</code> และรันชุดทดสอบ Vitest ทั้งหมด หากมีเทสต์ใดไม่ผ่าน สคริปต์จะหยุดทันทีโดยไม่กระทบระบบที่กำลังให้บริการ</>
                ) : (
                  <>Every production release runs <code>deploy/update.sh</code> on the Production Origin Node. The script compiles TypeScript, builds the React 19 bundle into <code>dist.next</code>, and runs the full Vitest regression suite. If any test fails, the script stops and leaves the live build unchanged.</>
                )}
              </p>

              <CodeBlock
                label={tx("deploy/update.sh — Atomic Build, Test, and Cutover", "deploy/update.sh — คอมไพล์ ทดสอบ และสลับรุ่นแบบ Atomic")}
                code={`git fetch origin && git reset --hard origin/main
npm ci --prefer-offline
npm run build                        # Build React 19 SPA into client/dist.next + server tsc
npx vitest run                       # Run full regression gate (PDPA, Auth, SQL, Audit)
mv client/dist client/dist.prev && mv client/dist.next client/dist
launchctl kickstart -k gui/$(id -u)/com.termtrail.app
curl -fsS http://127.0.0.1:3300/api/health   # Roll back to dist.prev if non-200`}
              />

              <h3>{tx("12.2 Health Monitoring and Cross-Platform Delivery", "12.2 การเฝ้าระวังสุขภาพระบบและการส่งมอบข้ามแพลตฟอร์ม")}</h3>
              <ul>
                <li>
                  <strong>{tx("Origin Watchdog", "ตัวเฝ้าระวังต้นทาง")} (<code>watchdog.sh</code>):</strong>{" "}
                  {isTh ? (
                    <>ตรวจ <code>127.0.0.1:3300/api/health</code> ทุก 60 วินาที และบันทึกค่า Node RSS, ความหน่วง event-loop p95, หน่วยความจำเครื่อง และอัตรา 5xx</>
                  ) : (
                    <>Probes <code>127.0.0.1:3300/api/health</code> every 60 seconds. Records Node RSS, event-loop p95 latency, host memory, and 5xx rates.</>
                  )}
                </li>
                <li>
                  <strong>{tx("Cookie-Free Edge Metrics:", "ตัวชี้วัด Edge แบบไร้คุกกี้:")}</strong>{" "}
                  {tx(
                    "Cloudflare GraphQL edge counts feed authenticated internal operator dashboards. The client sets zero analytics cookies and loads zero tracking scripts.",
                    "ดึงตัวเลขทราฟฟิกจาก Cloudflare GraphQL เข้าแดชบอร์ดผู้ดูแลภายใน โดยฝั่งไคลเอนต์ไม่ฝังคุกกี้วิเคราะห์พฤติกรรมและไม่โหลดสคริปต์ติดตามใดๆ",
                  )}
                </li>
                <li>
                  <strong>{tx("Single-Pipeline Rollout:", "การปล่อยรุ่นพร้อมกันทุกแพลตฟอร์ม:")}</strong>{" "}
                  {tx(
                    "Capacitor 8 iOS and Android binaries wrap the live HTTPS origin. Each verified web release updates Web, iOS, and Android users at the same time.",
                    "แอป iOS และ Android ที่ห่อด้วย Capacitor 8 ชี้ตรงไปยัง HTTPS ต้นทาง ทุกการปล่อยรุ่นเว็บที่ผ่านการทดสอบจึงอัปเดตให้ผู้ใช้เว็บ iOS และ Android พร้อมกันทันที",
                  )}
                </li>
              </ul>

              <h3>{tx("12.3 Reference Standards and Specifications", "12.3 มาตรฐานสากลและเอกสารอ้างอิง")}</h3>
              <p>
                {tx(
                  "Termtrail follows these primary RFCs, platform security documents, and regulatory standards:",
                  "Termtrail ยึดตามมาตรฐาน RFC เอกสารความปลอดภัยของแพลตฟอร์ม และข้อกำหนดทางกฎหมายต่อไปนี้:",
                )}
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
                      <span>{isTh ? ref.noteTh : ref.noteEn}</span>
                    </div>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 13 — HARDENING PLAN AND FUTURE-STATE ARCHITECTURE                */}
          {/* =================================================================== */}
          {show("hardening") && (
            <section id="hardening" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">13</span>
                <h2>{tx("Hardening Plan and Future-State Architecture", "แผนยกระดับความมั่นคงและสถาปัตยกรรมอนาคต")}</h2>
              </div>

              <p>
                {tx(
                  "This chapter lists known limits in the current single-node design. Table 13.1 prioritizes six hardening upgrades (P0–P2) and defines the trigger for each change. This prevents premature complexity while keeping a clear path to enterprise scale.",
                  "บทนี้ระบุข้อจำกัดของสถาปัตยกรรมโหนดเดี่ยวในปัจจุบันอย่างตรงไปตรงมา ตาราง 13.1 จัดลำดับแผนยกระดับ 6 รายการ (P0–P2) พร้อมเงื่อนไขเริ่มต้นของแต่ละงาน เพื่อหลีกเลี่ยงความซับซ้อนเกินจำเป็นในระยะแรกขณะที่ยังมีเส้นทางขยายระดับองค์กรชัดเจน",
                )}
              </p>

              <div className="docs-callout">
                <strong>{tx("Engineering Principle: Add Complexity Only When Risk or Scale Requires It", "หลักวิศวกรรม: เพิ่มความซับซ้อนเมื่อความเสี่ยงหรือขนาดระบบเรียกร้องเท่านั้น")}</strong>
                <p>
                  {tx(
                    "Termtrail starts as a hardened single-origin monolith to keep deploys fast and failure modes simple. The top post-launch upgrades are off-site encrypted backup replication, automated restore drills, and zero-logout secret rotation.",
                    "Termtrail เริ่มต้นด้วยสถาปัตยกรรม Single-Origin Monolith ที่แข็งแกร่งเพื่อให้ปล่อยรุ่นได้เร็วและลดรูปแบบความล้มเหลว งานยกระดับลำดับแรกหลังเปิดตัวคือการสำรอง WAL เข้ารหัสนอกสถานที่ การซ้อมกู้คืนอัตโนมัติ และการหมุนเวียนคีย์เซสชันโดยไม่ทำให้ผู้ใช้หลุดจากระบบ",
                  )}
                </p>
              </div>

              <h3>{tx("13.1 Prioritized Hardening Matrix", "13.1 แผนยกระดับความมั่นคงตามลำดับความสำคัญ")}</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>{tx("Priority and Upgrade", "ลำดับและรายการยกระดับ")}</th>
                      <th>{tx("Current Limit", "ข้อจำกัดปัจจุบัน")}</th>
                      <th>{tx("Target Design", "สถาปัตยกรรมเป้าหมาย")}</th>
                      <th>{tx("Trigger", "เงื่อนไขเริ่มต้น")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>{tx("P0 · Off-Site Encrypted WAL Stream", "P0 · สตรีม WAL เข้ารหัสนอกสถานที่")}</strong></td>
                      <td>
                        {isTh ? (
                          <>โหนดหลักและ NAS สำรองอยู่ในสถานที่เดียวกัน (<code>RPO &le; 24 ชม.</code>)</>
                        ) : (
                          <>Origin and Backup NAS sit in the same physical site (<code>RPO &le; 24h</code>).</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>สตรีม WAL ที่เข้ารหัสจากฝั่งต้นทาง (Litestream + <code>age</code>/AES-256) ไปยัง Object Storage ในภูมิภาคประเทศไทยที่แยกสถานที่ พร้อมลบที่ D+6 ลด RPO เหลือ <code>&lt; 60 วินาที</code></>
                        ) : (
                          <>Stream client-encrypted WAL frames (Litestream + <code>age</code>/AES-256) to a separate Thailand object store with D+6 pruning. Cuts RPO to <code>&lt; 60 seconds</code>.</>
                        )}
                      </td>
                      <td>{tx("Immediate post-launch priority.", "งานเร่งด่วนลำดับแรกหลังเปิดตัว")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("P0 · Automated Weekly Restore Drills", "P0 · ซ้อมกู้คืนระบบอัตโนมัติรายสัปดาห์")}</strong></td>
                      <td>{tx("Operators run the cold-restore procedure manually.", "ผู้ดูแลยังรันขั้นตอน Cold Restore ด้วยตนเอง")}</td>
                      <td>
                        {isTh ? (
                          <>รันงานอัตโนมัติรายสัปดาห์ใน Sandbox เพื่อถอดรหัสไฟล์สำรองล่าสุด ตรวจ <code>PRAGMA integrity_check</code> เล่นซ้ำ Deletion Journal และยืนยันว่าบัญชีทดสอบไม่คืนชีพ (<code>0</code> รายการ)</>
                        ) : (
                          <>Run a weekly sandbox job that decrypts the latest backup, checks <code>PRAGMA integrity_check</code>, replays the Deletion Journal, and verifies <code>0</code> canary resurrections.</>
                        )}
                      </td>
                      <td>{tx("Immediate post-launch priority.", "งานเร่งด่วนลำดับแรกหลังเปิดตัว")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("P1 · Warm Standby and Dual-ISP Uplink", "P1 · โหนดสำรองพร้อมใช้และเน็ต 2 เส้น")}</strong></td>
                      <td>
                        {isTh ? (
                          <>มีเครื่องหลัก 1 เครื่องและอินเทอร์เน็ต 1 เส้น ทำให้ต้องกู้แบบ Cold Restore (<code>RTO &lt; 30 นาที</code>)</>
                        ) : (
                          <>One origin host and one fiber uplink require cold restore (<code>RTO &lt; 30m</code>).</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>เพิ่มโหนด Apple Silicon สำรอง อินเทอร์เน็ตไฟเบอร์ + 5G/LTE และอุโมงค์ <code>cloudflared</code> ชุดที่สอง ลด RTO เหลือ <code>&lt; 2 นาที</code> (เป้า <code>99.95%</code>)</>
                        ) : (
                          <>Add a standby Apple Silicon node, dual fiber + 5G/LTE uplink, and secondary <code>cloudflared</code> tunnel. Cuts failover RTO to <code>&lt; 2 minutes</code> (<code>99.95%</code> target).</>
                        )}
                      </td>
                      <td>{tx("Sustained exam-week concurrency or institutional SLA.", "เมื่อมีทราฟฟิกช่วงสอบหนาแน่นต่อเนื่องหรือทำ SLA กับสถาบัน")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("P1 · Dual-Key Rotation and Hardware Custody", "P1 · หมุนเวียนคีย์คู่และเก็บคีย์ในฮาร์ดแวร์")}</strong></td>
                      <td>
                        {isTh ? (
                          <>การเปลี่ยน <code>SESSION_SECRET</code> ทำให้ผู้ใช้ทุกคนหลุดจากระบบพร้อมกัน</>
                        ) : (
                          <>Rotating <code>SESSION_SECRET</code> logs out all active users at once.</>
                        )}
                      </td>
                      <td>
                        {isTh ? (
                          <>ตรวจคุกกี้ด้วยกุญแจ <code>CURRENT</code> และ <code>PREVIOUS</code> เพื่อหมุนเวียนทุก 90 วันโดยไม่เตะผู้ใช้ออก และเก็บรหัสผ่านสำรองใน macOS Secure Enclave / Keychain</>
                        ) : (
                          <>Verify cookies with <code>CURRENT</code> and <code>PREVIOUS</code> keys for zero-logout 90-day rotation. Store backup passphrases in macOS Secure Enclave / Keychain.</>
                        )}
                      </td>
                      <td>{tx("First 90-day security rotation cycle.", "รอบหมุนเวียนความปลอดภัยครบ 90 วันแรก")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("P2 · Strict Nonce CSP and Origin Rate Limits", "P2 · CSP แบบ Nonce และ Rate Limit ที่ต้นทาง")}</strong></td>
                      <td>{tx("Abuse filtering relies mainly on Cloudflare WAF.", "การกรองทราฟฟิกผิดปกติพึ่งพา Cloudflare WAF เป็นหลัก")}</td>
                      <td>
                        {isTh ? (
                          <>บังคับหัวข้อ <code>Content-Security-Policy</code> แบบเข้มงวด เพิ่มตัวจำกัดอัตรารายเส้นทางที่ต้นทางสำหรับ <code>/api/auth/*</code> กับ <code>/api/line/webhook</code> และบันทึก Audit Log แบบ Hash-Chain</>
                        ) : (
                          <>Add strict <code>Content-Security-Policy</code> headers, per-route origin rate limiters on <code>/api/auth/*</code> and <code>/api/line/webhook</code>, and hash-chained admin audit logs.</>
                        )}
                      </td>
                      <td>{tx("Before institutional security audit.", "ก่อนการตรวจความปลอดภัยระดับสถาบัน")}</td>
                    </tr>
                    <tr>
                      <td><strong>{tx("P2 · Official Registrar Feed and Drift Check", "P2 · เชื่อมข้อมูลทะเบียนทางการและตรวจการเปลี่ยนแปลง")}</strong></td>
                      <td>{tx("Schedule accuracy depends on public university pages and student LINE reports.", "ความถูกต้องของตารางอ้างอิงจากประกาศสาธารณะและการแจ้งจากนักศึกษาผ่าน LINE")}</td>
                      <td>{tx("Connect a read-only signed feed from University Registrar systems. Run a nightly diff job to detect room or exam changes early.", "เชื่อมฟีดข้อมูลแบบอ่านอย่างเดียวที่มีลายเซ็นจากสำนักบริการทางวิชาการฯ พร้อมรันตัวตรวจความต่างรายคืนเพื่อแจ้งห้องเรียนหรือวันสอบที่เปลี่ยนก่อนล่วงหน้า")}</td>
                      <td>{tx("Formal university IT partnership.", "เมื่อมีความร่วมมืออย่างเป็นทางการกับฝ่ายไอทีมหาวิทยาลัย")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>{tx("13.2 Scale Ceiling and Read-Replica Migration Path", "13.2 เพดานการขยายตัวและเส้นทางย้ายสู่ Read Replica")}</h3>
              <p>
                {tx(
                  "Because ~95% of traffic is read-only, one NVMe-backed SQLite WAL origin scales well. If write-lock wait time exceeds 10 ms at p95 during peak enrollment, the modular service layer supports a two-step migration without API changes. Step 1 moves read-only catalog and summary traffic to replicated SQLite read nodes. Step 2 moves mutable user tables to Thailand-region PostgreSQL.",
                  "เนื่องจากทราฟฟิกประมาณ 95% เป็นการอ่านข้อมูล โหนด SQLite WAL บน NVMe เครื่องเดียวจึงรองรับการใช้งานได้สูงมาก หากเวลารอล็อกการเขียนเกิน 10 ms ที่ p95 ในช่วงลงทะเบียนเรียน โครงสร้างเซอร์วิสแบบโมดูลรองรับการขยาย 2 ขั้นโดยไม่เปลี่ยนสัญญา API ขั้นที่ 1 แยกทราฟฟิกอ่านหลักสูตรและสรุปคำบรรยายไปยัง SQLite Read Replica ขั้นที่ 2 ย้ายตารางข้อมูลผู้ใช้ที่มีการเขียนไปยัง PostgreSQL ในภูมิภาคประเทศไทย",
                )}
              </p>
            </section>
          )}
        </main>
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
