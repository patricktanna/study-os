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
  { id: "context", num: "01", titleEn: "Executive Context, SLOs & Client Surfaces", titleTh: "บริบทเชิงสถาปัตยกรรม SLO และส่วนติดต่อผู้ใช้", shortEn: "01 · Context & SLOs", keywords: "context slo sla metrics wireframes today trail studyplan timetable exams map capacitor react sqlite" },
  { id: "architecture", num: "02", titleEn: "System Architecture & Trust Boundaries", titleTh: "สถาปัตยกรรมระบบและขอบเขตความเชื่อถือ", shortEn: "02 · Architecture", keywords: "architecture tiers monolith react express sqlite edge worker cloudflare trust boundary" },
  { id: "network", num: "03", titleEn: "Network Topology & Zero-Trust Ingress", titleTh: "โครงข่ายและช่องทางเข้าถึงแบบ Zero-Trust", shortEn: "03 · Network & Ingress", keywords: "network topology zero trust cloudflared tunnel quic tailscale wireguard firewall port nas ingress" },
  { id: "compute", num: "04", titleEn: "Compute Topology, Fleet Inventory & Fault Isolation", titleTh: "โครงสร้างโหนดประมวลผลและการแยกความเสียหาย", shortEn: "04 · Compute & Isolation", keywords: "compute topology hardware fleet server mac mini apple silicon gpu workstation nas launchd vram fault isolation" },
  { id: "identity", num: "05", titleEn: "Identity, Authentication & Session Lifecycle", titleTh: "การยืนยันตัวตนและวงจรชีวิตเซสชัน", shortEn: "05 · Identity & Auth", keywords: "identity auth oauth google apple jwks hmac state form_post redeem session cookie timingsafeequal" },
  { id: "data-governance", num: "06", titleEn: "Data Governance, PII Classification & Retention (Wipeout)", titleTh: "ธรรมาภิบาลข้อมูล การจำแนก PII และระยะเวลาจัดเก็บ", shortEn: "06 · PII & Retention", keywords: "pii pdpa data classification inventory retention ttl wipeout storage duration subprocessor deletion minimization" },
  { id: "security", num: "07", titleEn: "Security Controls, Threat Mitigations & Secrets Management", titleTh: "มาตรการความปลอดภัย การป้องกันภัยคุกคาม และความลับ", shortEn: "07 · Security & Secrets", keywords: "security threat model hsts loopback secure_delete vacuum fontsource vapid push consent secrets chmod 600" },
  { id: "disaster-recovery", num: "08", titleEn: "Disaster Recovery, Backup Architecture & RPO/RTO Runbook", titleTh: "การกู้คืนระบบ แผนสำรองข้อมูล และ RPO/RTO", shortEn: "08 · Disaster Recovery", keywords: "disaster recovery dr bc rpo rto backup nas aes-256 dmg deletion journal zero resurrection runbook restore" },
  { id: "api", num: "09", titleEn: "HTTP API Specification (Wire Contracts)", titleTh: "ข้อกำหนด HTTP API (Wire Contracts)", shortEn: "09 · HTTP Wire Contracts", keywords: "api http rest json health auth me redeem push calendar ics lecture summary quiz line webhook delete" },
  { id: "pipelines", num: "10", titleEn: "Offline Compute Pipelines & Deterministic Quality Gates", titleTh: "ท่อประมวลผลออฟไลน์และเกณฑ์ตรวจสอบเชิงกำหนด", shortEn: "10 · Offline Pipelines", keywords: "pipelines workers whisper qwen 35b llama-server ground_audit skeptic qa quiz line support sidecar sse" },
  { id: "hardening", num: "11", titleEn: "Architectural Hardening & Future-State Roadmap", titleTh: "แผนยกระดับความมั่นคงและสถาปัตยกรรมในอนาคต", shortEn: "11 · Future-State Hardening", keywords: "hardening roadmap future state litestream off-site failover gameday dr csp rate limit key rotation registrar" },
  { id: "flows", num: "12", titleEn: "Sequence Flows (Runtime & Asynchronous)", titleTh: "แผนภาพลำดับการทำงาน (Runtime และ Async)", shortEn: "12 · Sequence Flows", keywords: "sequence flow swimlane user login push line support factory pdpa restore" },
  { id: "release", num: "13", titleEn: "Verification, Release Engineering, Telemetry & Standards", titleTh: "การทดสอบ Release Engineering การเฝ้าระวัง และมาตรฐาน", shortEn: "13 · Verification & RFCs", keywords: "testing verification vitest release engineering ci cd deploy atomic observability telemetry health watchdog rfc standards" },
];

const APP_SCREENS = [
  {
    file: "today",
    titleEn: "Daily Execution Surface (/today)",
    titleTh: "หน้าปฏิบัติการรายวัน (/today)",
    routes: "GET /api/auth/me · GET /api/enrollments · POST /api/push/pending",
    descEn: "Aggregates daily timetable blocks, exam countdowns, and deep links to grounded summaries and quizzes.",
    descTh: "รวมตารางเรียนประจำวัน นับถอยหลังวันสอบ และลิงก์ตรงสู่สรุปเลกเชอร์และแบบฝึกหัด",
  },
  {
    file: "trail",
    titleEn: "Degree Audit Solver (/trail)",
    titleTh: "ตัวคำนวณหน่วยกิตหลักสูตร (/trail)",
    routes: "GET /api/programmes/:id · GET /api/credits · PUT /api/passed",
    descEn: "Deterministic credit-bucket solver evaluating General Ed, Core, Major, and Free Elective constraints.",
    descTh: "ตัวคำนวณหน่วยกิตตามโครงสร้างหลักสูตร แยกหมวดศึกษาทั่วไป วิชาเอก และวิชาเลือกเสรี",
  },
  {
    file: "studyplan",
    titleEn: "Grounded Study Reader (/study)",
    titleTh: "หน้าสรุปเลกเชอร์และแบบฝึกหัด (/study)",
    routes: "GET /api/lectures/summaries/:code/:no · POST /api/lecture-quizzes/start",
    descEn: "Renders timestamp-anchored lecture digests, private student annotations, and key-stripped quiz attempts.",
    descTh: "แสดงสรุปเลกเชอร์อ้างอิงเวลาจริง โน้ตส่วนตัว และข้อสอบฝึกหัดแบบแยกเฉลยฝั่งเซิร์ฟเวอร์",
  },
  {
    file: "timetable",
    titleEn: "Timetable & RFC 5545 Feed (/timetable)",
    titleTh: "ตารางเรียนและฟีดปฏิทิน (.ics)",
    routes: "GET /api/courses/search · GET /api/calendar-feed",
    descEn: "Conflict-validated weekly schedule with capability-tokenized iCalendar subscription endpoint.",
    descTh: "ตารางเรียนตรวจชนเวลา พร้อมฟีดปฏิทิน RFC 5545 สำหรับซิงก์เข้า Google/Apple Calendar",
  },
  {
    file: "exams",
    titleEn: "Examination & e-Testing Index (/exams)",
    titleTh: "ตารางสอบและระบบ e-Testing (/exams)",
    routes: "GET /api/exams · GET /api/enrollments",
    descEn: "Detects examination time collisions across standard and e-Testing tracks; drives zero-payload alerts.",
    descTh: "ตรวจวันสอบชนทั้งรอบปกติและ e-Testing พร้อมเชื่อมระบบแจ้งเตือนแบบ Zero-Payload Push",
  },
  {
    file: "map",
    titleEn: "Offline Campus Schematic (/map)",
    titleTh: "แผนที่อาคารเรียนแบบออฟไลน์ (/map)",
    routes: "Static client bundle · 0 third-party tile/tracker calls",
    descEn: "Client-embedded vector campus index resolving room codes to buildings with zero external network egress.",
    descTh: "แผนที่เวกเตอร์ในตัวแอปเชื่อมรหัสห้องเรียนโดยไม่เรียกแผนที่หรือตัวติดตามจากภายนอก",
  },
];

const EXTERNAL_REFS = [
  { title: "RFC 6749 — The OAuth 2.0 Authorization Framework", url: "https://datatracker.ietf.org/doc/html/rfc6749", note: "Authorization Code Flow for Google OAuth & Capacitor native handoff." },
  { title: "RFC 8292 — Voluntary Application Server Identification (VAPID)", url: "https://datatracker.ietf.org/doc/html/rfc8292", note: "ECDSA P-256 sender authentication for Termtrail's zero-payload wake pings." },
  { title: "RFC 5545 — Internet Calendaring and Scheduling (iCalendar)", url: "https://datatracker.ietf.org/doc/html/rfc5545", note: "Wire specification for GET /api/calendar-feed (Asia/Bangkok TZID)." },
  { title: "RFC 6797 — HTTP Strict Transport Security (HSTS)", url: "https://datatracker.ietf.org/doc/html/rfc6797", note: "Enforced at origin via max-age=31536000 in server/src/transport.ts." },
  { title: "RFC 2104 — HMAC: Keyed-Hashing for Message Authentication", url: "https://datatracker.ietf.org/doc/html/rfc2104", note: "HMAC-SHA256 stateless OAuth state tokens & LINE X-Line-Signature verification." },
  { title: "SQLite Write-Ahead Logging (WAL) & PRAGMA secure_delete", url: "https://www.sqlite.org/wal.html", note: "Non-blocking concurrent reads, ACID durability, and zero-fill page erasure." },
  { title: "Cloudflare Zero Trust Tunnel Architecture", url: "https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/", note: "Outbound-only QUIC/TLS origin ingress with zero open inbound router ports." },
  { title: "Sign in with Apple REST API & JWKS Verification", url: "https://developer.apple.com/documentation/sign_in_with_apple/fetch_apple_s_public_key_for_verifying_token_signature", note: "RS256 ID token verification against Apple's rotating JWKS keyset." },
  { title: "LINE Messaging API — Webhook Signature Verification", url: "https://developers.line.biz/en/docs/messaging-api/receiving-messages/", note: "Raw-body HMAC-SHA256 verification and free Reply Token semantics." },
  { title: "Tailscale Architecture (WireGuard Mesh Control Plane)", url: "https://tailscale.com/blog/how-tailscale-works", note: "End-to-end encrypted NAT-traversed admin & worker mesh." },
  { title: "Capacitor 8 — Cross-Platform Native Runtime", url: "https://capacitorjs.com/docs", note: "Unified React 19 + TypeScript delivery across Web, iOS, and Android." },
  { title: "PDPC Thailand — Personal Data Protection Act B.E. 2562", url: "https://www.pdpc.or.th/", note: "Data minimization, explicit AI consent, portability, erasure & backup SLA." },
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
      ? "ข้อกำหนดสถาปัตยกรรมและความปลอดภัย (EngDoc) — Termtrail"
      : "Termtrail System Design & Production Readiness Specification";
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
            <span className="docs-version-pill">SYSTEM DESIGN &amp; PRR · REV 2/2569</span>
          </div>

          <div className="docs-topbar-actions">
            <input
              type="search"
              className="docs-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isTh ? "กรองหัวข้อ (เช่น PII, RPO, OAuth)..." : "Filter spec (e.g. PII, RPO, OAuth, Qwen)..."}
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
              {isTh ? "Telemetry" : "Telemetry"}
            </a>
            <a className="docs-btn" href={withBase("/")}>
              {isTh ? "Client App" : "Client App"}
            </a>
            <LanguageToggle />
          </div>
        </div>
      </header>

      <div className="docs-shell">
        {/* Left Sticky Wiki Navigation */}
        <aside className="docs-sidebar" aria-label="Specification chapters">
          <p className="docs-nav-heading">{isTh ? "สารบัญข้อกำหนด" : "Design & PRR Spec"}</p>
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
              TERMTRAIL ENGINEERING SPECIFICATION · ARCHITECTURE, PRIVACY REVIEW &amp; SRE PRR
            </p>
            <h1>
              {isTh
                ? "ข้อกำหนดสถาปัตยกรรม ความเป็นส่วนตัว และการกู้คืนระบบ (Termtrail)"
                : "Termtrail System Design, Data Governance & SRE Readiness Specification"}
            </h1>
            <p className="docs-hero-lead">
              {isTh
                ? "เอกสารออกแบบเชิงวิศวกรรมและตรวจสอบความพร้อมระดับ Production สำหรับวิศวกรซอฟต์แวร์ ผู้ตรวจสอบความปลอดภัย/PDPA และผู้อำนวยการฝ่ายเทคโนโลยี ครอบคลุมสถาปัตยกรรม 6 ชั้น โครงข่าย Zero-Trust การจำแนกและระยะเวลาจัดเก็บ PII มาตรการความปลอดภัย แผนกู้คืนระบบ (RPO/RTO) ข้อกำหนด Wire Protocol และท่อประมวลผลออฟไลน์"
                : "Canonical technical specification structured for Staff SWEs, Security & Privacy Reviewers, and University Technology Directors. Documents the 6-tier runtime, zero-inbound-port ingress, cryptographic identity lifecycle, PII classification and automated wipeout schedule, disaster recovery RPO/RTO runbooks, HTTP wire contracts, and deterministic local compute pipelines."}
            </p>

            <div className="docs-meta-strip">
              <div className="docs-meta-card">
                <span>Serving Runtime</span>
                <strong>React 19 · Node 24 · SQLite WAL</strong>
              </div>
              <div className="docs-meta-card">
                <span>Delivery Targets</span>
                <strong>Web + Capacitor 8 (iOS/Android)</strong>
              </div>
              <div className="docs-meta-card">
                <span>Release Gate</span>
                <strong>100% Regression Suite Gate</strong>
              </div>
              <div className="docs-meta-card">
                <span>DR Objectives</span>
                <strong>RPO &le; 24h (5m Wipe) · RTO &lt; 30m</strong>
              </div>
            </div>
          </section>

          {/* Inline Master TOC */}
          <nav className="docs-toc-box" aria-label="Master Table of Contents">
            <h2>{isTh ? "สารบัญฉบับเต็ม (Table of Contents)" : "Table of Contents"}</h2>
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
          {/* CH 01 — EXECUTIVE CONTEXT, SLOS & CLIENT SURFACES                   */}
          {/* =================================================================== */}
          {show("context") && (
            <section id="context" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">01</span>
                <h2>{isTh ? "บริบทเชิงสถาปัตยกรรม SLO และส่วนติดต่อผู้ใช้" : "Executive Context, SLOs & Client Surfaces"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail ถูกออกแบบเป็น Single-Origin Modular Monolith สำหรับภาระงานวิชาการที่เน้นการอ่านเป็นหลัก (~95% Read-Heavy) โดยแยกส่วน Serving Path ที่ต้องการความหน่วงต่ำออกจาก Offline Batch Compute (การถอดเสียงเลกเชอร์และสังเคราะห์สรุป/ข้อสอบด้วยโมเดลในเครื่อง) ทำให้คงความเร็วตอบสนองระดับมิลลิวินาทีด้วยต้นทุน Cloud Inference ที่ 0 บาท"
                  : "Termtrail is architected as a single-origin modular monolith optimized for read-dominant academic workloads (~95% reads, single-region Thailand latency profile). Interactive student traffic terminates on an in-process Node.js + SQLite WAL origin with sub-10ms query latency, while compute-intensive speech-to-text and LLM synthesis execute asynchronously on air-gapped local compute nodes at zero marginal cloud inference cost."}
              </p>

              <div className="docs-callout">
                <strong>Design Trade-Off Rationale: Single-Origin Modular Monolith vs. Distributed Microservices</strong>
                <p>
                  Eliminating inter-service RPC hops, distributed transaction coordinators, and external ORM connection pools
                  yields deterministic tail latency, single-file ACID snapshots, trivial rollback, and a sub-2-minute full-stack
                  regression gate—while maintaining hard physical isolation between serving storage and offline batch compute.
                </p>
              </div>

              <h3>1.1 Service Level Objectives (SLOs) &amp; Design Envelope</h3>
              <p>
                {isTh
                  ? "ตารางด้านล่างกำหนดเป้าหมาย SLO เชิงสถาปัตยกรรมที่คงที่ ไม่ผูกกับตัวเลข ณ วันใดวันหนึ่ง สำหรับยอดผู้ใช้งานจริง จำนวนสรุปเลกเชอร์ คลังข้อสอบ และสถานะระบบแบบเรียลไทม์สามารถดูได้โดยตรงที่หน้า "
                  : "This specification defines evergreen architectural SLO targets and capacity envelopes rather than point-in-time counters. Real-time account counts, published lecture/quiz volume, edge cache ratios, and live latency metrics are served continuously on "}
                <a href={withBase("/stats")} style={{ color: "var(--docs-accent)", fontWeight: 700 }}>
                  {isTh ? "หน้า Telemetry (/stats)" : "Live Telemetry (/stats)"}
                </a>
                .
              </p>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>SLI / Dimension</th>
                      <th>Evergreen SLO / Design Envelope</th>
                      <th>Enforcement &amp; Telemetry Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Single-Node Capacity Envelope</td>
                      <td>Read-dominant WAL profile (<code>~95%</code> reads); vertical headroom for <code>100k+</code> accounts on dedicated Apple Silicon NVMe</td>
                      <td>Live adoption, active users &amp; content corpus counts reported at <a href={withBase("/stats")} style={{ color: "var(--docs-accent)" }}><code>/stats</code></a></td>
                    </tr>
                    <tr>
                      <td>Origin Read Latency (p95)</td>
                      <td><code>&lt; 25 ms</code> origin handler · <code>&lt; 120 ms</code> end-to-end regional PoP</td>
                      <td>Synchronous C++ FFI (<code>better-sqlite3</code>) prepared statements + Cloudflare immutable asset caching (<code>max-age=31536000</code>)</td>
                    </tr>
                    <tr>
                      <td>Pre-Cutover Verification</td>
                      <td><code>100%</code> pass rate across full automated regression suite (PDPA, Auth, SQL isolation, Curriculum audit)</td>
                      <td>Blocking gate inside atomic <code>deploy/update.sh</code> cutover script; aborts on any failure</td>
                    </tr>
                    <tr>
                      <td>Curriculum Hotfix MTTR</td>
                      <td><code>&lt; 15 min</code> target from student LINE OA report to verified live deployment</td>
                      <td>Event-driven 2-lane support pipeline + single-command atomic cutover; tracked live at <a href={withBase("/stats")} style={{ color: "var(--docs-accent)" }}><code>/stats</code></a></td>
                    </tr>
                    <tr>
                      <td>Erasure / Wipeout SLA</td>
                      <td><code>Immediate</code> live cascade purge · <code>&le; 14 days</code> hard backup expiry ceiling</td>
                      <td><code>PRAGMA secure_delete = ON</code> + D+6 DMG rotation + Deletion Journal replay</td>
                    </tr>
                    <tr>
                      <td>Marginal Cloud LLM Cost</td>
                      <td><code>\$0 / token</code> for offline transcription, editorial summaries, and quiz synthesis</td>
                      <td>Self-hosted Dual-GPU Whisper + local Apple Silicon <code>Qwen 4 35B-A3B</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>1.2 Client Surfaces &amp; Backend Contract Mapping (Wireframe Schematics)</h3>
              <p>
                {isTh
                  ? "แผนภาพ Wireframe เชิงสถาปัตยกรรมด้านล่างแสดงส่วนติดต่อผู้ใช้หลัก 6 หน้าของ React 19 SPA พร้อมคู่สัญญา HTTP API ด้านหลังของแต่ละหน้าจอ"
                  : "Architectural wireframes for the six primary React 19 + TypeScript client surfaces, annotated with the exact HTTP endpoints backing each view:"}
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
          {/* CH 02 — SYSTEM ARCHITECTURE & TRUST BOUNDARIES                      */}
          {/* =================================================================== */}
          {show("architecture") && (
            <section id="architecture" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">02</span>
                <h2>{isTh ? "สถาปัตยกรรมระบบและขอบเขตความเชื่อถือ" : "System Architecture & Trust Boundaries"}</h2>
              </div>

              <p>
                {isTh
                  ? "ระบบแบ่งออกเป็น 6 ชั้นตามขอบเขตความเชื่อถือ (Trust Boundaries) อย่างเคร่งครัด ทราฟฟิกสาธารณะเข้าถึงได้เฉพาะ Cloudflare Edge ขณะที่โหนดประมวลผล AI และคลังสำรองข้อมูลสื่อสารผ่าน WireGuard Mesh หรือ LAN แยกส่วนเท่านั้น"
                  : "The runtime is partitioned into six strictly isolated tiers. Public clients communicate solely with Cloudflare's anycast edge; the origin process binds exclusively to loopback; offline compute and backup storage operate behind WireGuard ACLs and an isolated local VLAN."}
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

                  {/* TIER 1 */}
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

                  {/* TIER 2 */}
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

                  {/* TIER 3 */}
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

                  {/* TIER 4 */}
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

                  {/* TIER 5 & 6 */}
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
                  Figure 2.1 — Six-tier logical architecture showing unidirectional trust boundaries and loopback origin isolation.
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 03 — NETWORK TOPOLOGY & ZERO-TRUST INGRESS                       */}
          {/* =================================================================== */}
          {show("network") && (
            <section id="network" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">03</span>
                <h2>{isTh ? "โครงข่ายและช่องทางเข้าถึงแบบ Zero-Trust" : "Network Topology & Zero-Trust Ingress"}</h2>
              </div>

              <p>
                {isTh
                  ? "Termtrail บังคับใช้ขอบเขต Zero Inbound Attack Surface: เราเตอร์ไม่เปิดพอร์ตขาเข้าใดๆ (0 Open Inbound Ports) โปรเซส Express ปฏิเสธการเริ่มทำงานในโหมด Production หากผูกกับอินเทอร์เฟซที่ไม่ใช่ Loopback และการเชื่อมต่อระหว่างโหนดภายในทั้งหมดถูกเข้ารหัสด้วย WireGuard"
                  : "Termtrail maintains a zero-inbound-port attack surface. The edge firewall exposes zero listening TCP/UDP ports to the public internet. In production, server startup aborts unless bound strictly to a loopback interface (127.0.0.1 / ::1). Control-plane SSH and content ingest traverse an E2E-encrypted Tailscale WireGuard mesh."}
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
                  Figure 3.1 — Zero-Trust Network Perimeter: 0 open inbound router ports, loopback-enforced origin, and Tailscale WireGuard internal mesh.
                </p>
              </div>

              <h3>3.1 Port, Protocol &amp; Trust-Boundary Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Network Segment</th>
                      <th>Transport / Port</th>
                      <th>Exposure</th>
                      <th>Authentication &amp; Encryption</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Client ↔ Cloudflare Edge</td>
                      <td>HTTPS / HTTP/3 (<code>443/tcp,udp</code>)</td>
                      <td>Public Anycast</td>
                      <td>TLS 1.3, 1-year HSTS, Cloudflare WAF &amp; DDoS mitigation</td>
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
                      <td>Kernel loopback isolation; boot aborts if <code>HOST</code> is non-loopback in prod</td>
                    </tr>
                    <tr>
                      <td>Origin ↔ LINE Support Sidecars</td>
                      <td>SSE on <code>127.0.0.1:3300</code></td>
                      <td>Host Loopback Only</td>
                      <td>Bearer token verified via SHA-256 <code>crypto.timingSafeEqual()</code></td>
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
                      <td>Bound strictly to loopback; invoked only by local editorial/quiz workers</td>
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
          {/* CH 04 — COMPUTE TOPOLOGY, FLEET INVENTORY & FAULT ISOLATION         */}
          {/* =================================================================== */}
          {show("compute") && (
            <section id="compute" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">04</span>
                <h2>{isTh ? "โครงสร้างโหนดประมวลผลและการแยกความเสียหาย" : "Compute Topology, Fleet Inventory & Fault Isolation"}</h2>
              </div>

              <p>
                {isTh
                  ? "บทบาทการประมวลผลถูกแยกออกตามกายภาพเป็น 4 โหนด (Workload & Blast-Radius Isolation) เพื่อให้การถอดเสียงวิดีโอ การรันโมเดล LLM หรือการเข้ารหัสไฟล์สำรอง ไม่สามารถแย่งทรัพยากรหรือเพิ่ม Tail Latency ของการให้บริการนักศึกษาได้"
                  : "Compute workloads are physically segregated into four failure domains so batch GPU transcription, local 35B LLM inference, and nightly backup compression cannot induce CPU, memory, or I/O contention on the serving origin."}
              </p>

              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Node Role</th>
                      <th>Hardware Profile</th>
                      <th>Supervised Services / Daemons</th>
                      <th>Data Access Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Production Origin Node</strong></td>
                      <td>Dedicated Apple Silicon desktop server (always-on, UPS-backed, NVMe SSD)</td>
                      <td>
                        <code>launchd</code>: Node.js 24 origin (<code>:3300</code>), <code>cloudflared</code> tunnel,
                        <code>watchdog.sh</code> (60s probe), nightly <code>nas-backup.sh</code>, 5-min <code>nas-journal.sh</code>
                      </td>
                      <td>Live SQLite WAL database, <code>chmod 600</code> Secrets Vault, static client bundle</td>
                    </tr>
                    <tr>
                      <td><strong>Local AI &amp; Control Node</strong></td>
                      <td>Apple Silicon Workstation (128 GB Unified Memory, Metal GPU)</td>
                      <td>
                        <code>llama-server</code> (<code>127.0.0.1:9095</code>, <code>Qwen 4 35B-A3B Q8_0</code>, <code>-np 2</code>),
                        Editorial + Skeptic QA workers, Quiz Generator, 2-Lane LINE Sidecars
                      </td>
                      <td>Public lecture corpus &amp; support events; zero direct origin DB mutation outside verified deploy/ingest</td>
                    </tr>
                    <tr>
                      <td><strong>GPU Transcription Node</strong></td>
                      <td>Dual-GPU Compute Host (<code>56 GB</code> VRAM: 32 GB + 24 GB · <code>96 GB</code> DDR5 RAM)</td>
                      <td>
                        <code>gpu_arbiter</code> VRAM coordinator, Dual-Pass Whisper Thai ASR workers (<code>.worker-claim</code> atomic locks), FFmpeg splitter
                      </td>
                      <td>Public lecture audio/video corpus only; <strong>zero student PII</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Encrypted Backup Vault</strong></td>
                      <td>Dedicated RAID Storage Appliance (isolated private LAN)</td>
                      <td>SMB/NFS share storing AES-256 encrypted DMGs &amp; UUID-hashed Deletion Journal</td>
                      <td>Ciphertext-only; decryption passphrase is <strong>never</strong> present on NAS</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>4.1 Blast-Radius &amp; Graceful Degradation Matrix</h3>
              <ul>
                <li><strong>GPU Transcription Node Unavailable:</strong> Zero impact on serving API, authentication, summaries, or quizzes. Unclaimed audio jobs wait idempotently in queue until resumed via <code>.worker-claim</code>.</li>
                <li><strong>Local AI Control Node Unavailable:</strong> Zero impact on serving traffic or previously published academic content. LINE webhooks remain durable on Origin and emit automated acknowledgments.</li>
                <li><strong>Backup NAS Unavailable:</strong> Watchdog raises operator alert; Deletion Journal continues spooling locally on Origin and flushes automatically upon NAS reconnection.</li>
                <li><strong>Cloudflare PoP Degradation:</strong> <code>cloudflared</code> maintains redundant multi-PoP QUIC tunnels and reroutes automatically across regional edge nodes without dropping origin sessions.</li>
              </ul>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 05 — IDENTITY, AUTHENTICATION & SESSION LIFECYCLE                */}
          {/* =================================================================== */}
          {show("identity") && (
            <section id="identity" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">05</span>
                <h2>{isTh ? "การยืนยันตัวตนและวงจรชีวิตเซสชัน" : "Identity, Authentication & Session Lifecycle"}</h2>
              </div>

              <p>
                {isTh
                  ? "ระบบยืนยันตัวตนเป็นแบบ Passwordless 100% โดยพึ่งพา Google OAuth 2.0 และ Sign in with Apple เท่านั้น ไม่จัดเก็บรหัสผ่าน รูปโปรไฟล์ หรือชื่อ-นามสกุลจริงจากผู้ให้บริการ"
                  : "Termtrail is strictly passwordless, delegating credential verification exclusively to Google OAuth 2.0 and Sign in with Apple. Only a minimal internal account UUID, verified email address, and provider subject identifier are persisted—eliminating password-database compromise and credential-stuffing surfaces."}
              </p>

              <h3>5.1 Cryptographic Primitives &amp; Session Invariants</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Subsystem</th>
                      <th>Implementation Module</th>
                      <th>Cryptographic Specification</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Session Persistence</td>
                      <td><code>server/src/sessionStore.ts</code></td>
                      <td><code>SqliteSessionStore</code> in WAL SQLite; cookie flags: <code>HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000</code> (30d), HMAC-signed with 256-bit <code>SESSION_SECRET</code>.</td>
                    </tr>
                    <tr>
                      <td>Stateless OAuth <code>state</code></td>
                      <td><code>server/src/appleSignIn.ts</code></td>
                      <td>HMAC-SHA256 signed payload encoding <code>{`{ kind, challenge, iat, exp }`}</code> (10-minute TTL). Defends against CSRF and login fixation without relying on cross-site cookies during Apple's <code>POST form_post</code> callback.</td>
                    </tr>
                    <tr>
                      <td>Apple ID Token Verification</td>
                      <td><code>server/src/appleId.ts</code></td>
                      <td>RS256 JWT signature validated against cached Apple JWKS (<code>https://appleid.apple.com/auth/keys</code>), enforcing exact <code>iss</code>, <code>aud</code>, and non-expired <code>exp</code>.</td>
                    </tr>
                    <tr>
                      <td>Native / Cross-Site Redeem</td>
                      <td><code>server/src/appSignIn.ts</code></td>
                      <td>Capacitor iOS/Android auth runs in ASWebAuthenticationSession / Chrome Custom Tab, returning a single-use 60s code bound to a client-generated page challenge redeemed at <code>POST /api/auth/app/redeem</code>.</td>
                    </tr>
                    <tr>
                      <td>Constant-Time Comparison</td>
                      <td><code>server/src/auth.ts</code> &amp; <code>line.ts</code></td>
                      <td>All bearer tokens, webhook HMACs, and redeem codes are SHA-256 hashed on both sides and verified via Node's <code>crypto.timingSafeEqual()</code>.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>5.2 Challenge-Bound Session Redemption Wire Exchange</h3>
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
          {/* CH 06 — DATA GOVERNANCE, PII CLASSIFICATION & RETENTION (WIPEOUT)   */}
          {/* =================================================================== */}
          {show("data-governance") && (
            <section id="data-governance" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">06</span>
                <h2>{isTh ? "ธรรมาภิบาลข้อมูล การจำแนก PII และระยะเวลาจัดเก็บ" : "Data Governance, PII Classification & Retention (Wipeout)"}</h2>
              </div>

              <p>
                {isTh
                  ? "บทนี้ระบุรายการข้อมูลส่วนบุคคล (PII Inventory) ระดับชั้นความลับ ระยะเวลาจัดเก็บ (Retention TTL) ขอบเขตการส่งต่อข้อมูลไปยัง Subprocessor และกลไกการลบข้อมูลอย่างถาวรตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) ซึ่งทุกข้อกำหนดถูกบังคับด้วย Unit Test อัตโนมัติก่อนการ Deploy ทุกครั้ง"
                  : "This chapter defines Termtrail's formal data classification taxonomy, PII inventory, explicit non-collection invariants, subprocessor egress boundaries, and automated wipeout/retention TTLs under Thailand's Personal Data Protection Act B.E. 2562 (PDPA). Every invariant below is enforced in CI by static and runtime tests in server/test/."}
              </p>

              <div className="docs-callout">
                <strong>Explicit Non-Collection Invariants (Verified by Static Source Scans)</strong>
                <p>
                  Termtrail <strong>never collects, stores, or logs</strong>: passwords, Thai National IDs, university student ID
                  numbers, legal names, profile images, phone numbers, home addresses, GPS coordinates, or third-party advertising
                  identifiers. Static tests scan every file under <code>client/src/</code> and fail the build if restricted
                  profile-image or display-name identifiers are introduced.
                </p>
              </div>

              <h3>6.1 Data Classification &amp; PII Inventory Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Tier</th>
                      <th>Data Class &amp; Storage Tables</th>
                      <th>Exact Persisted Fields</th>
                      <th>Protection &amp; Access Control</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Tier 3 · Direct PII</strong></td>
                      <td>Account Identity (<code>users</code>, <code>user_identities</code>)</td>
                      <td>Internal UUID, verified email (or Apple Private Relay email), OAuth provider <code>sub</code>, consent timestamps</td>
                      <td>Loopback SQLite WAL; <code>ON DELETE CASCADE</code>; <code>PRAGMA secure_delete = ON</code>; AES-256 encrypted off-NAS backups</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 2 · User Academic State</strong></td>
                      <td>Personal Study Graph (<code>enrollments</code>, <code>passed_courses</code>, <code>study_plan_*</code>, <code>lecture_annotations</code>, <code>quiz_attempts</code>)</td>
                      <td>Selected major/entry cohort, enrolled/passed course codes, private notes/sketches, quiz progress</td>
                      <td>Scoped strictly by authenticated session <code>user_id</code>; 1-click JSON export (<code>accountExport.ts</code>); 1-click cascade erase + client cache wipe (<code>forgetThisDevice()</code>)</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 2 · Ephemeral Credentials</strong></td>
                      <td>Sessions, Push &amp; Calendar Tokens (<code>sessions</code>, <code>push_subscriptions</code>, <code>calendar_feeds</code>)</td>
                      <td>Signed session blob, WebPush endpoint/keys, revocable capability token for <code>.ics</code></td>
                      <td><code>HttpOnly; Secure; SameSite=Lax</code>; zero notification text sent to push relays; instant token revocation &amp; cascade delete</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 1 · Support Telemetry</strong></td>
                      <td>LINE Support &amp; Diagnostics (<code>line_support_contacts</code>, <code>site_stats</code>)</td>
                      <td>LINE opaque <code>userId</code>, inbound support message, anonymized route latency/5xx counters</td>
                      <td>HMAC-verified ingestion; strictly separated from student academic accounts; zero cross-linking unless voluntarily provided by student</td>
                    </tr>
                    <tr>
                      <td><strong>Tier 0 · Public Catalog</strong></td>
                      <td>University Curriculum &amp; Lecture Corpus (<code>programmes</code>, <code>courses</code>, <code>lecture_summaries</code>, <code>lecture_quizzes</code>)</td>
                      <td>Public course schedules, degree rules, verified lecture digests, practice MCQs</td>
                      <td>Contains zero student PII; raw transcript tables further protected by SQLite <code>PRIVATE_TABLES</code> authorizer</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>6.2 Storage Duration, Retention TTLs &amp; Automated Wipeout Schedule</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Data Category</th>
                      <th>Active Retention / TTL</th>
                      <th>Wipeout Mechanism &amp; Disk Sanitization</th>
                      <th>Hard Purge Ceiling</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Live Account &amp; Academic Graph</td>
                      <td>Active until user-initiated deletion</td>
                      <td><code>POST {ACCOUNT_DELETE_ENDPOINT}</code> executes FK <code>ON DELETE CASCADE</code> + <code>PRAGMA secure_delete = ON</code> (zero-fills freed B-tree pages) + client <code>forgetThisDevice()</code></td>
                      <td><code>&lt; 1 second</code> (live DB &amp; device)</td>
                    </tr>
                    <tr>
                      <td>Authenticated Sessions</td>
                      <td><code>30 days</code> TTL</td>
                      <td>Expired rows swept automatically by <code>SqliteSessionStore</code>; deleted immediately on sign-out or account erasure</td>
                      <td><code>30 days</code> (immediate on logout)</td>
                    </tr>
                    <tr>
                      <td>OAuth <code>state</code> &amp; Native Redeem Codes</td>
                      <td><code>10 minutes</code> (HMAC) · <code>60 seconds</code> (redeem)</td>
                      <td>Stateless expiry / single-use atomic consumption upon redemption</td>
                      <td><code>&le; 10 minutes</code></td>
                    </tr>
                    <tr>
                      <td>Pending Push Reminders</td>
                      <td>Until delivered or <code>24 hours</code></td>
                      <td>Deleted immediately after <code>POST /api/push/pending</code> acknowledgment</td>
                      <td><code>&le; 24 hours</code></td>
                    </tr>
                    <tr>
                      <td>Encrypted Off-Host Backups (NAS)</td>
                      <td><code>6 days</code> rolling window (<code>D+6</code> auto-prune)</td>
                      <td>Nightly <code>nas-backup.sh</code> prunes encrypted DMGs older than 6 days; satisfies 14-day PDPA backup erasure SLA with 8-day safety buffer</td>
                      <td><code>&le; 14 days</code> (target <code>6 days</code>)</td>
                    </tr>
                    <tr>
                      <td>Deletion Journal (<code>deletionJournal.ts</code>)</td>
                      <td><code>14 days</code> (matching backup window)</td>
                      <td>Stores <strong>SHA-256 hashed account UUIDs only (zero PII)</strong>; replayed on any restore to prevent deleted-account resurrection, then rotated</td>
                      <td><code>14 days</code></td>
                    </tr>
                    <tr>
                      <td>SQLite Free Pages / WAL</td>
                      <td>Continuous zero-fill + scheduled <code>VACUUM</code></td>
                      <td><code>PRAGMA secure_delete = ON</code> zeroes deleted bytes inline; <code>dbMaintenance.ts</code> runs periodic <code>VACUUM</code> to reclaim slack space</td>
                      <td>Immediate zero-fill on <code>DELETE</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>6.3 Subprocessor Egress Boundary Table</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>External Party</th>
                      <th>Exact Data Transmitted</th>
                      <th>Data Strictly Withheld</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Cloudflare (Edge CDN/WAF)</td>
                      <td>HTTPS transport metadata &amp; TLS-terminated HTTP requests</td>
                      <td>Database files, backup encryption keys, internal worker traffic</td>
                    </tr>
                    <tr>
                      <td>Google / Apple (Identity)</td>
                      <td>OAuth authorization redirect &amp; token exchange</td>
                      <td>Enrolled courses, grades, notes, quizzes, study plans</td>
                    </tr>
                    <tr>
                      <td>APNs / FCM / Mozilla Push</td>
                      <td>Empty VAPID P-256 wake ping (<code>0 bytes</code> user content)</td>
                      <td>Course codes, exam rooms, notification titles/bodies</td>
                    </tr>
                    <tr>
                      <td>LINE Platform</td>
                      <td>Reply text to students who initiate chat on LINE OA</td>
                      <td>Termtrail account DB, email addresses, academic history</td>
                    </tr>
                    <tr>
                      <td>Third-Party Font / Ad / LLM Clouds</td>
                      <td><strong>None (0 requests)</strong> — fonts self-hosted via <code>@fontsource</code>; AI runs locally on <code>Qwen 4 35B-A3B</code></td>
                      <td>100% of student IP addresses, prompts, and transcripts</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 07 — SECURITY CONTROLS, THREAT MITIGATIONS & SECRETS MANAGEMENT  */}
          {/* =================================================================== */}
          {show("security") && (
            <section id="security" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">07</span>
                <h2>{isTh ? "มาตรการความปลอดภัย การป้องกันภัยคุกคาม และความลับ" : "Security Controls, Threat Mitigations & Secrets Management"}</h2>
              </div>

              <h3>7.1 Threat-to-Control Defense-in-Depth Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Threat Vector</th>
                      <th>Engineering Mitigation</th>
                      <th>Verification Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Origin Bypass / Protocol Downgrade</td>
                      <td>Production boot aborts if <code>HOST</code> is non-loopback; <code>trust proxy = 1</code>; HTTP→HTTPS 301 via <code>X-Forwarded-Proto</code>; <code>Strict-Transport-Security: max-age=31536000</code>.</td>
                      <td><code>server/src/transport.ts</code></td>
                    </tr>
                    <tr>
                      <td>Push Relay Content Interception</td>
                      <td><strong>Zero-Payload VAPID Push:</strong> Relays receive empty wake pings only; <code>push-sw.js</code> pulls reminder content directly over authenticated HTTPS (<code>POST /api/push/pending</code>).</td>
                      <td><code>server/src/push.ts</code> · <code>push-sw.js</code></td>
                    </tr>
                    <tr>
                      <td>Shared-Device Residual Cache Leak</td>
                      <td>Account sign-out, reset, and deletion invoke <code>forgetThisDevice()</code> to purge Cache Storage and offline copies in one centralized module (with 2s stuck-cache timeout guard).</td>
                      <td><code>server/test/offlineCopy.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>Raw Transcript Data Leakage</td>
                      <td>SQLite connection authorizer enforces a strict <code>PRIVATE_TABLES</code> deny-list on student query paths and quiz generation scripts.</td>
                      <td><code>server/test/privateTranscripts.test.ts</code></td>
                    </tr>
                    <tr>
                      <td>Unauthorized AI Data Processing</td>
                      <td>Explicit per-account opt-in recorded in <code>aiConsent.ts</code> before any AI-assisted feature activates; revocable at any time.</td>
                      <td><code>server/src/aiConsent.ts</code></td>
                    </tr>
                    <tr>
                      <td>Physical Theft of Backup Media</td>
                      <td>Nightly SQLite backups are client-side AES-256 encrypted before leaving Origin; decryption passphrase is never written to the NAS.</td>
                      <td><code>deploy/nas-backup.sh</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>7.2 Secrets Vault &amp; Key Custody Policy</h3>
              <p>
                All production secrets reside exclusively in a host-local environment vault on the Production Origin Node restricted by POSIX <code>chmod 600</code> (owner read/write only). Credentials are never committed to Git, never mounted into GPU workers, and never replicated onto the Backup NAS:
              </p>
              <ul>
                <li><code>SESSION_SECRET</code> — 256-bit CSPRNG key signing session cookies and stateless OAuth/Apple <code>state</code> HMACs.</li>
                <li><code>GOOGLE_CLIENT_SECRET</code> &amp; <code>APPLE_PRIVATE_KEY</code> — OAuth 2.0 / Sign in with Apple ES256 credentials.</li>
                <li><code>VAPID_PUBLIC_KEY</code> / <code>VAPID_PRIVATE_KEY</code> — P-256 ECDSA keypair authenticating zero-payload push wake pings.</li>
                <li><code>LINE_CHANNEL_SECRET</code> / <code>LINE_CHANNEL_ACCESS_TOKEN</code> — Raw-body HMAC-SHA256 webhook verification &amp; Reply API auth.</li>
                <li><code>BACKUP_DMG_PASSPHRASE</code> — Off-NAS AES-256 passphrase stored only on Origin and sealed offline operator recovery sheet.</li>
              </ul>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 08 — DISASTER RECOVERY, BACKUP ARCHITECTURE & RPO/RTO RUNBOOK    */}
          {/* =================================================================== */}
          {show("disaster-recovery") && (
            <section id="disaster-recovery" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">08</span>
                <h2>{isTh ? "การกู้คืนระบบ แผนสำรองข้อมูล และ RPO/RTO" : "Disaster Recovery, Backup Architecture & RPO/RTO Runbook"}</h2>
              </div>

              <p>
                {isTh
                  ? "แผนการสำรองข้อมูลและการกู้คืนระบบ (DR) ถูกออกแบบให้แก้ปัญหาสำคัญ 2 ประการพร้อมกัน: (1) กู้คืนบริการได้ภายในไม่ถึง 30 นาทีแม้ฮาร์ดแวร์หลักเสียหายทั้งหมด และ (2) รับประกันว่าบัญชีที่นักศึกษาสั่งลบไปแล้วจะไม่มีวันฟื้นคืนชีพ (Zero-Resurrection Guarantee) เมื่อมีการ Restore จากไฟล์สำรองย้อนหลัง"
                  : "Termtrail's Disaster Recovery architecture solves two competing constraints simultaneously: sub-30-minute cold recovery from total host loss, and a cryptographic Zero-Resurrection Guarantee ensuring no PDPA-deleted account can ever reappear when restoring an older nightly backup."}
              </p>

              <h3>8.1 Recovery Objectives (RPO / RTO) &amp; Backup Cadence</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Artifact</th>
                      <th>Backup Mechanism &amp; Cadence</th>
                      <th>RPO</th>
                      <th>RTO (Cold Standby)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Primary SQLite WAL DB</td>
                      <td>Nightly <code>nas-backup.sh</code>: SQLite online backup API → <code>PRAGMA quick_check</code> → AES-256 encrypted compressed DMG → LAN NAS (pruned at <code>D+6</code>)</td>
                      <td><code>&le; 24 hours</code></td>
                      <td><code>&lt; 30 minutes</code></td>
                    </tr>
                    <tr>
                      <td>PDPA Deletion Journal</td>
                      <td><code>nas-journal.sh</code> every <code>5 minutes</code>: appends SHA-256 hashed deleted account UUIDs (zero PII) to encrypted NAS journal</td>
                      <td><code>&le; 5 minutes</code></td>
                      <td>Replayed automatically during DB restore (<code>&lt; 5 seconds</code>)</td>
                    </tr>
                    <tr>
                      <td>Application Code &amp; Migrations</td>
                      <td>Immutable Git repository (versioned idempotent SQL migrations) + deterministic <code>package-lock.json</code></td>
                      <td><code>0</code> (every commit)</td>
                      <td><code>&lt; 5 minutes</code> (<code>npm ci &amp;&amp; npm run build</code>)</td>
                    </tr>
                    <tr>
                      <td>Verified Lecture &amp; Quiz Corpus</td>
                      <td>Replicated across Local AI Node + NAS corpus share with SHA-256 <code>approval.json</code> manifests</td>
                      <td><code>0</code> (multi-node copy)</td>
                      <td><code>&lt; 10 minutes</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>8.2 Failure-Mode Recovery Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Failure Scenario</th>
                      <th>Detection Signal</th>
                      <th>Automated / Operator Recovery Procedure</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Bad Application Release</td>
                      <td>Non-200 from <code>127.0.0.1:3300/api/health</code> or failed Vitest gate</td>
                      <td><code>deploy/update.sh</code> aborts before cutover (or restores <code>dist.prev</code> automatically in &lt; 5s).</td>
                    </tr>
                    <tr>
                      <td>Process Crash / OOM</td>
                      <td><code>launchd</code> KeepAlive + 60s <code>watchdog.sh</code> probe</td>
                      <td><code>launchd</code> respawns Node.js immediately; SQLite WAL recovers atomically on open with zero committed-write loss.</td>
                    </tr>
                    <tr>
                      <td>Total Origin Host Loss</td>
                      <td>Cloudflare tunnel disconnect alert + external health monitor</td>
                      <td>Provision standby Apple Silicon node → restore secrets vault → execute Section 8.3 Cold Restore + Deletion Journal Replay → bind <code>cloudflared</code> tunnel.</td>
                    </tr>
                    <tr>
                      <td>Secret / Credential Compromise</td>
                      <td>Anomalous audit logs or suspected key exposure</td>
                      <td>Rotate compromised key in <code>chmod 600</code> vault → restart origin → invalidate sessions (rotating <code>SESSION_SECRET</code> forces clean OAuth re-auth).</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>8.3 Zero-Resurrection Cold-Restore Runbook</h3>
              <CodeBlock
                label="SRE Cold-Restore Procedure — Decrypt, Integrity Verify & Replay Deletion Journal"
                code={`# 1. Mount & decrypt latest verified AES-256 DMG using off-NAS passphrase
hdiutil attach /Volumes/backup-vault/termtrail-YYYY-MM-DD.dmg -passphrase-file /secure/backup.key
cp /Volumes/TermtrailBackup/studyos.db ~/termtrail/data/studyos.db

# 2. Verify physical B-tree and foreign-key integrity BEFORE serving traffic
sqlite3 ~/termtrail/data/studyos.db "PRAGMA integrity_check; PRAGMA foreign_key_check;"

# 3. Replay encrypted Deletion Journal (guarantees 0 PDPA-deleted accounts resurrect)
node server/dist/cli/replayDeletionJournal.js \\
  --db ~/termtrail/data/studyos.db \\
  --journal /Volumes/backup-vault/deletion-journal.enc

# 4. Zero-fill purged pages, start loopback origin, verify /api/health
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
                  ? "คู่สัญญา Request/Response ระดับ HTTP/1.1 Wire Format ของ Endpoint หลักในระบบ ทุกเส้นทางใช้ JSON UTF-8 ยกเว้นฟีดปฏิทินที่ใช้ text/calendar (RFC 5545)"
                  : "Canonical HTTP/1.1 wire contracts for Termtrail's primary runtime endpoints. Authenticated routes consume the HttpOnly signed session cookie unless explicitly governed by a capability token (iCalendar) or raw-body HMAC signature (LINE webhook)."}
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

              <h3>9.2 Session Introspection — <code>GET /api/auth/me</code></h3>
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

              <h3>9.3 Zero-Payload Push Pull — <code>POST /api/push/pending</code></h3>
              <div className="docs-code-pair">
                <CodeBlock
                  method="POST"
                  methodClass="docs-m-post"
                  label="/api/push/pending (Invoked by Service Worker after empty VAPID wake)"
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

              <h3>9.5 Grounded Lecture Digest — <code>GET /api/lectures/summaries/:code/:no</code></h3>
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

              <h3>9.6 Adaptive Quiz Initialization — <code>POST /api/lecture-quizzes/start</code></h3>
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
                  label="Response · Answer-Key-Stripped Payload"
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

              <h3>9.7 LINE OA Webhook Ingestion — <code>POST /api/line/webhook</code></h3>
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

              <h3>9.8 Irreversible Account Wipeout — <code>POST {ACCOUNT_DELETE_ENDPOINT}</code></h3>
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
                  label="Response · Cascade Erase + Deletion Journal + Device Wipe"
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
          {/* CH 10 — OFFLINE COMPUTE PIPELINES & DETERMINISTIC QUALITY GATES     */}
          {/* =================================================================== */}
          {show("pipelines") && (
            <section id="pipelines" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">10</span>
                <h2>{isTh ? "ท่อประมวลผลออฟไลน์และเกณฑ์ตรวจสอบเชิงกำหนด" : "Offline Compute Pipelines & Deterministic Quality Gates"}</h2>
              </div>

              <p>
                {isTh
                  ? "ท่อผลิตเนื้อหาการเรียนรู้ทั้งหมดทำงานแบบออฟไลน์บนฮาร์ดแวร์ภายใน 100% ด้วย Dual-Pass Whisper และ Local Qwen 4 35B-A3B พร้อมด่านตรวจสอบเชิงกำหนด (Deterministic Audit Gates) และลายเซ็น SHA-256 ก่อนนำเข้าฐานข้อมูล Production"
                  : "All speech-to-text transcription, editorial summarization, and MCQ generation execute asynchronously on self-hosted local silicon. No generated artifact can enter production SQLite without passing deterministic lexical grounding audits, key-blind Skeptic QA, and SHA-256 approval hash checks."}
              </p>

              <h3>10.1 Local <code>Qwen 4 35B-A3B</code> Inference Runtime Specification</h3>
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

              <h3>10.2 Pipeline Stages &amp; Immutability Gates</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Stage</th>
                      <th>Worker / Executable</th>
                      <th>Artifact Transform</th>
                      <th>Blocking Verification Gate</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>1. Speech-to-Text</td>
                      <td>GPU Dual-Pass Whisper Worker</td>
                      <td>Lecture audio → 20s timestamped Thai chunks</td>
                      <td>Atomic <code>.worker-claim</code> lock prevents duplicate work; second pass reconciles low-confidence segments</td>
                    </tr>
                    <tr>
                      <td>2. Grounded Summary</td>
                      <td><code>qwen4_editorial.py</code> + <code>create_approved_summary.py</code></td>
                      <td>Transcript chunks → structured Thai study guide</td>
                      <td><code>ground_audit.py</code> enforces lexical grounding &ge; 0.80 &amp; exact verbatim timestamps; zero stray English tokens</td>
                    </tr>
                    <tr>
                      <td>3. Skeptic QA Gate</td>
                      <td>Independent Reviewer + <code>approval.json</code></td>
                      <td>Draft summary → SHA-256 signed approval</td>
                      <td>Ingest refuses any payload whose SHA-256 digest disagrees with <code>approval.json</code> / <code>summary-review.json</code></td>
                    </tr>
                    <tr>
                      <td>4. Quiz Synthesis</td>
                      <td><code>lecture-quiz-bank.py --local-qwen</code> + <code>lecture-quiz-review.mjs</code></td>
                      <td>Approved transcript → 25–30 MCQ bank</td>
                      <td>Key-blind Skeptic solve (reviewer answers without seeing key), cross-course dedup, verbatim source quotes</td>
                    </tr>
                    <tr>
                      <td>5. Support Sidecars</td>
                      <td>Lane 1 Triage (SSE) + Lane 2 Engineer</td>
                      <td>LINE webhook → verified hotfix + live deploy</td>
                      <td>Lane 1 replies &lt; 60s via free Reply Token; Lane 2 runs <code>npm run build</code> + full Vitest suite prior to cutover</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 11 — ARCHITECTURAL HARDENING & FUTURE-STATE ROADMAP              */}
          {/* =================================================================== */}
          {show("hardening") && (
            <section id="hardening" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">11</span>
                <h2>{isTh ? "แผนยกระดับความมั่นคงและสถาปัตยกรรมในอนาคต" : "Architectural Hardening & Future-State Roadmap"}</h2>
              </div>

              <p>
                {isTh
                  ? "บทนี้ระบุจุดอ่อนเชิงโครงสร้างที่รับรู้อยู่ในสถาปัตยกรรมปัจจุบันอย่างตรงไปตรงมา พร้อมแนวทางยกระดับ (Hardening) ตามลำดับความสำคัญ (P0–P2) และเงื่อนไขเชิงปริมาณ (Promotion Trigger) ที่กำหนดว่าเมื่อใดควรลงทุนเพิ่ม เพื่อหลีกเลี่ยงการสร้างความซับซ้อนเกินจำเป็นในช่วงเริ่มต้น ขณะเดียวกันก็ยืนยันได้ว่ามีเส้นทางขยายตัวระดับองค์กรรองรับชัดเจน"
                  : "No production architecture is static. This chapter documents known single-node trade-offs in Termtrail's current topology alongside a trigger-driven hardening roadmap prioritized by blast radius (P0–P2). Each initiative has a defined engineering trigger so operational complexity is introduced only when justified by risk or scale."}
              </p>

              <div className="docs-callout">
                <strong>Engineering Director Review Principle: Honest Trade-Offs Over Premature Complexity</strong>
                <p>
                  Termtrail intentionally launches as a hardened single-origin monolith to maximize iteration velocity and
                  eliminate distributed-systems failure modes. The highest-leverage next investments are <strong>geographic
                  off-site backup durability</strong>, <strong>automated restore verification</strong>, and <strong>zero-logout
                  key rotation</strong>—before any database sharding or microservice decomposition is warranted.
                </p>
              </div>

              <h3>11.1 Prioritized Hardening &amp; Evolution Matrix</h3>
              <div className="docs-table-wrap">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Priority &amp; Initiative</th>
                      <th>Current Architectural Gap</th>
                      <th>Target Future-State Design</th>
                      <th>Promotion Trigger</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>P0 · Geo-Redundant Encrypted WAL Streaming</strong></td>
                      <td>Nightly encrypted DMG targets a local LAN NAS in the same physical facility (<code>RPO &le; 24h</code>; single-site physical hazard).</td>
                      <td>Continuous client-side encrypted WAL replication (e.g., Litestream + <code>age</code>/AES-256) to a geographically separate Thailand-region object store with identical <code>D+6</code> lifecycle pruning and Deletion Journal replay — cutting RPO to <code>&lt; 60 seconds</code>.</td>
                      <td>Immediate post-launch priority</td>
                    </tr>
                    <tr>
                      <td><strong>P0 · Automated DR GameDays &amp; Canary Restore Checks</strong></td>
                      <td><code>PRAGMA quick_check</code> runs nightly, but full cold restore and Deletion Journal replay remain an operator-executed runbook.</td>
                      <td>Automated weekly ephemeral restore job decrypting the latest backup into an isolated sandbox, verifying <code>PRAGMA integrity_check</code>, replaying the Deletion Journal, asserting <code>0</code> resurrected synthetic canary UUIDs, and emitting a signed pass/fail heartbeat.</td>
                      <td>Immediate post-launch priority</td>
                    </tr>
                    <tr>
                      <td><strong>P1 · Active-Passive Warm Standby &amp; Dual-ISP Uplink</strong></td>
                      <td>Single Production Origin Node behind one primary fiber uplink; host hardware or ISP failure requires cold standby cutover (<code>RTO &lt; 30m</code>).</td>
                      <td>Warm standby Apple Silicon node paired with redundant fiber + 5G/LTE uplink and dual <code>cloudflared</code> connectors tracking the WAL stream, lowering host/ISP failover RTO to <code>&lt; 2 minutes</code> (<code>99.95%</code> availability target).</td>
                      <td>Sustained peak exam-week concurrency or institutional SLA adoption</td>
                    </tr>
                    <tr>
                      <td><strong>P1 · Dual-Key Rotation &amp; Hardware-Backed Secrets Custody</strong></td>
                      <td>Secrets stored in host-local <code>chmod 600</code> env file; rotating <code>SESSION_SECRET</code> invalidates all active sessions simultaneously.</td>
                      <td>Dual-key verification ring (<code>SIGNING_KEY_CURRENT</code> + <code>PREVIOUS</code>) enabling zero-logout 90-day session key rotation, plus macOS Secure Enclave / Keychain custody for off-NAS backup passphrases and OAuth/LINE credentials.</td>
                      <td>First 90-day security hygiene cycle</td>
                    </tr>
                    <tr>
                      <td><strong>P2 · Strict Nonce CSP, Origin Rate Limiting &amp; Tamper-Evident Audit Log</strong></td>
                      <td>Abuse protection relies primarily on Cloudflare WAF; lacks strict nonce-based CSP headers and origin-layer per-route token buckets.</td>
                      <td>Enforce strict <code>Content-Security-Policy</code> (<code>default-src 'self'</code>), origin-side sliding-window rate limiters on <code>/api/auth/*</code> and <code>/api/line/webhook</code>, and hash-chained append-only admin audit logs.</td>
                      <td>Pre-institutional security audit</td>
                    </tr>
                    <tr>
                      <td><strong>P2 · Authoritative Registrar Feed &amp; Automated Drift Detection</strong></td>
                      <td>Timetable and room accuracy relies on public university publications augmented by rapid student LINE reports (<code>&lt; 15 min</code> hotfix MTTR).</td>
                      <td>Read-only signed feed integration with University Registrar / Faculty systems plus a nightly diff detector flagging room, instructor, or exam-date drift before students observe stale entries.</td>
                      <td>Formal university IT partnership</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h3>11.2 Scale Ceiling &amp; Read-Replica Migration Path</h3>
              <p>
                {isTh
                  ? "ฐานข้อมูล SQLite WAL บน Apple Silicon NVMe สามารถรองรับคำขออ่านได้หลายหมื่นครั้งต่อวินาทีโดยยังไม่ถึงคอขวด หากจำนวนการเขียนพร้อมกัน (Write Concurrency) ในช่วงลงทะเบียนเรียนหรือสอบปลายภาคเข้าใกล้ขีดจำกัด Single-Writer ระบบสามารถขยายออกได้โดยไม่เปลี่ยนสัญญา API ผ่าน 2 ขั้นตอน: (1) แยก Read-Only Edge/Standby Replicas สำหรับ Catalog และ Lecture Summaries (ซึ่งเป็นข้อมูลเกือบทั้งหมดของทราฟฟิก) และ (2) ย้ายเฉพาะตาราง User Write State ไปยัง Managed PostgreSQL ภายในภูมิภาคประเทศไทยเมื่อ Write Lock Contention p95 เกิน 10 ms"
                  : "Because ~95% of Termtrail traffic is read-only curriculum, timetable, and study-guide queries, a single NVMe-backed SQLite WAL origin provides substantial vertical headroom. If write lock contention during peak enrollment windows ever exceeds a sustained 10 ms p95 threshold, the modular repository boundary allows a two-step non-breaking migration: (1) offload read-only catalog/summary traffic to replicated SQLite read nodes, and (2) migrate mutable user-state tables to Thailand-region PostgreSQL behind the existing Express service contracts."}
              </p>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 12 — SEQUENCE FLOWS (RUNTIME & ASYNCHRONOUS)                     */}
          {/* =================================================================== */}
          {show("flows") && (
            <section id="flows" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">12</span>
                <h2>{isTh ? "แผนภาพลำดับการทำงาน (Runtime และ Async)" : "Sequence Flows (Runtime & Asynchronous)"}</h2>
              </div>

              <p>
                {isTh
                  ? "แผนภาพลำดับการทำงานถูกแยกชัดเจนระหว่าง (1) Interactive Runtime Paths ที่เกิดจากผู้ใช้โดยตรง และ (2) Asynchronous & DR Paths เบื้องหลัง เพื่อให้ง่ายต่อการตรวจสอบ Latency และขอบเขตความล้มเหลว"
                  : "Execution sequences are separated into synchronous/interactive customer-facing paths and asynchronous offline/compliance paths so reviewers can audit tail latency, security boundaries, and failure modes independently."}
              </p>

              <h3>12.1 Interactive Runtime Paths (Auth · Zero-Payload Push · 5-Min LINE Hotfix)</h3>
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
                      title: "FLOW C · LINE OA STUDENT BUG REPORT → VERIFIED LIVE CUTOVER (5–10 MIN MTTR)",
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
                  Figure 12.1 — Interactive Runtime Paths: Passwordless Auth, Zero-Payload Push, and Event-Driven LINE Hotfix Loop.
                </p>
              </div>

              <h3>12.2 Asynchronous Compute &amp; Disaster Recovery Paths</h3>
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
                  Figure 12.2 — Asynchronous Compute &amp; DR Paths: Local Qwen 4 Content Factory and PDPA Zero-Resurrection Disaster Recovery.
                </p>
              </div>
            </section>
          )}

          {/* =================================================================== */}
          {/* CH 13 — VERIFICATION, RELEASE ENGINEERING, TELEMETRY & STANDARDS    */}
          {/* =================================================================== */}
          {show("release") && (
            <section id="release" className="docs-section">
              <div className="docs-sec-head">
                <span className="docs-sec-num">13</span>
                <h2>{isTh ? "การทดสอบ Release Engineering การเฝ้าระวัง และมาตรฐาน" : "Verification, Release Engineering, Telemetry & Standards"}</h2>
              </div>

              <h3>13.1 Release Gate &amp; Atomic Cutover Pipeline</h3>
              <p>
                Every production release executes <code>deploy/update.sh</code> on the Production Origin Node. No build artifact is swapped into live serving until TypeScript compilation, Vite bundling, and the full automated Vitest regression suite (covering PDPA invariants, SQLite isolation, OAuth/Apple crypto, offline cache wipe, and curriculum rules) pass cleanly:
              </p>

              <CodeBlock
                label="deploy/update.sh — Atomic Build, Test & Zero-Downtime Cutover"
                code={`git fetch origin && git reset --hard origin/main
npm ci --prefer-offline
npm run build                        # Compiles React 19 SPA into client/dist.next + server tsc
npx vitest run                       # Full regression gate (PDPA, Auth, SQL isolation, Audit)
mv client/dist client/dist.prev && mv client/dist.next client/dist
launchctl kickstart -k gui/$(id -u)/com.termtrail.app
curl -fsS http://127.0.0.1:3300/api/health   # Automatic rollback to dist.prev if non-200`}
              />

              <h3>13.2 Telemetry &amp; Cross-Platform Rollout</h3>
              <ul>
                <li><strong>Origin Watchdog (<code>watchdog.sh</code>):</strong> Probes <code>127.0.0.1:3300/api/health</code> every 60s; tracks Node RSS, event-loop p95 latency, host memory pressure, and 5xx rates.</li>
                <li><strong>Cookie-Free Edge Telemetry:</strong> Cloudflare GraphQL metrics feed <code>/stats</code> (uniques, cache hit ratio, status distribution) without client-side tracking cookies or analytics SDKs.</li>
                <li><strong>Unified Web/Native Propagation:</strong> Because iOS and Android binaries wrap the live HTTPS origin via Capacitor 8, verified web releases propagate atomically across Web, iOS, and Android with zero version skew.</li>
              </ul>

              <h3>13.3 Authoritative External Specifications &amp; Standards</h3>
              <p>
                {isTh
                  ? "เอกสารมาตรฐานสากลและข้อกำหนดทางเทคนิคหลักที่ Termtrail ยึดถือในการออกแบบ:"
                  : "Primary RFCs, platform security specifications, and regulatory standards governing this design:"}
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
