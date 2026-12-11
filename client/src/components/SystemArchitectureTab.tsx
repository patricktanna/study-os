import { useRef, useState } from 'react';
import type { Lang } from '../i18n.tsx';
import './SystemArchitectureTab.css';

type DiagramKind = 'tiered' | 'network' | 'swimlane';
type FocusFilter = 'all' | 'pdpa' | 'keys' | 'ai';
type SwimScenarioId = 'student' | 'support' | 'pdpa' | 'content' | 'security';
type SwimCategory = 'customer' | 'nonfunctional';

type Bi = { en: string; th: string };

type GlossaryKey =
  | 'client'
  | 'server'
  | 'api_schema'
  | 'capacitor'
  | 'push_vapid'
  | 'tls_hsts'
  | 'waf_tunnel'
  | 'oauth_jwks'
  | 'pdpa_aes'
  | 'sqlite_wal'
  | 'webhook_hmac'
  | 'sse'
  | 'worker_queue'
  | 'vpn_mesh'
  | 'local_llm';

interface GlossaryEntry {
  term: Bi;
  plain: Bi;
  resources: Array<{ title: Bi; source: string; url: string }>;
}

const GLOSSARY: Record<GlossaryKey, GlossaryEntry> = {
  client: {
    term: { en: 'Client / Frontend (SPA)', th: 'Client / Frontend (SPA)' },
    plain: {
      en: 'The screen and app running on a student’s phone or browser. It sends requests to the server and displays the results — never touching the database directly.',
      th: 'หน้าจอและแอปที่ทำงานบนมือถือหรือเบราว์เซอร์ของนักศึกษา ทำหน้าที่รับคำสั่งจากผู้ใช้แล้วส่งคำขอ (Request) ไปยัง Server โดยไม่เข้าถึงฐานข้อมูลโดยตรง',
    },
    resources: [
      { title: { en: 'How the Web Works (MDN Thai)', th: 'เว็บทำงานอย่างไร: Client, Server, DNS & HTTP (MDN ภาษาไทย)' }, source: 'MDN Web Docs (TH)', url: 'https://developer.mozilla.org/th/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works' },
      { title: { en: 'BorntoDev Tech Blog (Thai)', th: 'บทความพื้นฐาน Client-Server & การพัฒนาซอฟต์แวร์ (BorntoDev)' }, source: 'BorntoDev (TH)', url: 'https://www.borntodev.com/blog/' },
    ],
  },
  server: {
    term: { en: 'Origin Server / Backend', th: 'Origin Server / Backend' },
    plain: {
      en: 'The 24/7 computer (our Mac mini) that verifies who is logged in, enforces rules, reads/writes the database, and sends answers back to the Client.',
      th: 'เครื่องคอมพิวเตอร์หลังบ้าน (Mac mini) ที่เปิดตลอด 24 ชม. คอยตรวจสิทธิ์ล็อกอิน คุมกฎธุรกิจ อ่าน-เขียนฐานข้อมูล แล้วส่งผลลัพธ์กลับไปยังหน้าจอ Client',
    },
    resources: [
      { title: { en: 'Client-Server Overview (MDN)', th: 'ภาพรวมสถาปัตยกรรม Client-Server (MDN)' }, source: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Server-side/First_steps/Client-Server_overview' },
      { title: { en: 'BorntoDev Backend Guides (Thai)', th: 'เรียนรู้ Backend & Server สำหรับผู้เริ่มต้น (BorntoDev)' }, source: 'BorntoDev (TH)', url: 'https://www.borntodev.com/blog/' },
    ],
  },
  api_schema: {
    term: { en: 'REST API & Schema Validation', th: 'REST API & Schema Validation' },
    plain: {
      en: 'An API is the structured menu of commands between Client and Server (GET, POST, DELETE). Schema validation (Zod) checks every incoming message’s exact shape so bad or hostile inputs are rejected immediately.',
      th: 'API คือ "สะพานและเมนูคำสั่ง" รับ-ส่งข้อมูลระหว่าง Client กับ Server ส่วน Schema Validation (Zod) คือตัวตรวจโครงสร้างข้อมูลขาเข้า ปฏิเสธข้อมูลผิดรูปหรืออันตรายทันทีก่อนเข้าถึงฐานข้อมูล',
    },
    resources: [
      { title: { en: 'What is an API? (Cloudflare Thai)', th: 'API คืออะไร? ทำงานอย่างไร? (Cloudflare ภาษาไทย)' }, source: 'Cloudflare Learning (TH)', url: 'https://www.cloudflare.com/th-th/learning/security/api/what-is-an-api/' },
      { title: { en: 'BorntoDev API Guides (Thai)', th: 'รวมบทความ REST API และ JSON สำหรับมือใหม่ (BorntoDev)' }, source: 'BorntoDev (TH)', url: 'https://www.borntodev.com/blog/' },
    ],
  },
  capacitor: {
    term: { en: 'Capacitor 8 Native Wrapper', th: 'Capacitor 8 Native Wrapper' },
    plain: {
      en: 'Packages our single React web app inside real iOS and Android apps so students can download from App Store / Play Store while getting instant live updates from one codebase.',
      th: 'ตัวห่อหุ้มเว็บแอป React ให้อยู่ในรูปแอป iOS และ Android แท้บนสโตร์ ทำให้ทีมพัฒนาปล่อยอัปเดตโค้ดชุดเดียวแล้วมีผลพร้อมกันทั้ง 3 แพลตฟอร์มทันที',
    },
    resources: [
      { title: { en: 'Capacitor Official Docs', th: 'คู่มือ Capacitor Cross-Platform Native Wrapper' }, source: 'Capacitor Docs', url: 'https://capacitorjs.com/docs' },
    ],
  },
  push_vapid: {
    term: { en: 'Zero-Payload Web Push (VAPID)', th: 'Zero-Payload Web Push (VAPID)' },
    plain: {
      en: 'Instead of sending private reminder text through Apple/Google push servers, our server sends a signed empty wakeup tap — the student’s phone then fetches the reminder directly from termtrail.com.',
      th: 'แทนที่จะส่งข้อความเตือนส่วนตัวผ่านเซิร์ฟเวอร์ Apple/Google เราส่งแค่สัญญาณปลุกเปล่าที่มีลายเซ็น VAPID แล้วแอปบนมือถือค่อยมาดึงข้อความจาก termtrail.com เองเพื่อความปลอดภัย PDPA',
    },
    resources: [
      { title: { en: 'How the Web Works (MDN Thai)', th: 'พื้นฐานการทำงานของเว็บและ Service Worker (MDN ภาษาไทย)' }, source: 'MDN Web Docs (TH)', url: 'https://developer.mozilla.org/th/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works' },
    ],
  },
  tls_hsts: {
    term: { en: 'SSL/TLS Certificate & HSTS', th: 'SSL/TLS Certificate & HSTS' },
    plain: {
      en: 'Digital padlock encrypting everything between a student’s phone and termtrail.com so Wi-Fi eavesdroppers cannot read it. HSTS tells browsers to never downgrade to unencrypted HTTP.',
      th: 'ใบรับรองดิจิทัล (รูปแม่กุญแจบนเว็บ) ที่เข้ารหัสข้อมูลระหว่างมือถือกับ termtrail.com ไม่ให้คนบน Wi-Fi สาธารณะดักอ่านได้ และ HSTS บังคับใช้ HTTPS ตลอด 1 ปี',
    },
    resources: [
      { title: { en: 'What is SSL/TLS? (Cloudflare Thai)', th: 'SSL/TLS และการเข้ารหัส HTTPS คืออะไร? (Cloudflare ภาษาไทย)' }, source: 'Cloudflare Learning (TH)', url: 'https://www.cloudflare.com/th-th/learning/ssl/what-is-ssl/' },
    ],
  },
  waf_tunnel: {
    term: { en: 'Edge WAF & Outbound Tunnel', th: 'Edge WAF & Outbound Tunnel' },
    plain: {
      en: 'WAF filters out attackers/DDoS at Cloudflare’s global edge. An Outbound Tunnel lets our Mac mini dial OUT to Cloudflare so we open ZERO inbound ports on the home router.',
      th: 'WAF คือกำแพงกรองผู้บุกรุกและ DDoS ที่ด่านหน้า Cloudflare ส่วน Outbound Tunnel คืออุโมงค์ที่ Mac mini เชื่อมออกไปหา Cloudflare เอง ทำให้ไม่ต้องเปิดพอร์ตขาเข้าบนเราเตอร์บ้านเลย',
    },
    resources: [
      { title: { en: 'Cloudflare Learning Center (Thai)', th: 'ศูนย์การเรียนรู้ Network Security, DNS & DDoS (Cloudflare ภาษาไทย)' }, source: 'Cloudflare Learning (TH)', url: 'https://www.cloudflare.com/th-th/learning/' },
    ],
  },
  oauth_jwks: {
    term: { en: 'OAuth 2.0 & JWKS', th: 'OAuth 2.0 & JWKS' },
    plain: {
      en: 'Industry-standard login where Google or Apple verifies the student’s identity and hands us a cryptographically signed token (checked via JWKS public keys) — so Termtrail never stores passwords.',
      th: 'มาตรฐานการล็อกอินที่ให้ Google หรือ Apple ยืนยันตัวตนแล้วส่งโทเคนที่มีลายเซ็นดิจิทัลมาให้เซิร์ฟเวอร์ตรวจสอบ (ผ่านกุญแจสาธารณะ JWKS) โดย Termtrail ไม่ต้องเก็บรหัสผ่านผู้ใช้เลย',
    },
    resources: [
      { title: { en: 'What is an API & Auth? (Cloudflare Thai)', th: 'พื้นฐาน API และการยืนยันตัวตน (Cloudflare ภาษาไทย)' }, source: 'Cloudflare Learning (TH)', url: 'https://www.cloudflare.com/th-th/learning/security/api/what-is-an-api/' },
    ],
  },
  pdpa_aes: {
    term: { en: 'PDPA Compliance & AES-256', th: 'PDPA Compliance & AES-256' },
    plain: {
      en: 'Thailand’s PDPA law guarantees student consent, data export, and erasure rights. AES-256 is bank-grade encryption scrambling our NAS backups so stolen drives remain unreadable.',
      th: 'พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA) ให้สิทธินักศึกษาในการยินยอม ส่งออก และลบบัญชี ส่วน AES-256 คือการเข้ารหัสระดับธนาคารที่ใช้ล็อกไฟล์สำรองบน NAS ให้คนขโมยฮาร์ดดิสก์เปิดอ่านไม่ได้',
    },
    resources: [
      { title: { en: 'PDPC Thailand (Official PDPA)', th: 'สำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล (สคส. / PDPC Thailand)' }, source: 'PDPC Thailand', url: 'https://www.pdpc.or.th/' },
    ],
  },
  sqlite_wal: {
    term: { en: 'SQLite WAL (Persistence Layer)', th: 'SQLite WAL (Persistence Layer)' },
    plain: {
      en: 'A fast relational database stored right on Mac mini’s NVMe SSD. Write-Ahead Logging (WAL) lets thousands of students read simultaneously without blocking writes.',
      th: 'ฐานข้อมูลเชิงสัมพันธ์ความเร็วสูงบน SSD ของ Mac mini โหมด Write-Ahead Logging (WAL) ช่วยให้นักศึกษาหลายพันคนอ่านข้อมูลพร้อมกันได้โดยไม่สะดุดขณะบันทึกข้อมูล',
    },
    resources: [
      { title: { en: 'SQLite Write-Ahead Logging Docs', th: 'ทำความเข้าใจ SQLite Write-Ahead Logging (WAL)' }, source: 'SQLite Official', url: 'https://www.sqlite.org/wal.html' },
    ],
  },
  webhook_hmac: {
    term: { en: 'Webhook & HMAC-SHA256', th: 'Webhook & HMAC-SHA256' },
    plain: {
      en: 'A Webhook is an instant automatic notification LINE sends to our server the second a student texts us. HMAC-SHA256 is a mathematical seal proving the message genuinely came from LINE.',
      th: 'Webhook คือการที่ LINE ยิงแจ้งเตือนมาหาเซิร์ฟเวอร์ทันทีเมื่อนักศึกษาทักแชต ส่วน HMAC-SHA256 คือลายเซ็นคณิตศาสตร์ที่พิสูจน์ว่าข้อความมาจาก LINE จริง ไม่ใช่ของปลอม',
    },
    resources: [
      { title: { en: 'LINE Messaging API Overview (Thai)', th: 'คู่มือ LINE Messaging API และ Webhook (LINE Developers ภาษาไทย)' }, source: 'LINE Developers (TH)', url: 'https://developers.line.biz/th/docs/messaging-api/overview/' },
    ],
  },
  sse: {
    term: { en: 'Server-Sent Events (SSE)', th: 'Server-Sent Events (SSE)' },
    plain: {
      en: 'A live one-way push stream from Backend to our Support Sidecar so it wakes up in milliseconds when a LINE message arrives, instead of wasting CPU polling every few seconds.',
      th: 'ช่องสัญญาณเรียลไทม์ที่ Backend ส่งสัญญาณปลุกระบบซัพพอร์ตทันทีที่ข้อความ LINE เข้ามาในเสี้ยววินาที โดยไม่ต้องเสียพลังงานคอยวนถามซ้ำๆ (Zero Polling)',
    },
    resources: [
      { title: { en: 'How the Web Works (MDN Thai)', th: 'การสื่อสารผ่าน HTTP แบบเรียลไทม์ (MDN ภาษาไทย)' }, source: 'MDN Web Docs (TH)', url: 'https://developer.mozilla.org/th/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works' },
    ],
  },
  worker_queue: {
    term: { en: 'Async Workload / Worker & Queue', th: 'Async Workload / Worker & Queue' },
    plain: {
      en: 'Heavy tasks (like transcribing a 2-hour lecture or generating 25 quiz questions) run in the background on dedicated Worker machines pulling from a Queue, so the live app stays snappy.',
      th: 'งานหนักที่ใช้เวลานาน (เช่น ถอดเสียง 2 ชม. หรือออกข้อสอบ 25 ข้อ) จะถูกแยกไปประมวลผลเบื้องหลังบนเครื่อง Worker ผ่านคิวงาน (Queue) เพื่อให้แอปหลักยังเร็วและลื่นไหลเสมอ',
    },
    resources: [
      { title: { en: 'BorntoDev System Design Blog (Thai)', th: 'เรียนรู้ System Architecture, Queue & Workers (BorntoDev)' }, source: 'BorntoDev (TH)', url: 'https://www.borntodev.com/blog/' },
    ],
  },
  vpn_mesh: {
    term: { en: 'Tailscale WireGuard VPN Mesh', th: 'Tailscale WireGuard VPN Mesh' },
    plain: {
      en: 'An encrypted private virtual network linking only our own 3 computers (Mac mini, MacBook Pro, GPU Workstation) so they can exchange files and commands invisibly to the public internet.',
      th: 'เครือข่ายส่วนตัวแบบเข้ารหัสที่เชื่อมเฉพาะเครื่องของเรา 3 เครื่อง (Mac mini, MacBook Pro, GPU Workstation) ให้ส่งไฟล์และสั่งงานกันได้โดยที่คนบนอินเทอร์เน็ตมองไม่เห็นเลย',
    },
    resources: [
      { title: { en: 'What is a VPN? (Cloudflare Thai)', th: 'VPN และการเข้ารหัสเครือข่ายส่วนตัวคืออะไร? (Cloudflare ภาษาไทย)' }, source: 'Cloudflare Learning (TH)', url: 'https://www.cloudflare.com/th-th/learning/network-layer/what-is-a-vpn/' },
    ],
  },
  local_llm: {
    term: { en: 'Self-Hosted Local LLM (Qwen 4 35B)', th: 'Self-Hosted Local LLM (Qwen 4 35B)' },
    plain: {
      en: 'Instead of paying external cloud companies per word, we run a powerful open-weight AI model right inside our 128GB MacBook Pro — cutting ongoing AI API costs to $0 while keeping data private.',
      th: 'แทนที่จะจ่ายค่า API คลาวด์ตามจำนวนคำ เรารันโมเดล AI Open-Weight (Qwen 4 35B) ใน MacBook Pro แรม 128GB ของเราเอง ลดต้นทุนโทเคนเป็น 0 บาทและคุมความเป็นส่วนตัวได้ 100%',
    },
    resources: [
      { title: { en: 'BorntoDev AI & LLM Articles (Thai)', th: 'บทความความรู้พื้นฐาน AI และ Local LLM (BorntoDev)' }, source: 'BorntoDev (TH)', url: 'https://www.borntodev.com/blog/' },
    ],
  },
};

const NODE_GLOSSARY: Record<string, GlossaryKey[]> = {
  'client-web': ['client', 'api_schema', 'tls_hsts'],
  'client-ios': ['client', 'capacitor', 'oauth_jwks'],
  'client-android': ['client', 'capacitor', 'oauth_jwks'],
  'client-touchpoints': ['push_vapid', 'webhook_hmac', 'pdpa_aes'],
  'cf-edge': ['tls_hsts', 'waf_tunnel'],
  'cf-tunnel': ['waf_tunnel', 'server'],
  'cf-email': ['api_schema', 'tls_hsts'],
  'core-express': ['server', 'api_schema', 'waf_tunnel'],
  'core-auth': ['oauth_jwks', 'server', 'pdpa_aes'],
  'core-pdpa': ['pdpa_aes', 'local_llm', 'server'],
  'core-secrets': ['pdpa_aes', 'oauth_jwks', 'waf_tunnel'],
  'data-sqlite': ['sqlite_wal', 'server'],
  'data-nas-backup': ['pdpa_aes', 'sqlite_wal'],
  'data-nas-journal': ['pdpa_aes', 'sqlite_wal'],
  'worker-line-support': ['sse', 'webhook_hmac', 'worker_queue'],
  'worker-whisper-pc': ['worker_queue', 'vpn_mesh'],
  'worker-editorial-macbook': ['local_llm', 'worker_queue', 'vpn_mesh'],
  'worker-quiz-macbook': ['local_llm', 'worker_queue', 'sqlite_wal'],
  'ext-identity': ['oauth_jwks', 'push_vapid', 'capacitor'],
  'ext-line': ['webhook_hmac', 'api_schema'],
  'ext-ai': ['local_llm', 'pdpa_aes'],
  'ext-infra-ru': ['vpn_mesh', 'api_schema'],
  'net-clients': ['client', 'tls_hsts', 'push_vapid'],
  'net-cloudflare': ['waf_tunnel', 'tls_hsts'],
  'net-firewall': ['waf_tunnel', 'vpn_mesh'],
  'net-macmini': ['server', 'sqlite_wal', 'sse'],
  'net-macbook': ['local_llm', 'worker_queue', 'vpn_mesh'],
  'net-patpc': ['worker_queue', 'vpn_mesh'],
  'net-nas': ['pdpa_aes', 'sqlite_wal'],
  'net-thirdparty': ['api_schema', 'oauth_jwks', 'webhook_hmac'],
  client: ['client', 'capacitor', 'push_vapid'],
  line: ['webhook_hmac', 'api_schema'],
  frontend: ['client', 'capacitor', 'api_schema'],
  backend: ['server', 'sqlite_wal', 'pdpa_aes'],
  support: ['sse', 'webhook_hmac', 'worker_queue'],
  transcribe: ['worker_queue', 'local_llm', 'vpn_mesh'],
  quiz: ['local_llm', 'worker_queue', 'sqlite_wal'],
};

const LANE_ANALOGY: Record<string, Bi> = {
  client: {
    en: 'The student’s phone or laptop — like a diner ordering from a table without ever walking into the kitchen.',
    th: 'มือถือหรือคอมพิวเตอร์ของนักศึกษา — เปรียบเหมือนลูกค้าที่สั่งอาหารจากโต๊ะ โดยไม่ได้เดินเข้าไปหยิบของในครัวเอง',
  },
  line: {
    en: 'A tamper-evident courier pouch carrying student messages with a cryptographic wax seal (HMAC) straight to our support desk.',
    th: 'เหมือนซองจดหมายประทับครั่ง (ลายเซ็น HMAC) ที่ส่งข้อความและภาพหน้าจอจาก LINE มาถึงศูนย์ช่วยเหลืออย่างปลอดภัย',
  },
  frontend: {
    en: 'The single interactive storefront shared across Web, iOS, and Android — update it once and all three platforms refresh together.',
    th: 'หน้าร้านชุดเดียวที่แชร์ร่วมกันทั้ง Web, iOS และ Android อัปเดตครั้งเดียวดีขึ้นพร้อมกันทั้ง 3 แพลตฟอร์ม',
  },
  backend: {
    en: 'The 24/7 air-traffic control tower on Mac mini that checks permissions, protects PDPA privacy, and locks data into SQLite + NAS.',
    th: 'หอบังคับการบิน 24 ชม. บน Mac mini คอยตรวจสิทธิ์ คุมกฎ PDPA และจัดเก็บข้อมูลลง SQLite พร้อมสำรองเข้ารหัสบน NAS',
  },
  support: {
    en: 'A 2-lane hospital ER: Lane 1 helps students in under a minute while Lane 2 fixes bugs, runs 2,201 tests, and ships safely.',
    th: 'เหมือนห้องฉุกเฉิน 2 เลน: เลน 1 ตอบและช่วยเหลือนักศึกษาทันทีในไม่กี่วินาที ส่วนเลน 2 แก้โค้ด รันเทสต์ 2,201 เคส และปล่อยขึ้นจริงอย่างปลอดภัย',
  },
  transcribe: {
    en: 'An in-house stenographer team (GPU Workstation GPUs) + fact-checking editorial desk (MacBook Pro Qwen 4 35B) that refuses to guess.',
    th: 'ทีมชวเลขการ์ดจอ (GPU Workstation) คู่กับกองบรรณาธิการตรวจข้อเท็จจริง (MacBook Pro · Qwen 4 35B) ที่ยึดกฎห้ามเดา',
  },
  quiz: {
    en: 'An in-house exam writer (Local Qwen 4 35B) paired with a blind teaching assistant who solves every question first to catch ambiguity.',
    th: 'อาจารย์ออกข้อสอบในบ้าน (Qwen 4 35B) คู่กับผู้ช่วยสอนที่ลองทำข้อสอบแบบไม่ดูเฉลยก่อนปล่อยจริง เพื่อตัดข้อกำกวมทั้งหมด',
  },
};

interface ArchNode {
  id: string;
  tier: number;
  icon: string;
  pill: Bi;
  title: Bi;
  short: Bi;
  role: Bi;
  analogy: Bi;
  specs: Bi;
  security: Bi;
  resilience: Bi;
  tags: string[];
  filters: FocusFilter[];
}

interface TierMeta {
  id: number;
  color: string;
  title: Bi;
  note: Bi;
  flowDown?: Bi;
  flowUp?: Bi;
}

interface SwimStep {
  id: string;
  lane: string;
  col: number; // 1-based column
  stepNum: string;
  title: Bi;
  sub: Bi;
  detail: Bi;
  security: Bi;
  specs: Bi;
  tags: string[];
}

const pick = (b: Bi, lang: Lang) => (lang === 'th' ? b.th : b.en);

const TIERS: TierMeta[] = [
  {
    id: 1,
    color: '#4f46e5',
    title: { en: 'Tier 1 · Client Layer & User Touchpoints', th: 'Tier 1 · Client Layer & Touchpoints (ฝั่งผู้ใช้งานทุกแพลตฟอร์ม)' },
    note: { en: 'React 19 SPA, Capacitor 8 iOS/Android, Zero-Payload Web Push, .ics Feed, LINE OA & Email', th: 'React 19 SPA, Capacitor 8 (iOS/Android), Zero-Payload Web Push, .ics Feed, LINE OA และอีเมล' },
    flowDown: { en: 'HTTPS (TLS 1.3): Page loads, API JSON, OAuth callbacks, LINE Webhooks', th: 'HTTPS (TLS 1.3): คำขอหน้าเว็บ, API JSON, OAuth, LINE Webhook' },
    flowUp: { en: 'React SPA bundle, Study/Quiz JSON, .ics calendar, Empty VAPID Push', th: 'ไฟล์เว็บ SPA, ข้อมูลแผนเรียน/ควิซ JSON, ปฏิทิน .ics, สัญญาณ Push เปล่า' },
  },
  {
    id: 2,
    color: '#ea580c',
    title: { en: 'Tier 2 · Edge Proxy, DNS & Zero-Trust Ingress (Cloudflare)', th: 'Tier 2 · Edge Proxy, DNS & Zero-Trust Ingress (Cloudflare Edge)' },
    note: { en: 'Authoritative DNS, Universal SSL/TLS, Edge WAF/DDoS, Email Routing & Outbound Tunnel', th: 'Authoritative DNS, Universal SSL/TLS, Edge WAF/DDoS, Email Routing และ Outbound Tunnel' },
    flowDown: { en: 'WAF-filtered requests via Outbound cloudflared Tunnel → 127.0.0.1:3300', th: 'คำขอที่ผ่าน WAF ส่งลงมาทาง Outbound cloudflared Tunnel → 127.0.0.1:3300' },
    flowUp: { en: 'Encrypted HTTP responses + HSTS headers + Outbound Email API (0 open ports)', th: 'ผลลัพธ์เข้ารหัส + HSTS Header + ส่งอีเมลแจ้งเตือน (ไม่เปิดพอร์ตขาเข้าเลย)' },
  },
  {
    id: 3,
    color: '#0d9488',
    title: { en: 'Tier 3 · Application Server & Security Control Plane (Production Mac mini)', th: 'Tier 3 · Application Server & Security Control Plane (Production Mac mini)' },
    note: { en: 'Always-on Origin: Express API + Zod Schema, OAuth/JWKS, PDPA Guard, Secrets Vault, Watchdog', th: 'Origin Server 24 ชม.: Express API + Zod Schema, OAuth/JWKS, PDPA Guard, Secrets Vault, Watchdog' },
    flowDown: { en: 'SQLite WAL reads/writes · Nightly AES-256 DMG · UUID Deletion Journal', th: 'อ่าน-เขียน SQLite WAL · ส่งสำรอง AES-256 ทุกคืน · ซิงก์ Deletion Journal' },
    flowUp: { en: 'Sub-ms indexed query rows · Verified PRAGMA quick_check restore integrity', th: 'ผลลัพธ์ฐานข้อมูลระดับมิลลิวินาที · ตรวจความสมบูรณ์ก่อนกู้คืน' },
  },
  {
    id: 4,
    color: '#7c3aed',
    title: { en: 'Tier 4 · Persistence Layer & PDPA-Compliant Backups (Mac mini + Backup NAS)', th: 'Tier 4 · Persistence Layer & PDPA-Compliant Backups (Mac mini + Backup NAS)' },
    note: { en: 'SQLite WAL Primary DB + Nightly AES-256 NAS Snapshots (D+6 Prune) + Replayable Deletion Journal', th: 'SQLite WAL Primary DB + Backup เข้ารหัส AES-256 บน NAS (ลบอัตโนมัติ D+6) + Replayable Deletion Journal' },
    flowDown: { en: 'Tailscale VPN: Public transcripts (SMB) · Live LINE SSE wake-up events', th: 'Tailscale VPN: ไฟล์ถอดเสียงสาธารณะ (SMB) · สัญญาณ SSE แจ้งแชต LINE' },
    flowUp: { en: 'Verified Summaries (wave.sh) · 25-Q Quiz Banks · Tested Git Deploys', th: 'สรุปผ่าน QC (wave.sh) · คลังควิซ 25 ข้อ · โค้ดผ่านเทสต์ 2,201 เคส' },
  },
  {
    id: 5,
    color: '#db2777',
    title: { en: 'Tier 5 · Asynchronous Workloads, Support Sidecars & AI Pipelines', th: 'Tier 5 · Async Workloads, Support Sidecars & AI Pipelines (3 เครื่องประสานงาน)' },
    note: { en: 'GPU Workstation GPU Whisper · MacBook Pro Local Qwen 4 35B (Editorial + Quiz) · Mac mini 2-Lane Support', th: 'GPU Whisper (GPU Workstation) · Local Qwen 4 35B ตรวจสรุป & เขียนควิซ (MacBook Pro) · LINE Sidecars (Mac mini)' },
    flowDown: { en: 'Outbound TLS 1.3: OAuth verify · LINE Reply/Push · Git push · RU read-only fetch', th: 'Outbound TLS 1.3: ยืนยัน OAuth · ตอบ LINE · ส่งโค้ด Git · ดึงข้อมูล ม.รามฯ' },
    flowUp: { en: 'Signed Apple/Google tokens · LINE delivery receipts · Official RU schedules/audio', th: 'โทเคนยืนยันตัวตน · สถานะส่งข้อความ LINE · ตารางสอบและคลิปบรรยายทางการ' },
  },
  {
    id: 6,
    color: '#475569',
    title: { en: 'Tier 6 · External 3rd-Party Services & Official Data Sources', th: 'Tier 6 · External 3rd-Party Services & Official Sources (บริการภายนอก)' },
    note: { en: 'Google/Apple Identity & Push, LINE Platform, Self-Hosted Qwen + Support AI, Tailscale, GitHub & RU', th: 'Google/Apple OAuth & Push, LINE Platform, Self-Hosted Qwen + Support AI, Tailscale, GitHub & ม.รามฯ' },
  },
];

const ARCH_NODES: ArchNode[] = [
  // TIER 1
  {
    id: 'client-web',
    tier: 1,
    icon: '🌐',
    pill: { en: 'Web SPA', th: 'Web SPA' },
    title: { en: 'Web App (Desktop & Mobile)', th: 'Web Application (React 19 SPA)' },
    short: { en: 'React 19 + TypeScript single-page app at termtrail.com', th: 'เว็บ React 19 + TypeScript ที่ termtrail.com' },
    role: {
      en: 'The primary interface students open in Safari, Chrome, or Edge. Renders Study Plan, Trail to Degree, Lecture Summaries, Quizzes, Mock Exams, Campus Map, and GPA Tracker.',
      th: 'หน้าเว็บหลักที่นักศึกษาเปิดผ่าน Safari/Chrome แสดงแผนการเรียน เส้นทางจบการศึกษา สรุปคำบรรยาย ควิซ ข้อสอบจำลอง แผนที่ และคำนวณเกรด',
    },
    analogy: {
      en: 'Like the storefront window and counter — everything students touch lives here, while heavy records stay locked in the back vault.',
      th: 'เหมือนหน้าร้านที่นักศึกษาใช้งานโดยตรง ส่วนข้อมูลและระบบหลังบ้านถูกเก็บแยกไว้อย่างปลอดภัยข้างหลัง',
    },
    specs: {
      en: 'React 19, TypeScript, Vite bundle served from Express, responsive mobile-first CSS, Service Worker for Web Push.',
      th: 'React 19 + TypeScript + Vite เสิร์ฟจาก Express รองรับจอมือถือและคอม พร้อม Service Worker สำหรับแจ้งเตือน',
    },
    security: {
      en: 'HTTPS-only with 1-year HSTS. Zero API keys or secrets exist in browser code. Session lives in an HttpOnly cookie.',
      th: 'บังคับ HTTPS พร้อม HSTS 1 ปี ไม่มีคีย์ลับในโค้ดฝั่งเบราว์เซอร์ ใช้คุกกี้เซสชันแบบ HttpOnly',
    },
    resilience: {
      en: 'Static JS/CSS assets are cached at Cloudflare Edge; automatic client error logging captures any browser crash to /stats.',
      th: 'ไฟล์หน้าเว็บแคชไว้บน Cloudflare Edge และมีระบบส่งรายงานเมื่อเบราว์เซอร์เกิดข้อผิดพลาดมาแสดงใน /stats',
    },
    tags: ['React 19', 'TypeScript', 'Vite', 'HSTS'],
    filters: ['all'],
  },
  {
    id: 'client-ios',
    tier: 1,
    icon: '🍎',
    pill: { en: 'iOS Wrapper', th: 'iOS Wrapper' },
    title: { en: 'iOS Native App (Capacitor 8)', th: 'iOS App Wrapper (Capacitor 8)' },
    short: { en: 'App Store wrapper · Sign in with Apple + Google · instant web updates', th: 'แอปบน App Store ล็อกอิน Apple/Google อัปเดตหน้าเว็บได้ทันที' },
    role: {
      en: 'Gives iPhone/iPad students a native App Store install with native Sign in with Apple and Google OAuth, while loading the unified Termtrail web app inside.',
      th: 'ให้นักศึกษา iPhone/iPad โหลดจาก App Store ใช้ Sign in with Apple/Google ได้เนียน โดยใช้โค้ดชุดเดียวกับหน้าเว็บ',
    },
    analogy: {
      en: 'Like a custom picture frame around a live digital canvas: we submit the frame to Apple once, and every UI improvement shows up immediately without a 5-day App Store review.',
      th: 'เหมือนกรอบรูปที่ส่งตรวจ Apple แค่ครั้งเดียว แต่เนื้อหาข้างในอัปเดตให้ทันทีพร้อมเว็บโดยไม่ต้องรอ Apple อนุมัติใหม่ทุกรอบ',
    },
    specs: {
      en: 'Capacitor 8 native shell, Sign in with Apple JWT/JWKS flow, Google OAuth, native deep links back into the app.',
      th: 'Capacitor 8 ครอบเว็บแอป รองรับ Sign in with Apple (JWT/JWKS) และ Google OAuth',
    },
    security: {
      en: 'Apple & Google identity tokens are verified cryptographically on the Mac mini backend before issuing any session.',
      th: 'โทเคนจาก Apple/Google ถูกตรวจลายเซ็นดิจิทัลบนเซิร์ฟเวอร์ Mac mini ทุกครั้งก่อนออกเซสชัน',
    },
    resilience: {
      en: 'If a bug is reported on LINE, a single web deploy fixes Web, iOS, and Android in under 5 minutes simultaneously.',
      th: 'เมื่อแก้บั๊กและปล่อยเวอร์ชันใหม่ แอป iOS, Android และเว็บจะได้รับอัปเดตพร้อมกันภายในไม่กี่นาที',
    },
    tags: ['Capacitor 8', 'App Store', 'Apple Sign-In'],
    filters: ['all', 'keys'],
  },
  {
    id: 'client-android',
    tier: 1,
    icon: '🤖',
    pill: { en: 'Android Wrapper', th: 'Android Wrapper' },
    title: { en: 'Android Native App (Capacitor 8)', th: 'Android App Wrapper (Capacitor 8)' },
    short: { en: 'Play Store wrapper sharing 100% of the React codebase & deploys', th: 'แอป Android ใช้โค้ดและรอบอัปเดตเดียวกับเว็บและ iOS 100%' },
    role: {
      en: 'Brings Termtrail to Android phones with Google Sign-In and unified feature parity — zero drift between iOS, Android, and Web.',
      th: 'นำ Termtrail ลงมือถือ Android พร้อม Google Sign-In และฟีเจอร์ตรงกันทุกแพลตฟอร์ม',
    },
    analogy: {
      en: 'Same single kitchen serving three dining rooms — one chef improves a recipe and all three rooms get it at once.',
      th: 'เหมือนครัวเดียวที่เสิร์ฟทั้ง 3 ห้องอาหาร ปรับสูตรครั้งเดียวดีขึ้นพร้อมกันหมด',
    },
    specs: {
      en: 'Capacitor 8 Android shell, Google OAuth sign-in, shared responsive UI & deployment pipeline.',
      th: 'Capacitor 8 บน Android รองรับ Google OAuth ใช้ระบบ Deploy ชุดเดียวกัน',
    },
    security: {
      en: 'Strict HTTPS origin enforcement; no local database of other students; token verified server-side.',
      th: 'บังคับ HTTPS ตลอดทาง ยืนยันตัวตนบนเซิร์ฟเวอร์เท่านั้น',
    },
    resilience: {
      en: 'Instant rollback or hotfix via one git deploy on Mac mini — zero Play Store review bottleneck for UI fixes.',
      th: 'แก้ปัญหาหรือย้อนเวอร์ชันได้ทันทีจากการ Deploy ครั้งเดียว ไม่ต้องรออนุมัติสโตร์',
    },
    tags: ['Capacitor 8', 'Android', 'Single Pipeline'],
    filters: ['all'],
  },
  {
    id: 'client-touchpoints',
    tier: 1,
    icon: '🔔',
    pill: { en: 'Push · .ics · LINE', th: 'Push · .ics · LINE' },
    title: { en: 'Web Push, Calendar .ics, LINE & Email', th: 'Zero-Payload Push, .ics Feed, LINE OA & Email' },
    short: { en: 'Zero-payload VAPID push · private .ics feed · @termtrail LINE · hello@termtrail.com', th: 'Push แบบไม่ส่งข้อความผ่านคนกลาง · ปฏิทิน .ics ส่วนตัว · LINE OA · อีเมล' },
    role: {
      en: 'Keeps students reminded of classes/exams even when the app is closed, syncs schedules to Apple/Google Calendar, and provides 24/7 support via LINE OA and email.',
      th: 'แจ้งเตือนตารางเรียน/สอบแม้ปิดแอป ซิงก์ปฏิทินส่วนตัว และช่องทางช่วยเหลือผ่าน LINE OA กับอีเมล',
    },
    analogy: {
      en: 'For Push: instead of shouting your private reminder through a megaphone (Apple/Google), we tap your phone on the shoulder and say "check the secure mailbox".',
      th: 'สำหรับ Push: เราไม่ส่งข้อความเตือนผ่าน Apple/Google แต่แค่สะกิดเครื่องให้มาเปิดดูข้อมูลเองอย่างปลอดภัย',
    },
    specs: {
      en: 'Empty VAPID P-256 push waking push-sw.js → POST /api/push/pending; revocable tokenized .ics calendar feed; LINE OA chat; hello@termtrail.com.',
      th: 'ส่งสัญญาณ VAPID P-256 เปล่าเพื่อปลุก push-sw.js มาดึงข้อมูลผ่านเซสชันตัวเอง + ลิงก์ .ics ที่ยกเลิกได้ทันที',
    },
    security: {
      en: 'PDPA highlight: ZERO student reminder text passes through Apple/Google/Mozilla push servers. Revoked .ics tokens are hashed (SHA-256) in the Deletion Journal.',
      th: 'จุดเด่น PDPA: ไม่มีข้อความของนักศึกษาหลุดผ่านเซิร์ฟเวอร์ Push ของ Apple/Google เลย และลิงก์ปฏิทินที่ยกเลิกถูกเก็บแฮชไว้ใน Deletion Journal',
    },
    resilience: {
      en: 'Expired push endpoints clean up automatically; calendar clients re-poll gracefully if temporarily offline.',
      th: 'ระบบล้างอุปกรณ์ที่ยกเลิกการรับแจ้งเตือนให้อัตโนมัติ และปฏิทินจะซิงก์ใหม่เองเมื่อออนไลน์',
    },
    tags: ['Zero-Payload Push', 'VAPID P-256', '.ics Token', 'LINE OA'],
    filters: ['all', 'pdpa', 'keys'],
  },

  // TIER 2
  {
    id: 'cf-edge',
    tier: 2,
    icon: '🛡️',
    pill: { en: 'DNS · TLS · WAF', th: 'DNS · TLS · WAF' },
    title: { en: 'Cloudflare DNS, SSL/TLS & WAF', th: 'Cloudflare DNS, Universal SSL/TLS & Edge WAF' },
    short: { en: 'Terminates public HTTPS, hides home IP, blocks DDoS & bots', th: 'จัดการโดเมน ใบรับรอง HTTPS ซ่อน IP บ้าน และป้องกัน DDoS' },
    role: {
      en: 'Acts as the global front door for termtrail.com. Issues auto-renewing SSL/TLS certificates, absorbs traffic spikes/DDoS attacks, caches static assets, and masks the home IP address completely.',
      th: 'เป็นประตูด่านหน้าทั่วโลกของ termtrail.com ต่ออายุใบรับรอง HTTPS อัตโนมัติ กัน DDoS แคชไฟล์ และซ่อน IP จริงของบ้าน 100%',
    },
    analogy: {
      en: 'Like an armored reception desk in front of a private office building — visitors only ever see the front desk address, never the building’s private street location.',
      th: 'เหมือนป้อม รปภ. หน้าอาคาร ผู้ใช้เห็นแค่ที่อยู่ด่านหน้า ไม่มีใครเห็น IP จริงของเซิร์ฟเวอร์ข้างใน',
    },
    specs: {
      en: 'Cloudflare authoritative DNS, Universal TLS 1.3 certs, Edge WAF/DDoS mitigation, HTTP→HTTPS redirect, GraphQL Traffic Analytics API.',
      th: 'Cloudflare DNS + ใบรับรอง TLS 1.3 + WAF/DDoS + บังคับ HTTPS + GraphQL Analytics API',
    },
    security: {
      en: 'Public DNS resolves only to Cloudflare Anycast IPs — scanning the home network directly is impossible. HSTS max-age=31536000 enforced by server code too.',
      th: 'DNS ชี้ไปที่ IP ของ Cloudflare เท่านั้น ทำให้สแกนหา IP บ้านไม่ได้ และบังคับ HSTS 1 ปีซ้ำในโค้ดด้วย',
    },
    resilience: {
      en: 'Global anycast network handles sudden exam-week traffic bursts and serves cached static bundles near students in Thailand.',
      th: 'เครือข่าย Anycast ช่วยรองรับช่วงพีคสัปดาห์สอบและเสิร์ฟไฟล์ใกล้ผู้ใช้ในไทย',
    },
    tags: ['TLS 1.3 Certs', 'WAF/DDoS', 'IP Masking'],
    filters: ['all', 'pdpa', 'keys'],
  },
  {
    id: 'cf-tunnel',
    tier: 2,
    icon: '🚇',
    pill: { en: 'Zero Inbound Ports', th: 'Outbound Tunnel' },
    title: { en: 'Cloudflare Tunnel (cloudflared)', th: 'Cloudflare Outbound Tunnel (cloudflared)' },
    short: { en: 'Outbound-only encrypted QUIC/TLS bridge from Mac mini to Edge', th: 'Mac mini เปิดอุโมงค์ขาออกไปหา Cloudflare โดยไม่เปิดพอร์ตเราเตอร์เลย' },
    role: {
      en: 'Connects Cloudflare Edge directly to the Mac mini without opening ANY inbound port (no port 80, 443, or 22) on the home router or firewall.',
      th: 'เชื่อม Cloudflare เข้าหา Mac mini โดยไม่ต้องเปิดพอร์ตขาเข้าใดๆ บนเราเตอร์บ้านเลย (ไม่เปิดทั้ง 80, 443, 22)',
    },
    analogy: {
      en: 'Instead of cutting a door in the castle wall and hiring guards, the castle dials out through an encrypted underground tunnel to the reception desk.',
      th: 'แทนที่จะเจาะประตูบนกำแพงบ้าน เราใช้วิธีขุดอุโมงค์เข้ารหัสจากข้างในออกไปเชื่อมป้อมหน้าแทน',
    },
    specs: {
      en: 'cloudflared daemon on Production Mac mini maintaining persistent outbound encrypted QUIC/HTTP2 connections → http://127.0.0.1:3300.',
      th: 'daemon cloudflared บน Mac mini เชื่อมขาออกแบบเข้ารหัสไปยัง 127.0.0.1:3300',
    },
    security: {
      en: 'Authenticated with a dedicated Tunnel Token stored only on Mac mini. Even if the router were misconfigured, Express refuses to bind outside 127.0.0.1.',
      th: 'ยืนยันตัวตนด้วย Tunnel Token ที่เก็บเฉพาะใน Mac mini และโค้ด Express บังคับรับเฉพาะ 127.0.0.1',
    },
    resilience: {
      en: 'Maintains multiple redundant edge connections and auto-reconnects within seconds after any brief ISP hiccup.',
      th: 'เชื่อมหลายโหนดพร้อมกันและต่อใหม่อัตโนมัติภายในไม่กี่วินาทีหากเน็ตสะดุด',
    },
    tags: ['Zero Inbound Ports', 'QUIC/TLS', 'Tunnel Token'],
    filters: ['all', 'pdpa', 'keys'],
  },
  {
    id: 'cf-email',
    tier: 2,
    icon: '✉️',
    pill: { en: 'Email Routing & API', th: 'Email Routing & API' },
    title: { en: 'Cloudflare Email Routing & Sending API', th: 'Cloudflare Email Routing & Sending API' },
    short: { en: 'Routes hello@termtrail.com & sends PDPA notices + system alerts', th: 'รับอีเมล hello@termtrail.com และส่งแจ้งเตือน PDPA / แจ้งเตือนแอดมิน' },
    role: {
      en: 'Receives student/partner emails sent to hello@termtrail.com (forwarding cleanly to both co-founders) and sends verified outbound emails (privacy policy updates, owner health alerts) via REST API.',
      th: 'รับอีเมลที่ส่งมา hello@termtrail.com ส่งต่อให้ผู้ก่อตั้งทั้งสองคน และส่งอีเมลแจ้งเตือน PDPA หรือแจ้งเตือนระบบล่มผ่าน REST API',
    },
    analogy: {
      en: 'Like a certified corporate post office that signs every outgoing envelope with DKIM/SPF seals so Gmail knows it is genuinely from termtrail.com.',
      th: 'เหมือนไปรษณีย์ทางการของโดเมนที่ประทับตรา SPF/DKIM ทุกฉบับไม่ให้ตกสแปม',
    },
    specs: {
      en: 'Cloudflare Email Routing (inbound → founders) + POST /accounts/{id}/email/sending/send (server/src/mail.ts) with SPF/DKIM/DMARC.',
      th: 'Cloudflare Email Routing (ขาเข้า) + REST API ใน server/src/mail.ts พร้อม SPF/DKIM/DMARC',
    },
    security: {
      en: 'Authenticated via scoped Cloudflare API Token stored only in Mac mini env. Email bodies avoid leaking sensitive tokens.',
      th: 'ใช้ Cloudflare API Token แบบจำกัดสิทธิ์ เก็บเฉพาะใน env ของ Mac mini',
    },
    resilience: {
      en: 'Owner health alerts fire automatically if LINE support sidecars or server health ever stall.',
      th: 'มีระบบส่งอีเมลเตือนเจ้าของทันทีหากระบบซัพพอร์ตหรือเซิร์ฟเวอร์มีปัญหา',
    },
    tags: ['SPF/DKIM/DMARC', 'hello@termtrail.com', 'Owner Alerts'],
    filters: ['all', 'keys'],
  },

  // TIER 3
  {
    id: 'core-express',
    tier: 3,
    icon: '⚙️',
    pill: { en: 'Loopback :3300', th: 'Loopback :3300' },
    title: { en: 'Termtrail API & App Server (Express)', th: 'Origin API Server (Express + Node.js · Zod Schema)' },
    short: { en: 'Loopback-only backend handling all study, trail, quiz & LINE routes', th: 'เซิร์ฟเวอร์รับเฉพาะ localhost จัดการแผนเรียน สรุป ควิซ และ LINE' },
    role: {
      en: 'The single production backend serving both the compiled frontend and 80+ REST/SSE endpoints: Degree Trail, Schedule, Retakes, E-Testing, Lecture Summaries, Annotations, Quizzes, Mock Exams, and LINE Webhooks.',
      th: 'สมองกลางของแอป ให้บริการทั้งหน้าเว็บและ API กว่า 80 เส้นทาง เช่น เส้นทางเรียน ตารางสอบ สรุปบรรยาย โน้ต ควิซ ข้อสอบจำลอง และ LINE',
    },
    analogy: {
      en: 'Like the air-traffic control tower — validates every request’s badge, fetches only that student’s records, and enforces every business rule.',
      th: 'เหมือนหอบังคับการบิน ตรวจบัตรผ่านทุกคำขอ ดึงเฉพาะข้อมูลของนักศึกษาคนนั้น และคุมกฎทั้งหมด',
    },
    specs: {
      en: 'Node.js + Express + TypeScript (server/src/index.ts), Zod input validation, strict transport.ts loopback guard (refuses to boot if HOST != 127.0.0.1 in prod).',
      th: 'Node.js + Express + TypeScript ตรวจอินพุตด้วย Zod และโค้ด transport.ts บังคับรันเฉพาะ 127.0.0.1 ในโปรดักชัน',
    },
    security: {
      en: 'Every student API checks session ownership (prevents IDOR — User A can never read User B’s courses, notes, or exams). LINE webhook verifies HMAC-SHA256 signatures.',
      th: 'ตรวจสิทธิ์เจ้าของข้อมูลทุกคำขอ (กัน IDOR ไม่ให้ดูข้อมูลคนอื่น) และตรวจลายเซ็น HMAC-SHA256 ของ LINE Webhook ทุกครั้ง',
    },
    resilience: {
      en: 'Managed by macOS launchd (launchd production daemon) + watchdog.sh; deploys run 2,201 automated Vitest tests before restarting.',
      th: 'คุมด้วย macOS launchd + watchdog.sh และผ่านการทดสอบอัตโนมัติ 2,201 เคสก่อนอัปเดตทุกครั้ง',
    },
    tags: ['Node + Express', 'Loopback-Only', '2,201 Tests'],
    filters: ['all', 'pdpa'],
  },
  {
    id: 'core-auth',
    tier: 3,
    icon: '🪪',
    pill: { en: 'OAuth 2.0 · JWKS', th: 'OAuth 2.0 · JWKS' },
    title: { en: 'Authentication & Session Engine', th: 'Auth Engine (Google OAuth · Apple JWKS · Session)' },
    short: { en: 'Google OAuth 2.0 + Sign in with Apple · zero passwords stored', th: 'ล็อกอินผ่าน Google และ Apple โดยไม่เก็บรหัสผ่านไว้ในระบบเลย' },
    role: {
      en: 'Signs students in via trusted identity providers (Google & Apple) and issues server-tracked session cookies. Students never create or risk leaking a password on Termtrail.',
      th: 'ให้นักศึกษาล็อกอินผ่าน Google หรือ Apple โดยตรง ทำให้ Termtrail ไม่ต้องเก็บรหัสผ่านผู้ใช้เลย ลดความเสี่ยงรหัสหลุดเป็นศูนย์',
    },
    analogy: {
      en: 'Like checking a government passport at the door instead of writing down people’s house keys.',
      th: 'เหมือนตรวจพาสปอร์ตจากหน่วยงานที่เชื่อถือได้ แทนที่จะรับฝากกุญแจบ้านของลูกค้าไว้เอง',
    },
    specs: {
      en: 'Google OAuth 2.0 code exchange (auth.ts), Sign in with Apple JWT verified against Apple JWKS (appleId.ts), SQLite sessionStore.ts with HttpOnly + Secure + SameSite cookies.',
      th: 'Google OAuth 2.0 (auth.ts) + Apple JWT/JWKS (appleId.ts) + คุกกี้ HttpOnly/Secure/SameSite เก็บเซสชันใน sessionStore.ts',
    },
    security: {
      en: 'Zero password hashes to steal. Account linking merges Apple + Google cleanly; signing out or deleting account immediately revokes all active sessions.',
      th: 'ไม่มีรหัสผ่านให้แฮ็กเกอร์ขโมย และเมื่อกดออกหรือลบบัญชี เซสชันทั้งหมดจะถูกเพิกถอนทันที',
    },
    resilience: {
      en: 'Sign-in health checks (signInHealth.ts) monitor OAuth/Apple endpoints continuously and report status on /stats.',
      th: 'มีระบบ signInHealth.ts ตรวจสอบความพร้อมของการล็อกอินตลอดเวลา',
    },
    tags: ['Google OAuth', 'Apple JWKS', 'Zero Passwords', 'HttpOnly'],
    filters: ['all', 'pdpa', 'keys'],
  },
  {
    id: 'core-pdpa',
    tier: 3,
    icon: '⚖️',
    pill: { en: 'PDPA Compliance', th: 'PDPA Compliance' },
    title: { en: 'PDPA Privacy, Consent & Rights Guard', th: 'PDPA Compliance & Consent Guard' },
    short: { en: 'Explicit AI consent · 1-click export & delete · cookie-free stats', th: 'ขอความยินยอม AI แยกชัด · ส่งออก/ลบบัญชีในคลิกเดียว · สถิติไม่ใช้คุกกี้ติดตาม' },
    role: {
      en: 'Implements Thailand’s PDPA directly in code: versioned Privacy Notices, explicit opt-in AI Consent before sending student notes to our locally hosted Qwen 4 35B model, 1-click full data export, hard account deletion, and automatic retention pruning.',
      th: 'ฝังกฎ PDPA ลงในโค้ดโดยตรง: แจ้งนโยบายความเป็นส่วนตัว ขอความยินยอมก่อนส่งข้อมูลให้ AI (Qwen 4 35B บนเครื่องเราเอง) ส่งออกข้อมูลทั้งหมดได้ใน 1 คลิก ลบบัญชีถาวร และล้างข้อมูลเก่าตามกำหนดอัตโนมัติ',
    },
    analogy: {
      en: 'Like a built-in compliance officer who checks the student’s signed permission slip before any file leaves the room, and shreds everything on request.',
      th: 'เหมือนเจ้าหน้าที่ PDPA ประจำระบบที่เช็กใบยินยอมทุกครั้งก่อนส่งข้อมูลให้ AI และทำลายข้อมูลให้ครบเมื่อนักศึกษาขอลบ',
    },
    specs: {
      en: 'privacyNotice.ts, aiConsent.ts, accountExport.ts, accountDelete.ts, retention.ts, logRetention.ts, strict local Qwen 4 35B endpoint lock over Tailscale (zero external cloud LLM leakage), aggregate cardinality analytics (zero tracking cookies).',
      th: 'privacyNotice.ts, aiConsent.ts, accountExport.ts, accountDelete.ts, retention.ts ล็อกปลายทาง AI เฉพาะ Qwen 4 35B ภายใน Tailscale และนับสถิติแบบไม่เก็บคุกกี้ระบุตัวตน',
    },
    security: {
      en: 'Every deletion/opt-out is also written as a UUID hash to the Deletion Journal so restoring an older backup NEVER resurrects deleted user data.',
      th: 'ทุกคำสั่งลบบัญชีหรือปิด AI จะบันทึกเป็น UUID แฮชลง Deletion Journal เพื่อป้องกันข้อมูลที่ลบไปแล้วฟื้นคืนชีพตอนกู้ Backup',
    },
    resilience: {
      en: 'Backed by automated tests covering export completeness, cascade deletion, AI consent blocking, and retention deadlines.',
      th: 'มีชุดทดสอบอัตโนมัติตรวจการส่งออก การลบข้อมูล และการบล็อก AI หากไม่ได้รับความยินยอม',
    },
    tags: ['PDPA Export/Delete', 'AI Opt-In', 'No Ad Cookies', 'Host Lock'],
    filters: ['all', 'pdpa'],
  },
  {
    id: 'core-secrets',
    tier: 3,
    icon: '🔐',
    pill: { en: 'chmod 600 Vault', th: 'Secrets Vault (600)' },
    title: { en: 'API Keys, Certificates & Secret Isolation', th: 'Secrets Isolation & API Key Management' },
    short: { en: 'chmod 600 local env on Mac mini · zero secrets in Git or browsers', th: 'เก็บไฟล์สิทธิ์ 600 เฉพาะบน Mac mini ไม่เคยขึ้น Git หรือส่งไปหน้าเว็บ' },
    role: {
      en: 'Holds all sensitive server credentials strictly on the Mac mini filesystem with owner-only permissions: Google/Apple OAuth secrets, LINE HMAC Secret & Access Token, Local Qwen 4 35B Bearer Key, Cloudflare Token, VAPID Private Key, and NAS AES-256 Passphrase.',
      th: 'เก็บคีย์ลับทั้งหมดไว้เฉพาะใน Mac mini ด้วยสิทธิ์เฉพาะเจ้าของเครื่อง (chmod 600) ไม่มีทางรั่วไป GitHub หรือเบราว์เซอร์นักศึกษา',
    },
    analogy: {
      en: 'Like keeping the master safe keys inside the bank manager’s locked drawer — even if someone photocopies the public building blueprint (Git), they get zero keys.',
      th: 'เหมือนเก็บกุญแจตู้เซฟไว้ในลิ้นชักผู้จัดการ แม้ใครเห็นพิมพ์เขียวตึกก็ไม่มีวันได้กุญแจ',
    },
    specs: {
      en: 'deploy/set-env.sh + ~/termtrail-data/env (chmod 600), ~/termtrail/nas-backup/passphrase (off-NAS!), Apple P8 key, VAPID P-256 keypair, LINE Channel Secret.',
      th: 'ไฟล์ env สิทธิ์ 600 บน Mac mini + ไฟล์รหัสผ่าน NAS แยกเก็บไม่ไว้บน NAS + Apple P8 + VAPID P-256 + LINE Secret',
    },
    security: {
      en: 'Crucial separation: the AES-256 passphrase lives on Mac mini, NEVER on Backup NAS — so even physical theft of the NAS hard drives yields unreadable ciphertext.',
      th: 'การแยกเก็บสำคัญ: รหัสผ่าน AES-256 อยู่ที่ Mac mini ไม่ได้อยู่บน NAS ต่อให้ขโมยฮาร์ดดิสก์ NAS ไปก็เปิดอ่านไม่ได้',
    },
    resilience: {
      en: 'Individual third-party keys can be rotated independently with zero database migration or user sign-out.',
      th: 'สามารถหมุนเปลี่ยน (Rotate) คีย์แต่ละตัวได้ทันทีโดยไม่กระทบผู้ใช้',
    },
    tags: ['chmod 600', 'Never in Git', 'Off-NAS Passphrase'],
    filters: ['all', 'pdpa', 'keys'],
  },

  // TIER 4
  {
    id: 'data-sqlite',
    tier: 4,
    icon: '🗄️',
    pill: { en: 'SQLite WAL', th: 'SQLite WAL' },
    title: { en: 'SQLite WAL Database (studyos.db)', th: 'Primary Persistence DB (SQLite WAL)' },
    short: { en: 'Sub-millisecond reads · 6,000+ accounts · 869+ summaries · 349+ quiz banks', th: 'อ่านไวระดับเสี้ยววินาที เก็บ 6,000+ บัญชี · 869+ สรุป · 349+ คลังควิซ' },
    role: {
      en: 'Stores all structured Termtrail data on Mac mini’s NVMe SSD in Write-Ahead Logging (WAL) mode: student profiles, course plans, grades, exams, 869+ verified lecture summaries, 349+ quiz banks, and LINE support tickets.',
      th: 'เก็บข้อมูลทั้งหมดบน SSD ของ Mac mini ในโหมด WAL ที่รองรับการอ่านพร้อมกันจำนวนมาก: บัญชี แผนเรียน เกรด 869+ สรุปบรรยาย 349+ คลังควิซ และเคสซัพพอร์ต LINE',
    },
    analogy: {
      en: 'Like a lightning-fast indexed filing cabinet right next to the chef’s desk — zero network round-trip latency between app and data.',
      th: 'เหมือนตู้เอกสารจัดหมวดหมู่ที่วางอยู่ข้างโต๊ะทำงาน หยิบข้อมูลได้ทันทีไม่ต้องเสียเวลาวิ่งผ่านเครือข่าย',
    },
    specs: {
      en: 'better-sqlite3 in WAL mode, foreign keys enforced, daily automated backup.ts snapshots + pre-publish wave backups before every content import.',
      th: 'better-sqlite3 โหมด WAL เปิด Foreign Keys สำรองข้อมูลอัตโนมัติทุกวันและก่อนอัปโหลดเนื้อหาทุกรอบ',
    },
    security: {
      en: 'Lives only on encrypted FileVault macOS SSD inside Mac mini; zero direct external database port exists.',
      th: 'เก็บบนดิสก์ macOS ที่เข้ารหัส และไม่มีพอร์ตฐานข้อมูลเปิดสู่ภายนอกเลย',
    },
    resilience: {
      en: 'PRAGMA quick_check verifies integrity every night before copying to NAS; local rolling backups allow instant 1-minute rollback.',
      th: 'ตรวจความสมบูรณ์ PRAGMA quick_check ทุกคืนก่อนสำรองลง NAS และย้อนคืนได้ภายใน 1 นาที',
    },
    tags: ['SQLite WAL', 'NVMe SSD', 'Pre-Publish Backups'],
    filters: ['all', 'pdpa'],
  },
  {
    id: 'data-nas-backup',
    tier: 4,
    icon: '💾',
    pill: { en: 'Backup NAS · AES-256', th: 'Backup NAS · AES-256' },
    title: { en: 'Encrypted Nightly NAS Backups (Backup NAS)', th: 'Encrypted Off-Host Backup (Backup NAS · AES-256)' },
    short: { en: 'Nightly AES-256 encrypted disk image · auto-pruned at D+6 (PDPA 14-day SLA)', th: 'ภาพดิสก์เข้ารหัส AES-256 ทุกคืน ลบอัตโนมัติเมื่อครบ 6 วัน (ตามกฎ PDPA 14 วัน)' },
    role: {
      en: 'Protects against a total Mac mini SSD failure by sending an AES-256 encrypted, verified copy of the daily SQLite backup to Backup NAS over LAN every night, and automatically deleting copies at D+6.',
      th: 'ป้องกันกรณี Mac mini เสียหายทั้งเครื่อง โดยส่งไฟล์สำรองเข้ารหัส AES-256 ไปยัง Backup NAS ทุกคืน และลบสำเนาเก่าอัตโนมัติในวันที่ 6',
    },
    analogy: {
      en: 'Like locking a verified duplicate ledger in a fireproof off-site safe every night — and shredding ledgers older than 6 days so deleted student data can never linger.',
      th: 'เหมือนเก็บสมุดบัญชีสำรองในตู้เซฟกันไฟแยกเครื่องทุกคืน และทำลายเล่มที่เก่าเกิน 6 วันทิ้งอัตโนมัติตามสัญญา PDPA',
    },
    specs: {
      en: 'deploy/nas-backup.sh (launchd com.termtrail.nas-backup): PRAGMA quick_check → AES-256 encrypted compressed DMG → re-opens image to verify readability → uploads to Backup NAS → prunes ≥ 6 days (hard cap 12 days max).',
      th: 'deploy/nas-backup.sh: ตรวจ DB → เข้ารหัส AES-256 → ทดสอบเปิดอ่านซ้ำก่อนส่ง → อัปโหลดลง Backup NAS → ลบอัตโนมัติหลัง 6 วัน',
    },
    security: {
      en: 'No unencrypted temporary copy is ever created on NAS. Deleting old copies runs FIRST in the script so a full disk can never cause stale backups to violate the 14-day PDPA policy.',
      th: 'ไม่มีไฟล์ไม่เข้ารหัสบน NAS เลย และสคริปต์สั่งลบไฟล์เก่าเป็นขั้นตอนแรกสุดเสมอเพื่อให้มั่นใจว่าไม่เกินกำหนด PDPA 14 วัน',
    },
    resilience: {
      en: 'Keeps the newest verified copy up to 12 days if temporary NAS outages occur, so Termtrail is never left with zero backups.',
      th: 'มีระบบป้องกันไม่ให้ลบสำเนาล่าสุดหากคืนนั้นส่งสำรองไม่สำเร็จ (สูงสุดไม่เกิน 12 วัน)',
    },
    tags: ['Backup NAS', 'AES-256 DMG', 'Auto-Prune D+6', 'Verified Restore'],
    filters: ['all', 'pdpa', 'keys'],
  },
  {
    id: 'data-nas-journal',
    tier: 4,
    icon: '📜',
    pill: { en: 'Zero-Resurrection', th: 'PDPA Replay Log' },
    title: { en: 'Replayable Deletion Journal (Mac mini → Backup NAS)', th: 'Replayable Deletion Journal (UUID-Hashed)' },
    short: { en: 'UUID-hashed log synced in minutes · replays deletes after any disaster restore', th: 'ส่งบันทึกการลบแบบแฮช UUID ไป NAS ภายในไม่กี่นาที เพื่อลบซ้ำอัตโนมัติตอนกู้ระบบ' },
    role: {
      en: 'Solves the classic PDPA backup paradox: if the Mac mini dies and we restore yesterday’s backup from Backup NAS, this journal automatically replays every account deletion, AI opt-out, and revoked calendar token that happened after that backup.',
      th: 'แก้ปัญหาคลาสสิกของ PDPA: ถ้ากู้ฐานข้อมูลจากเมื่อวาน นักศึกษาที่กดลบบัญชีหรือปิด AI วันนี้จะไม่ถูกกู้กลับมา เพราะระบบจะเล่นคำสั่งลบซ้ำให้โดยอัตโนมัติ',
    },
    analogy: {
      en: 'Like a "Do Not Resurrect" ledger kept next to the backup safe — before reopening an older backup, the server checks the ledger and removes everyone who left.',
      th: 'เหมือนสมุดรายชื่อ "ผู้ที่ขอลบข้อมูลแล้ว" ที่ระบบจะเปิดเช็กและลบออกให้ครบก่อนเปิดให้บริการหลังกู้ Backup',
    },
    specs: {
      en: 'server/src/deletionJournal.ts + deploy/nas-journal.sh + deploy/nas-restore-journal.sh: stores ONLY opaque UUID/token SHA-256 hashes (zero emails/names), synced encrypted to Backup NAS within minutes.',
      th: 'deletionJournal.ts + nas-journal.sh เก็บเฉพาะแฮช UUID/โทเคน (ไม่มีชื่อหรืออีเมล) ซิงก์เข้ารหัสไปยัง Backup NAS ภายในไม่กี่นาที',
    },
    security: {
      en: 'Contains ZERO personal info (no email, no name — only random UUID hashes meaningless without the DB). Blocks startup into safe RESTORE_HOLD if a backup is older than the journal horizon.',
      th: 'ไม่มีข้อมูลส่วนบุคคลในไฟล์เลย (มีแค่แฮช UUID) และระบบจะหยุดเข้าโหมดปลอดภัยทันทีหากพยายามกู้ไฟล์ที่เก่าเกินช่วง Journal',
    },
    resilience: {
      en: 'Guarantees legal PDPA compliance even in a worst-case total hardware loss.',
      th: 'รับประกันความถูกต้องตามกฎหมาย PDPA แม้ในกรณีเครื่องหลักเสียหายสมบูรณ์',
    },
    tags: ['Zero PII Hashes', 'Minutes-Fast Sync', 'PDPA Gold Standard'],
    filters: ['all', 'pdpa'],
  },

  // TIER 5
  {
    id: 'worker-line-support',
    tier: 5,
    icon: '💬',
    pill: { en: 'Mac mini · 2-Lane SSE', th: 'Mac mini · 2-Lane SSE' },
    title: { en: '24/7 LINE Support Sidecars (Front-Desk + Engineer)', th: 'Event-Driven LINE Support Sidecars (2-Lane SSE)' },
    short: { en: 'Lane 1 replies to students in seconds · Lane 2 fixes bugs, runs 2,201 tests & deploys', th: 'เลน 1 ตอบนักศึกษาในไม่กี่วินาที · เลน 2 แก้บั๊ก รันเทสต์ 2,201 เคส และ Deploy จริง' },
    role: {
      en: 'Two specialized event-driven AI lanes running on Mac mini with zero polling: Lane 1 (Front-Desk) answers student questions immediately using verified KB & RU calendars, while Lane 2 (Support Engineer) picks up real bugs/data fixes, writes regression tests, and ships safely.',
      th: 'ระบบซัพพอร์ตแบบ 2 เลนที่ทำงานทันทีเมื่อมีข้อความเข้า: เลน 1 ตอบคำถามและปลอบใจนักศึกษาทันที ส่วนเลน 2 รับเคสแก้บั๊ก/ข้อมูล เขียนเทสต์ป้องกันซ้ำ และอัปเดตเว็บจริงอย่างปลอดภัย',
    },
    analogy: {
      en: 'Like a hospital ER: the triage nurse (Lane 1) helps every patient immediately in under a minute, while the surgeon (Lane 2) fixes complex issues in the operating room without making the waiting room wait.',
      th: 'เหมือนห้องฉุกเฉิน: พยาบาลคัดกรอง (เลน 1) ดูแลตอบคำถามทุกคนทันที ส่วนแพทย์ผ่าตัด (เลน 2) แก้ปัญหาเทคนิคหลังบ้านโดยไม่ทำให้คิวแชตติดขัด',
    },
    specs: {
      en: 'line_watcher.py (SSE from 127.0.0.1:3300) + line_triage.py + prompt.txt / builder_prompt.txt + KB; Lane 2 runs npm run build, 2,201 Vitest tests, git push, and deploy/update.sh.',
      th: 'line_watcher.py (รับ SSE จาก localhost:3300) + line_triage.py + KB; เลน 2 รันบิลด์และเทสต์ 2,201 เคสก่อน Deploy',
    },
    security: {
      en: 'Sensitive policy/human escalations are flagged for the co-founders via /stats and owner email alerts; student PII never leaves Mac mini logs unredacted.',
      th: 'เรื่องนโยบายหรือเคสซับซ้อนจะส่งต่อให้ผู้ก่อตั้งตัดสินใจผ่าน /stats และอีเมลเตือนทันที',
    },
    resilience: {
      en: '140/140 launch inquiries resolved; owner alert emails fire if either lane ever errors out.',
      th: 'ปิดเคสช่วงเปิดตัวได้ 140/140 เคส พร้อมระบบอีเมลเตือนเจ้าของทันทีหากเวิร์กเกอร์ค้าง',
    },
    tags: ['Event-Driven SSE', '2-Lane Triage', '140/140 Resolved'],
    filters: ['all', 'ai'],
  },
  {
    id: 'worker-whisper-pc',
    tier: 5,
    icon: '🎙️',
    pill: { en: 'GPU Node · 5090+4090', th: 'GPU Node · การ์ดจอคู่' },
    title: { en: 'GPU Transcription Workers (GPU Workstation)', th: 'เครื่องถอดเสียงด้วย GPU (GPU Workstation)' },
    short: { en: 'RTX 5090 (32GB) + RTX 4090 (24GB) · 3 parallel Whisper workers + SMB share', th: 'RTX 5090 + 4090 รัน Whisper 3 ตัวพร้อมกัน ถอดเสียงบรรยายเป็นข้อความ' },
    role: {
      en: 'Heavy-lifting local GPU workstation that downloads public RU On-Demand lecture audio and runs dual-pass speech-to-text (Thai Typhoon-Whisper + Whisper-Large-v3) across 3 parallel GPU workers, saving transcripts to its private SMB share.',
      th: 'เครื่องเวิร์กสเตชันการ์ดจอแรงสูงสำหรับถอดเสียงคำบรรยาย ม.รามฯ เป็นข้อความภาษาไทยและอังกฤษแบบ 2 รอบคู่ขนาน 3 ตัว เก็บไฟล์ไว้บนแชร์ส่วนตัว',
    },
    analogy: {
      en: 'Like three court stenographers listening to 2-hour university lectures at 20× speed, writing down every word with timestamps.',
      th: 'เหมือนนักชวเลข 3 คนที่ฟังเลกเชอร์ 2 ชั่วโมงพร้อมกันด้วยความเร็ว 20 เท่าแล้วพิมพ์ออกมาทุกคำพร้อมเวลา',
    },
    specs: {
      en: 'Windows PC (96GB RAM, RTX 5090 32GB + RTX 4090 24GB): workers pc-5090, pc-4090, pc-4090-2 using atomic .worker-claim locks to prevent duplicate work; exposes /lectures (Private SMB Share) over Tailscale SMB.',
      th: 'PC แรม 96GB + RTX 5090 & 4090 รัน Worker 3 ตัวพร้อมไฟล์ล็อก .worker-claim กันทำงานซ้ำ แชร์ผ่าน Tailscale SMB',
    },
    security: {
      en: 'Processes ONLY public university lecture recordings — ZERO student personal data ever touches GPU Workstation. Completely unreachable from the public internet.',
      th: 'ประมวลผลเฉพาะคลิปบรรยายสาธารณะ ไม่มีข้อมูลส่วนตัวนักศึกษาบน GPU Workstation เลย และเข้าถึงจากเน็ตสาธารณะไม่ได้',
    },
    resilience: {
      en: 'Stale claim recovery and per-chunk checkpoints mean if power flickers, a worker resumes from the exact 20-second chunk instead of restarting.',
      th: 'บันทึกความคืบหน้าทีละท่อน 20 วินาที หากไฟดับก็ทำต่อจากท่อนเดิมได้ทันทีไม่เสียงาน',
    },
    tags: ['RTX 5090 + 4090', '96GB RAM', 'Zero Student PII'],
    filters: ['all', 'ai'],
  },
  {
    id: 'worker-editorial-macbook',
    tier: 5,
    icon: '✍️',
    pill: { en: 'MacBook Pro M5 Max', th: 'MacBook Pro M5 Max' },
    title: { en: 'Editorial Review & Publishing Workers (MacBook Pro · Qwen 4 35B)', th: 'ระบบตรวจแก้และตีพิมพ์สรุป (MacBook Pro · Qwen 4 35B)' },
    short: { en: 'M5 Max 128GB · MLX 3rd-pass audio check → Local Qwen 4 35B Review & Skeptic QA → DB Import', th: 'ตรวจเสียงรอบ 3 (MLX) → Qwen 4 35B เรียบเรียง & จับผิดอิสระ (Skeptic) → นำเข้า DB' },
    role: {
      en: 'Ensures lecture summaries are accurate and NEVER hallucinate at $0 cloud token cost. Runs local MLX audio re-transcription on unclear chunks, drafts structured Thai/EN summaries via locally hosted Qwen 4 35B-A3B, runs an independent Skeptic verifier, takes a fresh DB backup, and publishes in waves.',
      th: 'คุมคุณภาพสรุปคำบรรยายไม่ให้ AI แต่งเรื่องเองด้วยต้นทุน API 0 บาท: ฟังท่อนไม่ชัดซ้ำด้วย MLX → เขียนสรุปด้วย Qwen 4 35B ในเครื่อง → ตรวจจับผิดอิสระ (Skeptic) → สำรอง DB → นำเข้าสู่ระบบจริงเป็นระลอก (Wave)',
    },
    analogy: {
      en: 'Like an in-house newspaper editorial room with a fact-checker who replays the audio tape whenever a sentence looks suspicious, refusing to print until every fact matches.',
      th: 'เหมือนกองบรรณาธิการในบ้านที่มีนักตรวจสอบข้อเท็จจริงคอยกรอเทปฟังซ้ำทุกจุดที่สงสัย ห้ามตีพิมพ์จนกว่าจะตรงเทป 100%',
    },
    specs: {
      en: 'Apple M5 Max (128GB unified RAM): local MLX Whisper third-pass, locally hosted Qwen 4 35B-A3B (llama-server :9095, OpenAI-compatible + native tool calling), wave.sh pre-publish DB backup + SQLite import + Mac mini KB sync.',
      th: 'MacBook Pro M5 Max 128GB: รัน MLX ฟังซ้ำ + Qwen 4 35B-A3B ในเครื่อง (llama-server :9095) + wave.sh สำรอง DB ก่อนอัปโหลดทุก Wave',
    },
    security: {
      en: 'Connects to Mac mini and GPU Workstation strictly over encrypted Tailscale WireGuard SSH/SMB. Zero third-party cloud LLM uploads; every publish wave takes an automatic pre-publish SQLite backup first.',
      th: 'เชื่อมต่อ Mac mini และ GPU Workstation ผ่าน Tailscale เข้ารหัสเท่านั้น ไม่ส่งข้อมูลออกคลาวด์ภายนอก และสำรอง DB ก่อนนำเข้าทุกครั้ง',
    },
    resilience: {
      en: 'Atomic inflight.txt queue + local Qwen 4 35B means zero external rate limits or per-token bills, maintaining 100% v2 quality pass rate across 869+ published summaries.',
      th: 'รัน Qwen 4 35B ในเครื่องเองจึงไม่ติดลิมิตหรือเสียค่าโทเคนรายเดือน รักษามาตรฐานผ่านเกณฑ์ 100% กว่า 869 สรุปแล้ว',
    },
    tags: ['Qwen 4 35B Local', 'M5 Max 128GB', '$0 API Cost', '869+ Live'],
    filters: ['all', 'ai'],
  },
  {
    id: 'worker-quiz-macbook',
    tier: 5,
    icon: '📝',
    pill: { en: 'Quiz & Exam Engine', th: 'โรงงานข้อสอบและควิซ' },
    title: { en: 'Quiz & Mock Exam Bank Workers (Local Qwen 4 35B)', th: 'ระบบสร้างคลังควิซและข้อสอบจำลอง (Qwen 4 35B ในเครื่อง)' },
    short: { en: 'Locally hosted Qwen 4 35B generation → blind QA → cross-course dedup → $0 API cost', th: 'สร้างข้อสอบด้วย Qwen 4 35B ในเครื่อง → ตรวจซ้ำแบบปิดเฉลย → กันซ้ำ → ค่า API 0 บาท' },
    role: {
      en: 'Turns every verified lecture transcript into a 25-question interactive quiz bank with exact timestamp citations using locally hosted Qwen 4 35B-A3B. Runs blind answer verification (a second pass solves every question independently to catch ambiguous choices) and cross-course deduplication — with zero recurring cloud LLM fees.',
      th: 'แปลงบทบรรยายที่ผ่านการตรวจแล้วเป็นคลังควิซ 25 ข้อพร้อมอ้างอิงนาทีที่อาจารย์พูดด้วย Qwen 4 35B บนเครื่องเราเอง มีรอบตรวจแบบไม่ดูเฉลยเพื่อตัดข้อกำกวม และเช็กไม่ให้คำถามซ้ำข้ามคาบ โดยไม่เสียค่า API คลาวด์เลย',
    },
    analogy: {
      en: 'Like an in-house professor writing an exam and asking a teaching assistant to take it blind — fixing every trick question before students see it, at zero outside consulting fee.',
      th: 'เหมือนอาจารย์ออกข้อสอบแล้วให้ผู้ช่วยสอนลองทำโดยไม่บอกเฉลย ข้อไหนกำกวมหรือผิดจะถูกแก้ทันทีโดยไม่ต้องจ่ายค่าจ้างภายนอก',
    },
    specs: {
      en: 'lecture-quiz-v2 pipeline powered by local Qwen 4 35B-A3B (MacBook Pro M5 Max llama-server :9095, OpenAI-compatible API), blind item & flagged-point reviewer, cross-course dedup, import --dry-run + pre-import DB backup (349+ banks / 8,725+ questions live).',
      th: 'ไปป์ไลน์ lecture-quiz-v2 ขับเคลื่อนด้วย Qwen 4 35B-A3B บน MacBook Pro (:9095) ตรวจแบบปิดเฉลย + กันซ้ำ + ทดสอบ dry-run ก่อนขึ้นจริง (349+ ชุด / 8,725+ ข้อ)',
    },
    security: {
      en: '100% local execution on published course transcripts — zero student data and zero third-party LLM API calls. Dry-run schema validation runs before touching live SQLite.',
      th: 'ประมวลผลในเครื่อง 100% จากบทบรรยายที่ตีพิมพ์แล้ว ไม่มีข้อมูลนักศึกษาและไม่ส่งออกคลาวด์ภายนอก พร้อมตรวจ dry-run ก่อนนำเข้าทุกครั้ง',
    },
    resilience: {
      en: 'Automated option rebalancing (bankOptionOrder.ts) prevents A/B/C/D bias; local Qwen 4 35B makes Termtrail financially sustainable forever as a free volunteer app.',
      th: 'มีระบบกระจายตัวเลือก ก/ข/ค/ง อัตโนมัติ และการรัน Qwen 4 35B ในเครื่องช่วยให้ Termtrail เปิดฟรีได้ยั่งยืนตลอดไป',
    },
    tags: ['Qwen 4 35B Local', 'Blind QA', '8,725+ Questions', '$0 Cloud Cost'],
    filters: ['all', 'ai'],
  },

  // TIER 6
  {
    id: 'ext-identity',
    tier: 6,
    icon: '🔑',
    pill: { en: 'Google · Apple', th: 'Google · Apple' },
    title: { en: 'Google & Apple (OAuth, Stores, Push)', th: 'Google และ Apple (ล็อกอิน, สโตร์, Push)' },
    short: { en: 'Identity verification, App Store / Play Store distribution, empty push wakeups', th: 'ยืนยันตัวตน แจกจ่ายแอป และส่งสัญญาณปลุกแจ้งเตือนแบบไร้ข้อความ' },
    role: {
      en: 'Handles secure single sign-on (Google OAuth 2.0 & Sign in with Apple), distributes our Capacitor 8 mobile apps, and relays empty VAPID push wakeup pings to sleeping devices.',
      th: 'ดูแลการล็อกอินที่ปลอดภัย แจกจ่ายแอปบน App Store/Play Store และส่งสัญญาณปลุกแอปเมื่อถึงเวลาเตือน',
    },
    analogy: {
      en: 'Trusted ID issuers and mobile delivery couriers — they verify who you are without ever seeing your study grades or notes.',
      th: 'เหมือนผู้ออกบัตรประชาชนและบุรุษไปรษณีย์ที่แค่เคาะประตู โดยไม่มีวันเห็นเกรดหรือโน้ตของนักศึกษา',
    },
    specs: {
      en: 'accounts.google.com, oauth2.googleapis.com, appleid.apple.com JWKS, FCM & APNs empty push endpoints.',
      th: 'Google OAuth 2.0, Apple JWKS, และระบบ Push ปลายทางแบบไม่ใส่ข้อความ (Empty VAPID)',
    },
    security: {
      en: 'Strict PDPA data minimization: minimal OAuth identity scopes only (zero profile photos, zero passwords). Push payloads are completely empty so no study data traverses Google/Apple.',
      th: 'ยึดหลัก PDPA เก็บข้อมูลน้อยที่สุด: ขอสิทธิ์ OAuth เฉพาะยืนยันตัวตน (ไม่เก็บรูปโปรไฟล์ ไม่เก็บรหัสผ่าน) และสัญญาณ Push ไม่มีข้อมูลเนื้อหาใดๆ ติดไปด้วย',
    },
    resilience: {
      en: 'Dual providers (Apple + Google) mean an outage at one provider never locks out users linked to the other.',
      th: 'มีทั้ง Apple และ Google หากฝั่งหนึ่งขัดข้อง อีกฝั่งยังใช้งานได้',
    },
    tags: ['OAuth 2.0', 'JWKS', 'Empty Push'],
    filters: ['all', 'pdpa', 'keys'],
  },
  {
    id: 'ext-line',
    tier: 6,
    icon: '💚',
    pill: { en: 'LINE Platform', th: 'LINE OA' },
    title: { en: 'LINE Official Account & Messaging API', th: 'LINE Official Account (@termtrail)' },
    short: { en: 'Primary Thai student support channel · HMAC-SHA256 signed webhooks', th: 'ช่องทางซัพพอร์ตหลักของนักศึกษาไทย ยืนยันลายเซ็น Webhook ทุกข้อความ' },
    role: {
      en: 'Delivers student text messages, screenshots, and stickers to Termtrail’s backend via HTTPS webhook and delivers Nong Term’s replies back to students in Thai or English.',
      th: 'ส่งข้อความและภาพหน้าจอจากนักศึกษามาที่เซิร์ฟเวอร์ผ่าน Webhook และส่งคำตอบของน้องเทอมกลับไปหานักศึกษา',
    },
    analogy: {
      en: 'Like a tamper-evident courier pouch — every message carries a wax seal (HMAC signature) proving it genuinely came from LINE.',
      th: 'เหมือนซองเอกสารประทับครั่ง (ลายเซ็น HMAC) ที่ยืนยันได้ว่าข้อความมาจาก LINE จริงไม่ได้ถูกปลอมแปลง',
    },
    specs: {
      en: 'Webhook → Cloudflare → Express (verifies X-Line-Signature HMAC-SHA256); outbound calls to api.line.me/v2/bot/message/{reply,push} and api-data.line.me for screenshots.',
      th: 'ตรวจ X-Line-Signature ด้วย HMAC-SHA256 ทุกครั้ง และตอบกลับผ่าน api.line.me',
    },
    security: {
      en: 'Forged webhook requests fail HMAC verification immediately (401). Channel Secret & Access Token live solely in Mac mini env.',
      th: 'คำขอปลอมจะถูกปฏิเสธทันที (401) และคีย์ลับเก็บเฉพาะใน Mac mini',
    },
    resilience: {
      en: 'Reply token fallback to push API guarantees answers arrive even if a complex answer takes longer than LINE’s short reply window.',
      th: 'หากตอบช้าเกินช่วง Reply Token ระบบสลับใช้ Push API ให้อัตโนมัติเพื่อให้คำตอบถึงมือนักศึกษาเสมอ',
    },
    tags: ['HMAC-SHA256', 'api.line.me', 'Screenshot Support'],
    filters: ['all', 'keys'],
  },
  {
    id: 'ext-ai',
    tier: 6,
    icon: '🧠',
    pill: { en: 'Local Qwen + Support AI', th: 'Qwen ในเครื่อง + AI ซัพพอร์ต' },
    title: { en: 'Self-Hosted Qwen 4 35B & Support Model Pools', th: 'Qwen 4 35B (โฮสต์เอง) และโมเดลซัพพอร์ต' },
    short: { en: 'Local Qwen 4 35B replaces cloud LLM bills · Claude/Gemini assist 24/7 LINE support', th: 'Qwen 4 35B บนเครื่องเราเองแทนคลาวด์ลดต้นทุนเป็น 0 · Claude/Gemini ช่วยซัพพอร์ต LINE' },
    role: {
      en: 'Locally hosted Qwen 4 35B-A3B on MacBook Pro M5 Max (128GB) handles transcript editorial review, quiz bank writing, and opt-in in-app study assistance at $0 per-token cost. Claude/Gemini assist the 24/7 LINE support sidecars.',
      th: 'Qwen 4 35B-A3B ที่โฮสต์เองบน MacBook Pro M5 Max (128GB) ดูแลการตรวจสรุป การเขียนคลังควิซ และฟีเจอร์ช่วยเรียนในแอปโดยไม่เสียค่าโทเคนรายครั้ง ส่วน Claude/Gemini ช่วยดูแลทีมซัพพอร์ต LINE 24 ชม.',
    },
    analogy: {
      en: 'Like owning our own solar-powered printing & tutoring studio instead of paying metered hotel rates for every page.',
      th: 'เหมือนมีโรงพิมพ์และห้องติวส่วนตัวที่ใช้ไฟโซลาร์เซลล์เอง แทนที่จะต้องจ่ายค่าเช่ารายแผ่นให้คลาวด์ภายนอก',
    },
    specs: {
      en: 'Qwen4-35B-A3B + mmproj vision served via llama-server (:9095, OpenAI-compatible /v1/chat/completions) over Tailscale; Antigravity orchestrates LINE support sidecars.',
      th: 'Qwen4-35B-A3B + Vision ผ่าน llama-server (:9095) ในวง Tailscale + Antigravity คุมทีมซัพพอร์ต LINE',
    },
    security: {
      en: 'Strict AI Consent gate (aiConsent.ts): even with our own local Qwen 4 35B, if a student says "No" to AI, zero student notes are processed. Zero third-party cloud LLM data retention risk.',
      th: 'ยังยึดกฎยินยอม AI (aiConsent.ts) เคร่งครัด หากนักศึกษาไม่ยินยอมจะไม่ส่งโน้ตให้ AI เลย และไม่มีความเสี่ยงข้อมูลค้างบนคลาวด์ AI ภายนอก',
    },
    resilience: {
      en: 'Core Termtrail features (study plan, exams, published summaries, quizzes, flashcards) work 100% independently even if MacBook Pro is offline.',
      th: 'ฟีเจอร์หลักทั้งหมด (แผนเรียน ตารางสอบ สรุปที่ตีพิมพ์แล้ว ควิซ แฟลชการ์ด) ทำงานได้ 100% แม้ MacBook Pro จะปิดอยู่',
    },
    tags: ['Qwen 4 35B Local', '100% Data Sovereignty', '$0 Token Bill'],
    filters: ['all', 'pdpa', 'keys', 'ai'],
  },
  {
    id: 'ext-infra-ru',
    tier: 6,
    icon: '🏛️',
    pill: { en: 'Tailscale · GitHub · RU', th: 'Tailscale · GitHub · ม.รามฯ' },
    title: { en: 'Tailscale VPN, GitHub & Official RU Sources', th: 'Tailscale VPN, GitHub และแหล่งข้อมูลทางการ ม.รามฯ' },
    short: { en: 'Encrypted WireGuard mesh · Git release pipeline · read-only official RU data', th: 'เครือข่าย WireGuard เข้ารหัส · คลังโค้ด GitHub · ข้อมูลทางการ ม.รามฯ แบบอ่านอย่างเดียว' },
    role: {
      en: 'Tailscale forms an encrypted private WireGuard mesh linking Mac mini, MacBook Pro, and GPU Workstation. GitHub stores versioned code for auditable deploys. RU public portals provide official curriculum, exam schedules, and lecture recordings.',
      th: 'Tailscale เชื่อม 3 เครื่องด้วย VPN เข้ารหัสส่วนตัว · GitHub เก็บโค้ดและประวัติการเปลี่ยนแปลงทุกเวอร์ชัน · เว็บทางการ ม.รามฯ เป็นแหล่งข้อมูลหลักสูตร ตารางสอบ และวิดีโอบรรยายสาธารณะ',
    },
    analogy: {
      en: 'Tailscale is a private underground subway between our own computers; GitHub is the versioned recipe book; RU’s public site is the official university notice board.',
      th: 'Tailscale คือรถไฟใต้ดินส่วนตัวระหว่างเครื่องของเรา · GitHub คือสมุดบันทึกสูตรทุกเวอร์ชัน · เว็บ ม.รามฯ คือบอร์ดประกาศทางการ',
    },
    specs: {
      en: 'Tailscale WireGuard mesh (*.ts.net (Private Tailnet)), GitHub private repo (private Git release branch + deploy/update.sh), read-only public RU sources (ondemand.ru.ac.th, calendar.ru.ac.th, beta-e-service.ru.ac.th, ru.ac.th).',
      th: 'Tailscale WireGuard, GitHub ส่วนตัว, และข้อมูลสาธารณะ ม.รามฯ (ondemand / calendar / beta-e-service / ru.ac.th)',
    },
    security: {
      en: 'SSH and SMB file shares exist ONLY inside Tailscale — invisible to the internet. We NEVER ask for or store a student’s university e-Service password.',
      th: 'SSH และแชร์ไฟล์เปิดเฉพาะใน Tailscale เท่านั้น และ Termtrail ไม่เคยขอหรือเก็บรหัสผ่าน e-Service ม.รามฯ ของนักศึกษาเลย',
    },
    resilience: {
      en: 'Because official RU curriculum/schedules are indexed locally into Termtrail, students can still check exam times even when RU’s own website slows down during registration week!',
      th: 'เพราะจัดทำดัชนีข้อมูลไว้ในระบบเอง นักศึกษาจึงเปิดเช็กตารางสอบได้ลื่นๆ แม้ช่วงลงทะเบียนที่เว็บมหาวิทยาลัยอาจช้า',
    },
    tags: ['WireGuard Mesh', 'Zero RU Passwords', 'Auditable Git'],
    filters: ['all', 'pdpa', 'keys'],
  },
];

interface NetItem {
  id: string;
  zone: Bi;
  title: Bi;
  sub: Bi;
  role: Bi;
  analogy: Bi;
  specs: Bi;
  security: Bi;
  resilience: Bi;
  tags: string[];
  filters: FocusFilter[];
}

const NET_ITEMS: Record<string, NetItem> = {
  'net-clients': {
    id: 'net-clients',
    zone: { en: 'Zone A · Public Internet', th: 'โซน A · อินเทอร์เน็ตสาธารณะ' },
    title: { en: 'Students (Web · iOS · Android · LINE)', th: 'นักศึกษา (เว็บ · iOS · Android · LINE)' },
    sub: { en: 'TLS 1.3 HTTPS (443) only', th: 'เข้ารหัส TLS 1.3 HTTPS (443) เท่านั้น' },
    role: {
      en: 'Every student device connects exclusively over encrypted HTTPS (port 443) to termtrail.com — never directly to our home IP address.',
      th: 'อุปกรณ์นักศึกษาทุกเครื่องเชื่อมต่อผ่าน HTTPS เข้ารหัส (พอร์ต 443) ไปที่ termtrail.com เท่านั้น ไม่มีวันต่อตรงถึง IP บ้าน',
    },
    analogy: { en: 'Like mailing letters only to a secure corporate P.O. box.', th: 'เหมือนส่งจดหมายไปที่ตู้ ปณ. กลาง ไม่เคยเห็นที่อยู่จริงข้างใน' },
    specs: { en: 'TLS 1.3, HSTS 1-year lock, HttpOnly session cookie, empty VAPID push wakeup.', th: 'TLS 1.3 + HSTS 1 ปี + คุกกี้ HttpOnly + สัญญาณ Push แบบไม่ใส่ข้อความ' },
    security: { en: 'Plain HTTP is rejected and auto-upgraded to HTTPS both at Cloudflare and in Express transport.ts.', th: 'บังคับเปลี่ยน HTTP เป็น HTTPS ทั้งที่ Cloudflare และในโค้ด Express' },
    resilience: { en: 'Works smoothly on 4G/5G campus networks and dorm Wi-Fi.', th: 'รองรับทั้งเน็ตมือถือ 4G/5G และ Wi-Fi หอพัก' },
    tags: ['HTTPS 443', 'TLS 1.3', 'HSTS'],
    filters: ['all', 'pdpa'],
  },
  'net-cloudflare': {
    id: 'net-cloudflare',
    zone: { en: 'Zone B · Cloudflare Global Edge', th: 'โซน B · ด่านหน้า Cloudflare ทั่วโลก' },
    title: { en: 'Cloudflare Edge (DNS · TLS · WAF · Tunnel)', th: 'Cloudflare Edge (DNS · ใบรับรอง · WAF · อุโมงค์)' },
    sub: { en: 'Masks home IP · terminates SSL/TLS · stops DDoS', th: 'ซ่อน IP บ้าน · จัดการ SSL/TLS · กันโจมตี DDoS' },
    role: {
      en: 'Absorbs all public traffic first, validates SSL/TLS certificates, blocks malicious bots/DDoS, and routes valid requests down the encrypted outbound tunnel to Mac mini.',
      th: 'รับทราฟฟิกสาธารณะทั้งหมดเป็นด่านแรก ตรวจใบรับรอง SSL/TLS กรองบอต/DDoS แล้วส่งคำขอที่ปลอดภัยผ่านอุโมงค์เข้ารหัสลงมาที่ Mac mini',
    },
    analogy: { en: 'An airport security checkpoint miles away from the private terminal.', th: 'เหมือนจุดตรวจความปลอดภัยสนามบินที่อยู่ห่างออกไปก่อนถึงอาคารจริง' },
    specs: { en: 'Anycast DNS, Universal SSL/TLS certs, Edge WAF, Cloudflare Tunnel ingress, Email Routing & Sending API.', th: 'Anycast DNS, ใบรับรอง SSL/TLS อัตโนมัติ, WAF, Cloudflare Tunnel และระบบอีเมล' },
    security: { en: 'Real home ISP IP is never published in DNS records.', th: 'ไม่เคยเปิดเผย IP อินเทอร์เน็ตบ้านในระบบ DNS เลย' },
    resilience: { en: 'Automatic failover across Cloudflare’s global edge nodes.', th: 'สลับโหนดอัตโนมัติทั่วโลกเมื่อมีปัญหา' },
    tags: ['Universal TLS', 'Edge WAF', 'Hidden Origin IP'],
    filters: ['all', 'pdpa', 'keys'],
  },
  'net-firewall': {
    id: 'net-firewall',
    zone: { en: 'Perimeter · Home Router Firewall', th: 'กำแพงไฟ · เราเตอร์บ้าน' },
    title: { en: 'Zero-Port-Forwarding Firewall Boundary', th: 'แนวไฟร์วอลล์แบบปิดพอร์ตขาเข้า 100%' },
    sub: { en: '0 inbound ports open (no 80, 443, 22, or 445)', th: 'ไม่เปิดพอร์ตขาเข้าเลย (ปิด 80, 443, 22, 445 ทั้งหมด)' },
    role: {
      en: 'Eliminates the #1 risk of self-hosting: port scanning and brute-force attacks. The home router blocks 100% of unsolicited inbound connections because both Cloudflare Tunnel and Tailscale dial OUTBOUND.',
      th: 'ปิดความเสี่ยงอันดับ 1 ของการโฮสต์เอง: เราเตอร์บล็อกการเชื่อมต่อขาเข้า 100% เพราะทั้ง Cloudflare Tunnel และ Tailscale เป็นการเชื่อมต่อขาออกทั้งหมด',
    },
    analogy: { en: 'A bank vault with no exterior keyhole at all — doors only open from the inside out.', th: 'เหมือนห้องนิรภัยที่ไม่มีรูกุญแจด้านนอกเลย เปิดเชื่อมได้จากข้างในออกไปเท่านั้น' },
    specs: { en: 'NAT firewall with zero port forwards + Express loopback guard (127.0.0.1:3300).', th: 'ไฟร์วอลล์ NAT ไม่เปิด Port Forward + Express ล็อกรับเฉพาะ 127.0.0.1:3300' },
    security: { en: 'Defense in depth: even if the router firewall were disabled, Express refuses connections not coming from localhost.', th: 'ป้องกัน 2 ชั้น: แม้ไฟร์วอลล์เราเตอร์หลุด Express ก็ปฏิเสธการเชื่อมต่อจากภายนอกอยู่ดี' },
    resilience: { en: 'Zero manual DDNS updates needed even if the ISP changes the home IP address.', th: 'แม้ผู้ให้บริการเน็ตเปลี่ยน IP บ้าน ระบบก็ยังทำงานต่อได้ทันทีโดยไม่ต้องแก้ DNS' },
    tags: ['0 Open Ports', 'Outbound-Only', 'Defense in Depth'],
    filters: ['all', 'pdpa', 'keys'],
  },
  'net-macmini': {
    id: 'net-macmini',
    zone: { en: 'Zone C · Tailscale Mesh (Production Host)', th: 'โซน C · เครือข่าย Tailscale (เครื่องโปรดักชัน)' },
    title: { en: 'Production Origin Host · Mac mini (24/7)', th: 'Production Origin Host · Mac mini (24 ชม.)' },
    sub: { en: '127.0.0.1:3300 · SQLite WAL · cloudflared · LINE Sidecars', th: '127.0.0.1:3300 · SQLite WAL · cloudflared · ซัพพอร์ต LINE' },
    role: {
      en: 'Dedicated always-on server running Termtrail’s Express backend, SQLite WAL database, Cloudflare Tunnel daemon, watchdog monitor, LINE 2-lane support sidecars, and nightly NAS backup jobs.',
      th: 'เครื่องหลักเปิด 24 ชม. รันเซิร์ฟเวอร์ Termtrail, ฐานข้อมูล SQLite WAL, อุโมงค์ Cloudflare, ระบบเฝ้าระวัง, ทีมซัพพอร์ต LINE และงานสำรอง NAS ทุกคืน',
    },
    analogy: { en: 'The quiet 24/7 operations center — low power, silent, and always online.', th: 'ศูนย์ปฏิบัติการหลักที่เงียบ ประหยัดไฟ และเปิดรับใช้ตลอด 24 ชั่วโมง' },
    specs: { en: 'Apple Silicon Mac mini, launchd services, 127.0.0.1:3300 loopback-only, Tailscale IP (SSH admin only), local chmod 600 secret vault.', th: 'Mac mini คุมด้วย launchd, พอร์ต 127.0.0.1:3300, Tailscale SSH สำหรับแอดมิน, เก็บคีย์ลับ chmod 600' },
    security: { en: 'Holds the API keys & NAS passphrase (never stored on NAS). Admin SSH works ONLY over Tailscale.', th: 'เก็บคีย์ลับและรหัสผ่าน NAS แยกไว้ที่นี่ และ SSH เข้าได้เฉพาะผ่าน Tailscale' },
    resilience: { en: 'Auto-restarts via launchd; watchdog.sh + owner email alerts detect any slowdown or crash.', th: 'รีสตาร์ทอัตโนมัติด้วย launchd พร้อม watchdog.sh และอีเมลเตือนหากมีปัญหา' },
    tags: ['127.0.0.1:3300', 'Always-On', 'Secret Vault'],
    filters: ['all', 'pdpa', 'keys'],
  },
  'net-macbook': {
    id: 'net-macbook',
    zone: { en: 'Zone C · Tailscale Mesh (Local AI & Control Plane)', th: 'โซน C · เครือข่าย Tailscale (AI ในเครื่องและควบคุมคุณภาพ)' },
    title: { en: 'MacBook Pro M5 Max (128GB · Local Qwen 4 35B Host)', th: 'MacBook Pro M5 Max (128GB · โฮสต์ Qwen 4 35B ในเครื่อง)' },
    sub: { en: 'Qwen 4 35B-A3B (:9095) · MLX 3rd-pass · Skeptic QA · Quiz Writer', th: 'Qwen 4 35B-A3B (:9095) · ตรวจเสียง MLX · จับผิดสรุป · เขียนควิซ' },
    role: {
      en: 'Local AI powerhouse & Quality Control station. Hosts Qwen 4 35B-A3B (with vision) in 128GB unified memory to handle transcript review, Skeptic QA, quiz bank writing, and opt-in AI helpers at $0 cloud token cost — pushing verified waves & Git releases to Mac mini over Tailscale.',
      th: 'ศูนย์พลัง AI ในเครื่องและแล็บ QC: โฮสต์ Qwen 4 35B-A3B บนแรม 128GB เพื่อตรวจบทบรรยาย ทำสรุป เขียนคลังควิซ และช่วยเรียนในแอปโดยไม่เสียค่าโทเคนคลาวด์ แล้วส่งขึ้น Mac mini ผ่าน Tailscale',
    },
    analogy: { en: 'Our own private AI brain and QA studio sitting inside the locked office — zero metered cloud API bills.', th: 'สมอง AI และห้องแล็บ QC ส่วนตัวในบ้าน ไม่ต้องจ่ายค่า API คลาวด์ตามการใช้งาน' },
    specs: { en: 'Apple M5 Max · 128GB unified RAM · llama-server (:9095, Qwen4-35B-A3B + mmproj) · MLX Whisper · Tailscale WireGuard · deploy/update.sh.', th: 'Apple M5 Max แรม 128GB · llama-server (:9095 Qwen4-35B-A3B) · MLX Whisper · Tailscale WireGuard' },
    security: { en: 'Zero public services exposed; llama-server (:9095) requires Bearer API key and is reachable ONLY over Tailscale — full PDPA data sovereignty.', th: 'ไม่เปิดบริการสู่สาธารณะ llama-server (:9095) บังคับคีย์และเข้าถึงได้เฉพาะใน Tailscale เท่านั้น' },
    resilience: { en: 'Can be closed or taken on the road anytime — Termtrail’s live website, published summaries, quizzes & LINE support stay 100% online on Mac mini!', th: 'ปิดเครื่องหรือพกออกไปข้างนอกได้ทุกเมื่อ เว็บจริง สรุป ควิซ และ LINE ซัพพอร์ตบน Mac mini ยังทำงานต่อ 100%' },
    tags: ['Qwen 4 35B Local', 'M5 Max 128GB', '$0 Cloud LLM Bill'],
    filters: ['all', 'pdpa', 'ai'],
  },
  'net-patpc': {
    id: 'net-patpc',
    zone: { en: 'Zone C · Tailscale Mesh (GPU Worker Node)', th: 'โซน C · เครือข่าย Tailscale (เครื่องประมวลผล GPU)' },
    title: { en: 'GPU Workstation (RTX 5090 + RTX 4090 · 96GB RAM)', th: 'GPU Workstation (RTX 5090 + 4090 · แรม 96GB)' },
    sub: { en: '3 parallel GPU Whisper workers + private SMB lecture share', th: 'รัน Whisper บน GPU 3 ตัวพร้อมกัน + แชร์ไฟล์บรรยายส่วนตัว' },
    role: {
      en: 'Dedicated dual-GPU muscle that transcribes hundreds of hours of public Ramkhamhaeng lecture audio locally (zero per-minute cloud transcription bills!).',
      th: 'ขุมพลังการ์ดจอคู่ที่ถอดเสียงบรรยาย ม.รามฯ หลายร้อยชั่วโมงได้เองในบ้าน ประหยัดค่าถอดเสียงคลาวด์มหาศาล',
    },
    analogy: { en: 'A high-speed industrial printing press in the back workshop — loud, fast, and totally walled off from customer records.', th: 'เหมือนโรงพิมพ์ความเร็วสูงด้านหลัง ทำงานหนักได้เร็วมากและแยกขาดจากข้อมูลส่วนตัวลูกค้า 100%' },
    specs: { en: 'Windows workstation, RTX 5090 32GB + RTX 4090 24GB, 96GB RAM, SMB share (/lectures (Private SMB Share)) accessible only on LAN/Tailscale.', th: 'Windows แรม 96GB + RTX 5090/4090 แชร์ SMB เฉพาะใน LAN และ Tailscale' },
    security: { en: 'Holds ZERO student accounts or PII — only public lecture audio/transcripts. No public internet ingress.', th: 'ไม่มีข้อมูลนักศึกษาเลย มีแค่ไฟล์บรรยายสาธารณะ และเข้าจากอินเทอร์เน็ตไม่ได้' },
    resilience: { en: 'If GPU Workstation reboots or sleeps, live Termtrail is completely unaffected; workers resume from chunk checkpoints.', th: 'หาก GPU Workstation ปิดหรือรีสตาร์ท เว็บ Termtrail ใช้งานได้ปกติ 100% และถอดเสียงต่อจากจุดเดิมได้' },
    tags: ['RTX 5090 + 4090', 'Zero Student PII', 'Private SMB'],
    filters: ['all', 'ai'],
  },
  'net-nas': {
    id: 'net-nas',
    zone: { en: 'Zone D · Isolated Home LAN Vault', th: 'โซน D · ตู้เซฟสำรองข้อมูลในวง LAN' },
    title: { en: 'Backup NAS (Encrypted Off-Host Vault)', th: 'Backup NAS (ระบบจัดเก็บสำรองข้อมูลเข้ารหัส)' },
    sub: { en: 'LAN SMB · AES-256 DB Images (D+6 prune) + UUID Deletion Journal', th: 'LAN SMB · ไฟล์สำรอง AES-256 (ลบอัตโนมัติวันที่ 6) + บันทึกลบย้อนหลัง' },
    role: {
      en: 'Separate physical storage box holding nightly AES-256 encrypted database snapshots and minutes-fresh encrypted Deletion Journals so a single-machine failure never loses student study plans.',
      th: 'เครื่องจัดเก็บข้อมูลแยกต่างหาก เก็บไฟล์สำรองฐานข้อมูลเข้ารหัส AES-256 ทุกคืน และบันทึกการลบข้อมูลย้อนหลัง',
    },
    analogy: { en: 'A separate fireproof safe across the room whose combination is NOT taped to the safe.', th: 'ตู้เซฟกันไฟแยกเครื่อง ที่ไม่ได้แปะรหัสเปิดตู้ไว้บนตัวตู้' },
    specs: { en: 'Private LAN SMB share; receives AES-256 DMG from nas-backup.sh and encrypted UUID-hashed journal from nas-journal.sh.', th: 'แชร์ SMB ในวง LAN รับไฟล์เข้ารหัส AES-256 และ Deletion Journal เข้ารหัส' },
    security: { en: 'Encrypted BEFORE leaving Mac mini; passphrase never touches NAS; auto-deletes snapshots at D+6 to honor PDPA 14-day deletion.', th: 'เข้ารหัสก่อนออกจาก Mac mini รหัสผ่านไม่ได้อยู่บน NAS และลบไฟล์เก่าวันที่ 6 ตาม PDPA' },
    resilience: { en: 'Every encrypted snapshot is test-mounted and verified with PRAGMA quick_check before upload.', th: 'ทดสอบเปิดอ่านและเช็ก PRAGMA quick_check ทุกไฟล์ก่อนส่งขึ้น NAS' },
    tags: ['AES-256 At Rest', 'Off-NAS Key', 'D+6 PDPA Prune'],
    filters: ['all', 'pdpa', 'keys'],
  },
  'net-thirdparty': {
    id: 'net-thirdparty',
    zone: { en: 'Zone A · External 3rd-Party APIs (Outbound HTTPS)', th: 'โซน A · บริการภายนอกที่เชื่อมต่อออกทาง HTTPS' },
    title: { en: 'Google · Apple · LINE · Support AI · GitHub · RU', th: 'Google · Apple · LINE · AI ซัพพอร์ต · GitHub · ม.รามฯ' },
    sub: { en: 'Outbound authenticated TLS 1.3 APIs only (transcription & quizzes stay 100% local!)', th: 'เชื่อมต่อออก HTTPS เฉพาะที่จำเป็น (ถอดเสียง สรุป และควิซรันในเครื่อง 100%!)' },
    role: {
      en: 'Mac mini and MacBook Pro call trusted external APIs strictly over HTTPS for login (Google/Apple), LINE replies, 24/7 support assistance, GitHub releases, and reading official public RU schedules — while heavy AI transcription, editorial review, and quiz writing stay 100% local on GPU Workstation and Qwen 4 35B.',
      th: 'เชื่อมต่อออกผ่าน HTTPS เฉพาะงานล็อกอิน (Google/Apple) ตอบ LINE ซัพพอร์ต GitHub และดึงตารางสาธารณะ ม.รามฯ ส่วนงาน AI หนักๆ อย่างถอดเสียง ตรวจสรุป และเขียนควิซรันในเครื่องเราเอง 100% ด้วย GPU Workstation และ Qwen 4 35B',
    },
    analogy: { en: 'Only calling verified phone numbers from an approved speed-dial list — while keeping our AI library completely in-house.', th: 'เหมือนโทรออกเฉพาะเบอร์ที่ผ่านการอนุมัติ ส่วนห้องสมุดและสมอง AI เก็บไว้ในบ้านทั้งหมด' },
    specs: { en: 'Google OAuth 2.0, Apple JWKS, LINE HMAC-SHA256, Cloudflare Email API, GitHub, read-only RU portals.', th: 'Google OAuth, Apple JWKS, LINE HMAC-SHA256, Cloudflare Email API, GitHub, เว็บสาธารณะ ม.รามฯ' },
    security: { en: 'Zero student study notes or lecture uploads are sent to third-party cloud LLM billing APIs.', th: 'ไม่มีโน้ตนักศึกษาหรือไฟล์บรรยายถูกส่งออกไปเสียค่า API คลาวด์ LLM ภายนอกเลย' },
    resilience: { en: 'Every external integration has graceful fallbacks so temporary vendor hiccups never crash core planning.', th: 'มีระบบรองรับหากบริการภายนอกขัดข้องชั่วคราว ไม่ทำให้หน้าหลักล่ม' },
    tags: ['Outbound TLS 1.3', 'Zero Cloud LLM Bill', 'Minimal Footprint'],
    filters: ['all', 'pdpa', 'keys', 'ai'],
  },
};

const SWIM_LANES = [
  { id: 'client', color: '#4f46e5', title: { en: '1. Client / End-User', th: '1. Client / ผู้ใช้งาน (นักศึกษา)' }, sub: { en: 'Web · iOS · Android · Push · .ics', th: 'Web · iOS · Android · Push · .ics' } },
  { id: 'line', color: '#16a34a', title: { en: '2. LINE OA Platform', th: '2. LINE OA (@termtrail)' }, sub: { en: 'Messaging API + HMAC Webhook', th: 'Messaging API + HMAC Webhook' } },
  { id: 'frontend', color: '#2563eb', title: { en: '3. Frontend (SPA / Wrapper)', th: '3. Frontend (React 19 / Capacitor 8)' }, sub: { en: 'React 19 · Capacitor 8 · Service Worker', th: 'React 19 · Capacitor 8 · Service Worker' } },
  { id: 'backend', color: '#0d9488', title: { en: '4. Backend & Persistence', th: '4. Backend & Database (Mac mini)' }, sub: { en: 'Cloudflare → Express → SQLite → NAS', th: 'Cloudflare → Express → SQLite → NAS' } },
  { id: 'support', color: '#ea580c', title: { en: '5. Support Sidecars (SSE)', th: '5. Support Sidecars (2-Lane SSE)' }, sub: { en: 'Front-Desk + Engineer + CI Deploy', th: 'Lane 1 Triage + Lane 2 Fix & Deploy' } },
  { id: 'transcribe', color: '#db2777', title: { en: '6. Transcription & Editorial', th: '6. Transcription & Editorial Workers' }, sub: { en: 'GPU Workstation GPUs + Local Qwen 4 35B', th: 'GPU Workstation GPU + Local Qwen 4 35B' } },
  { id: 'quiz', color: '#7c3aed', title: { en: '7. Quiz & Exam Workers', th: '7. Quiz & Exam Bank Workers' }, sub: { en: 'Local Qwen 4 35B + Blind QA + Dedup', th: 'Local Qwen 4 35B + Blind QA + Dedup' } },
];

const SWIM_SCENARIOS: Record<SwimScenarioId, { category: SwimCategory; label: Bi; summary: Bi; cols: number; steps: SwimStep[] }> = {
  student: {
    category: 'customer',
    label: { en: '1. Sign-In, Study & Exam Planning', th: '1. ล็อกอิน วางแผนเรียน และเช็กตารางสอบ' },
    summary: {
      en: 'Customer-facing flow: How a student logs in on Web, iOS, or Android, uses Study Plan, Lecture Summaries & Quizzes, and receives private Zero-Payload exam reminders.',
      th: 'เส้นทางฝั่งผู้ใช้งาน: ตั้งแต่นักศึกษาล็อกอินบนเว็บ/iOS/Android วางแผนเรียน อ่านสรุป ทำควิซ จนถึงรับแจ้งเตือนสอบแบบ Zero-Payload Push',
    },
    cols: 5,
    steps: [
      {
        id: 'st-1', lane: 'client', col: 1, stepNum: '01',
        title: { en: 'Opens Web, iOS, or Android App', th: 'เปิดแอปบน Web, iOS หรือ Android' },
        sub: { en: 'Taps Google or Sign in with Apple', th: 'กดล็อกอินด้วย Google หรือ Apple' },
        detail: { en: 'Student signs in via Google or Apple — zero passwords created on Termtrail. Capacitor 8 native apps share 100% of the web UI.', th: 'นักศึกษาล็อกอินผ่าน Google หรือ Apple โดยไม่ต้องตั้งรหัสผ่านใหม่บน Termtrail แอป iOS/Android ใช้โค้ดเดียวกับเว็บ 100%' },
        security: { en: 'All traffic enters via HTTPS TLS 1.3 + Cloudflare Edge WAF.', th: 'รับส่งผ่าน HTTPS TLS 1.3 และ Cloudflare Edge WAF' },
        specs: { en: 'Web SPA / Capacitor 8 iOS & Android · OAuth 2.0 / Apple Sign-In', th: 'Web SPA / Capacitor 8 · OAuth 2.0 / Apple Sign-In' },
        tags: ['3 Platforms', 'Zero Passwords'],
      },
      {
        id: 'st-2', lane: 'backend', col: 2, stepNum: '02',
        title: { en: 'Verifies Token & Issues Session', th: 'ตรวจโทเคน JWKS และออกเซสชัน' },
        sub: { en: 'Google/Apple verify → HttpOnly cookie', th: 'ยืนยันตัวตน → คุกกี้ HttpOnly' },
        detail: { en: 'Express verifies the cryptographic token directly with Google/Apple servers, creates a session in SQLite, and returns an HttpOnly Secure cookie.', th: 'Express ตรวจลายเซ็นโทเคนกับ Google/Apple แล้วออกคุกกี้เซสชันแบบ HttpOnly + Secure' },
        security: { en: 'Browser JS cannot read HttpOnly cookies (blocks XSS theft); zero profile photos stored.', th: 'สคริปต์หน้าเว็บอ่านคุกกี้ไม่ได้ และยึดหลัก Data Minimization ไม่เก็บรูปโปรไฟล์' },
        specs: { en: 'server/src/auth.ts · appleId.ts · sessionStore.ts', th: 'auth.ts · appleId.ts · sessionStore.ts' },
        tags: ['JWKS Verify', 'HttpOnly Cookie'],
      },
      {
        id: 'st-3', lane: 'frontend', col: 3, stepNum: '03',
        title: { en: 'Study Plan, Summaries & Quizzes', th: 'วางแผนเรียน อ่านสรุป และฝึกทำควิซ' },
        sub: { en: 'Degree Trail · Annotations · 349+ Quiz Banks', th: 'เส้นทางเรียน · โน้ตไฮไลต์ · ควิซ 349+ ชุด' },
        detail: { en: 'Frontend renders the student’s personal courses, GPA, retakes, and annotations alongside 869+ verified lecture summaries and 8,725+ quiz questions.', th: 'Frontend แสดงแผนเรียน เกรด และโน้ตส่วนตัวของนักศึกษา ผสานกับคลังสรุปกว่า 869 คาบและควิซกว่า 8,725 ข้อ' },
        security: { en: 'Every SQL query filters strictly by authenticated user_id (zero cross-user leakage).', th: 'ทุกคำสั่ง SQL กรองด้วย user_id ของผู้ล็อกอิน ป้องกันการเข้าถึงข้อมูลผู้อื่น (IDOR)' },
        specs: { en: 'React 19 screens · scoped REST APIs · cookie-free analytics', th: 'React 19 · REST API แยกตามสิทธิ์ผู้ใช้' },
        tags: ['Strict Isolation', 'Zero Ad Trackers'],
      },
      {
        id: 'st-4', lane: 'backend', col: 4, stepNum: '04',
        title: { en: 'Zero-Payload Push & .ics Feed', th: 'Zero-Payload Push & ปฏิทิน .ics' },
        sub: { en: 'Empty VAPID tap → Service Worker pulls', th: 'สะกิดด้วย VAPID เปล่า → SW ดึงเอง' },
        detail: { en: 'When a class or exam reminder is due, Production Mac mini sends an EMPTY VAPID-signed tap to Apple/Google Push. The student’s device wakes up and fetches the reminder directly from termtrail.com.', th: 'เมื่อถึงเวลาเตือน Mac mini ส่งสัญญาณ VAPID เปล่าไปสะกิดมือถือ แล้ว Service Worker ค่อยมาดึงข้อความเตือนจากเซิร์ฟเวอร์เอง' },
        security: { en: 'Zero reminder text ever passes through Apple, Google, or Mozilla push servers!', th: 'ไม่มีข้อความแจ้งเตือนหลุดผ่านเซิร์ฟเวอร์ Apple/Google เลย (Zero-Payload PDPA)' },
        specs: { en: 'server/src/push.ts (VAPID P-256) · push-sw.js · calendarFeed.ts', th: 'push.ts (VAPID P-256) · push-sw.js · calendarFeed.ts' },
        tags: ['Zero-Payload Push', '.ics Token'],
      },
      {
        id: 'st-5', lane: 'client', col: 5, stepNum: '05',
        title: { en: 'Receives Alert & Synced Calendar', th: 'รับแจ้งเตือนและซิงก์ปฏิทินบนมือถือ' },
        sub: { en: 'Exam alerts + Apple/Google Calendar sync', th: 'เตือนวันสอบ + ซิงก์ปฏิทินอัตโนมัติ' },
        detail: { en: 'Student sees their exact exam room/seat reminder on their lock screen and inside Apple/Google Calendar — and can revoke the .ics link anytime in Settings.', th: 'นักศึกษาเห็นแจ้งเตือนวัน-เวลาสอบบนจอมือถือและในปฏิทิน พร้อมปุ่มยกเลิกลิงก์ .ics ได้ทันทีในหน้าตั้งค่า' },
        security: { en: 'Revoked .ics tokens are SHA-256 hashed into the Deletion Journal immediately.', th: 'ลิงก์ปฏิทินที่ยกเลิกถูกเก็บแฮช SHA-256 ลง Deletion Journal ทันที' },
        specs: { en: 'Web Push Notification + Standard iCalendar (.ics) subscription', th: 'Web Push Notification + iCalendar (.ics)' },
        tags: ['Lock-Screen Alerts', 'Revocable Feed'],
      },
    ],
  },

  support: {
    category: 'customer',
    label: { en: '2. 24/7 LINE Support & 5-Min Live Fix', th: '2. ทัก LINE น้องเทอม → แก้บั๊กอัปเดตสดใน 5 นาที' },
    summary: {
      en: 'Customer-facing flow: How a student’s LINE screenshot turns into an instant Nong Term answer or a 2,201-test verified live fix across Web, iOS, and Android.',
      th: 'เส้นทางฝั่งผู้ใช้งาน: ตั้งแต่นักศึกษาทัก LINE ส่งภาพประกาศ → น้องเทอมตอบทันที หรือทีมวิศวกรอัตโนมัติแก้ รันเทสต์ 2,201 เคส และปล่อยขึ้นทั้ง 3 แพลตฟอร์ม',
    },
    cols: 6,
    steps: [
      {
        id: 'sp-1', lane: 'client', col: 1, stepNum: '01',
        title: { en: 'Student Sends Message / Screenshot', th: 'นักศึกษาทัก LINE หรือส่งภาพประกาศ' },
        sub: { en: 'e.g. "Room changed!" or UI question', th: 'เช่น แจ้งคณะเปลี่ยนห้องเรียน หรือถามวิธีใช้' },
        detail: { en: 'Student taps the LINE link inside Termtrail (or messages @termtrail directly) with a question, bug report, or screenshot of a university announcement.', th: 'นักศึกษากดปุ่ม LINE ในแอปหรือทัก @termtrail ส่งคำถามหรือแคปภาพประกาศของคณะมาให้' },
        security: { en: 'End-to-end HTTPS via LINE; students never share passwords.', th: 'รับส่งเข้ารหัสผ่าน LINE และไม่ต้องส่งรหัสผ่านใดๆ' },
        specs: { en: 'LINE app (iOS / Android / Desktop)', th: 'แอป LINE บนมือถือและคอม' },
        tags: ['Screenshot Support', 'Zero Friction'],
      },
      {
        id: 'sp-2', lane: 'line', col: 2, stepNum: '02',
        title: { en: 'Signed Webhook → Backend', th: 'LINE Webhook → ตรวจลายเซ็น HMAC' },
        sub: { en: 'Cloudflare → Express (HMAC-SHA256)', th: 'Cloudflare → Express (HMAC-SHA256)' },
        detail: { en: 'LINE sends the event to termtrail.com/api/line/webhook. Express verifies the HMAC-SHA256 signature, saves the message in SQLite, and broadcasts an SSE wake-up event locally.', th: 'LINE ยิง Webhook เข้ามา Express ตรวจลายเซ็น HMAC-SHA256 บันทึกลง SQLite และส่งสัญญาณ SSE ปลุกระบบซัพพอร์ตทันทีในเสี้ยววินาที' },
        security: { en: 'Invalid signatures rejected immediately (HTTP 401); zero polling.', th: 'ปฏิเสธคำขอปลอมทันที (HTTP 401) และใช้ SSE แบบไม่วนถาม (Zero Polling)' },
        specs: { en: 'server/src/lineSupport.ts · localhost SSE stream', th: 'lineSupport.ts · localhost SSE' },
        tags: ['HMAC-SHA256', 'Zero-Polling SSE'],
      },
      {
        id: 'sp-3', lane: 'support', col: 3, stepNum: '03',
        title: { en: 'Lane 1: Instant Front-Desk Triage', th: 'Lane 1: น้องเทอมคัดกรองและตอบทันที' },
        sub: { en: 'Checks KB & official RU calendar (<1 min)', th: 'เช็ก KB และปฏิทินทางการ (<1 นาที)' },
        detail: { en: 'Lane 1 reads the screenshot/message, cross-checks official RU calendars & KB, replies warmly in Nong Term’s voice if it’s a how-to/date check, or files a structured ticket to Lane 2.', th: 'Lane 1 อ่านภาพ/ข้อความ เช็กปฏิทินทางการ ม.รามฯ และ KB ตอบคำถามทั่วไปทันที หรือเปิด Ticket ส่งต่อให้ Lane 2 (และส่งต่อผู้ก่อตั้งถ้าเป็นเรื่องนโยบาย)' },
        security: { en: 'Strict escalation rules: pricing, partnerships, or sensitive issues always pause for the co-founders.', th: 'เรื่องนโยบาย พาร์ตเนอร์ หรือเคสละเอียดอ่อนส่งต่อผู้ก่อตั้งเสมอ' },
        specs: { en: 'line_watcher.py Lane 1 · prompt.txt + kb/playbook.md', th: 'line_watcher.py Lane 1 · prompt.txt + playbook.md' },
        tags: ['<1 Min SLA', 'Human Escalation'],
      },
      {
        id: 'sp-4', lane: 'support', col: 4, stepNum: '04',
        title: { en: 'Lane 2: Fix + 2,201 Regression Tests', th: 'Lane 2: แก้โค้ด + รันเทสต์ 2,201 เคส' },
        sub: { en: 'Isolated worktree → build → Vitest → Git', th: 'Worktree แยก → Build → Vitest → Git' },
        detail: { en: 'For verified data or UI bugs, Lane 2 edits the exact file in an isolated worktree, adds a new regression test, runs `npm run build` and all 2,201 Vitest tests, and pushes to Git.', th: 'สำหรับบั๊กหรือข้อมูลที่ต้องแก้ Lane 2 แก้โค้ด เพิ่มเทสต์ป้องกันบั๊กซ้ำ รันบิลด์และเทสต์ครบ 2,201 เคส แล้ว Push ขึ้น Git' },
        security: { en: 'Zero untested hotfixes: deployment is blocked automatically if even 1 of 2,201 tests fails.', th: 'ห้ามปล่อยโค้ดเด็ดขาดหากมีเทสต์ไม่ผ่านแม้แต่ 1 จาก 2,201 เคส' },
        specs: { en: 'builder_prompt.txt · 200 test files / 2,201 Vitest tests · private Git', th: '200 ไฟล์เทสต์ / 2,201 เคส · GitHub' },
        tags: ['2,201 Tests', 'Regression Proof'],
      },
      {
        id: 'sp-5', lane: 'backend', col: 5, stepNum: '05',
        title: { en: 'Single Deploy → All 3 Platforms', th: 'Deploy ครั้งเดียวอัปเดตทั้ง 3 แพลตฟอร์ม' },
        sub: { en: 'deploy/update.sh → /api/health green', th: 'deploy/update.sh → /api/health ผ่าน' },
        detail: { en: 'deploy/update.sh pulls the verified commit on Mac mini, builds, reloads Express, and checks /api/health. Because iOS & Android wrap the web app via Capacitor 8, all 3 platforms update simultaneously!', th: 'deploy/update.sh ดึงโค้ด บิลด์ รีโหลด Express และเช็ก /api/health — ทั้ง Web, iOS และ Android อัปเดตพร้อมกันทันที!' },
        security: { en: 'Zero-downtime health verification + instant git revert if anything looks abnormal.', th: 'เช็ก /api/health หลังรีโหลดทุกครั้งและย้อนกลับได้ทันที' },
        specs: { en: 'deploy/update.sh · launchd reload · Web + iOS + Android unified', th: 'deploy/update.sh · อัปเดตพร้อมกัน 3 แพลตฟอร์ม' },
        tags: ['5-Min Turnaround', 'Web+iOS+Android'],
      },
      {
        id: 'sp-6', lane: 'line', col: 6, stepNum: '06',
        title: { en: 'Nong Term Confirms Fix with Student', th: 'น้องเทอมทักแจ้งผลกลับนักศึกษา' },
        sub: { en: 'Loops back to confirm satisfaction', th: 'ปิดเคสและบันทึก SLA ลง /stats' },
        detail: { en: 'Once live, Nong Term follows up on LINE inviting the student to refresh and check the fix, logging resolution time straight to /stats.', th: 'เมื่อระบบอัปเดตเสร็จ น้องเทอมแจ้งนักศึกษาให้รีเฟรชตรวจสอบผล พร้อมบันทึกเวลาปิดเคสลง /stats' },
        security: { en: 'Full SLA audit trail on /stats Support tab (zero public student PII).', th: 'บันทึกสถิติ SLA บน /stats โดยไม่เปิดเผยข้อมูลส่วนตัวนักศึกษา' },
        specs: { en: 'api.line.me reply/push · /stats Support SLA tracker', th: 'api.line.me · ตัววัด SLA บน /stats' },
        tags: ['Closed Loop', '140/140 Resolved'],
      },
    ],
  },

  pdpa: {
    category: 'customer',
    label: { en: '3. PDPA Consent, Export & Deletion', th: '3. สิทธิ์ PDPA: ยินยอม AI, ส่งออก และลบบัญชี' },
    summary: {
      en: 'Customer-facing PDPA flow: How students control AI opt-in (local Qwen 4 35B only), download all personal data in 1 click, or permanently erase their account with Zero-Resurrection NAS protection.',
      th: 'เส้นทางสิทธิ์ PDPA ของนักศึกษา: การกดยินยอมใช้ AI (รัน Qwen 4 35B ในเครื่องเท่านั้น), ส่งออกข้อมูลทั้งหมดใน 1 คลิก และการลบบัญชีถาวรที่ไม่ฟื้นคืนชีพแม้ตอนกู้ Backup',
    },
    cols: 5,
    steps: [
      {
        id: 'pd-1', lane: 'client', col: 1, stepNum: '01',
        title: { en: 'Opens Privacy & Account Settings', th: 'เปิดหน้าความเป็นส่วนตัวและบัญชี' },
        sub: { en: 'AI Consent toggle · Export · Delete', th: 'เปิด-ปิด AI · ส่งออกข้อมูล · ลบบัญชี' },
        detail: { en: 'Every student has self-service PDPA controls inside Settings: review Privacy Notice version, toggle AI Consent On/Off, download full JSON data export, or permanently delete their account.', th: 'นักศึกษาทุกคนมีปุ่มจัดการสิทธิ์ PDPA ด้วยตนเองในหน้าตั้งค่า: ดูนโยบาย, เปิด/ปิด AI, ดาวน์โหลดข้อมูลทั้งหมด หรือกดลบบัญชีถาวร' },
        security: { en: 'Works immediately — even before accepting a new Privacy Notice, students can still export or delete.', th: 'ใช้งานได้ทันที แม้ยังไม่กดยอมรับประกาศใหม่ก็ยังกดส่งออกหรือลบบัญชีได้ตามกฎหมาย PDPA' },
        specs: { en: 'Settings UI · privacyNotice.ts · aiConsent.ts', th: 'หน้า Settings · privacyNotice.ts · aiConsent.ts' },
        tags: ['Self-Service PDPA', 'Zero Friction'],
      },
      {
        id: 'pd-2', lane: 'frontend', col: 2, stepNum: '02',
        title: { en: 'Explicit AI Opt-In Gate', th: 'ด่านขอความยินยอม AI แยกชัด' },
        sub: { en: 'Opt-in required before local Qwen 4 35B', th: 'ต้องกดยินยอมก่อนส่งเข้า Qwen 4 35B' },
        detail: { en: 'If a student declines AI consent, personal notes and sketches are NEVER sent to any AI model. If they opt in, processing runs on our private local Qwen 4 35B over Tailscale — never third-party cloud LLMs.', th: 'หากนักศึกษาไม่ยินยอม โน้ตส่วนตัวจะไม่ถูกส่งเข้า AI เลย และแม้กดยินยอมก็ประมวลผลบน Qwen 4 35B ส่วนตัวใน Tailscale ไม่ส่งออกคลาวด์ LLM ภายนอก' },
        security: { en: 'Double-checked on both Frontend UI and Backend aiConsent.ts middleware.', th: 'ตรวจซ้ำทั้งฝั่ง Frontend และ Backend Middleware (aiConsent.ts)' },
        specs: { en: 'aiConsent.ts · Local Qwen 4 35B (:9095 over Tailscale)', th: 'aiConsent.ts · Local Qwen 4 35B' },
        tags: ['Opt-In Only', 'Data Sovereignty'],
      },
      {
        id: 'pd-3', lane: 'backend', col: 3, stepNum: '03',
        title: { en: '1-Click Full Data Export or Purge', th: 'ส่งออกข้อมูลครบชุด หรือลบถาวร' },
        sub: { en: 'ON DELETE CASCADE across all tables', th: 'ON DELETE CASCADE ล้างครบทุกตาราง' },
        detail: { en: 'Export bundles every record belonging to that student into a clean download. Deletion runs ON DELETE CASCADE in SQLite, revoking all sessions, push subscriptions, and .ics links immediately.', th: 'การส่งออกจะรวมข้อมูลทุกตารางของบัญชีนั้นให้ดาวน์โหลด ส่วนการลบบัญชีจะล้างข้อมูลทุกตารางพร้อมเพิกถอนเซสชัน Push และลิงก์ปฏิทินทันที' },
        security: { en: 'Verified by automated PDPA unit tests (accountExport.test.ts & accountDelete.test.ts).', th: 'ผ่านชุดทดสอบอัตโนมัติตรวจการลบครบทุกตาราง (ON DELETE CASCADE)' },
        specs: { en: 'accountExport.ts · accountDelete.ts · SQLite foreign keys', th: 'accountExport.ts · accountDelete.ts' },
        tags: ['Cascade Erase', 'Instant Revoke'],
      },
      {
        id: 'pd-4', lane: 'backend', col: 4, stepNum: '04',
        title: { en: 'Writes UUID Hash to Deletion Journal', th: 'บันทึกแฮช UUID ลง Deletion Journal' },
        sub: { en: 'Zero PII (opaque UUID/token hashes only)', th: 'ไม่มีชื่อ/อีเมล (เก็บเฉพาะแฮช UUID)' },
        detail: { en: 'Mac mini appends ONLY an opaque UUID hash (zero email or name) to deletions.journal and syncs an AES-256 encrypted copy to Backup NAS within minutes.', th: 'Mac mini บันทึกเฉพาะแฮช UUID (ไม่มีชื่อหรืออีเมล) ลง deletions.journal แล้วซิงก์ไฟล์เข้ารหัส AES-256 ไปยัง Backup NAS ภายในไม่กี่นาที' },
        security: { en: 'Journal file contains zero PII — meaningless without the database.', th: 'ไฟล์ Journal ไม่มีข้อมูลส่วนบุคคลเลย ปลอดภัยแม้เปิดอ่านแยก' },
        specs: { en: 'deletionJournal.ts · deploy/nas-journal.sh', th: 'deletionJournal.ts · nas-journal.sh' },
        tags: ['Zero PII Log', 'Minutes-Fast Sync'],
      },
      {
        id: 'pd-5', lane: 'backend', col: 5, stepNum: '05',
        title: { en: 'D+6 Backup Prune & Restore Replay', th: 'ลบ Backup วันที่ 6 & เล่นลบซ้ำตอนกู้' },
        sub: { en: 'Deleted accounts NEVER resurrect', th: 'ข้อมูลที่ลบแล้วไม่มีวันฟื้นคืนชีพ' },
        detail: { en: 'Backup NAS automatically deletes snapshots at Day 6 (8 days ahead of our 14-day PDPA policy), and any disaster restore replays the Deletion Journal automatically before serving traffic.', th: 'Backup NAS ลบสำเนาเก่าอัตโนมัติในวันที่ 6 และหากมีการกู้ระบบ เซิร์ฟเวอร์จะเล่นคำสั่งลบจาก Deletion Journal ซ้ำอัตโนมัติก่อนเปิดเว็บ' },
        security: { en: 'Meets Thailand PDPA erasure SLA even after worst-case hardware loss.', th: 'รับประกันความถูกต้องตาม พ.ร.บ. PDPA แม้ในกรณีเครื่องหลักพังทั้งเครื่อง' },
        specs: { en: 'nas-backup.sh (D+6) · nas-restore-journal.sh · RESTORE_HOLD guard', th: 'nas-backup.sh (D+6) · nas-restore-journal.sh' },
        tags: ['PDPA Gold Standard', 'Zero Resurrection'],
      },
    ],
  },

  content: {
    category: 'nonfunctional',
    label: { en: '4. Lecture → Summary → Quiz Factory ($0 AI)', th: '4. โรงงานผลิตสรุปและควิซ (Local AI $0)' },
    summary: {
      en: 'Non-functional / background pipeline: How GPU Workstation + MacBook Pro (Local Qwen 4 35B) produce 869+ hallucination-checked summaries and 8,725+ verified quiz questions at $0 cloud LLM cost.',
      th: 'ระบบเบื้องหลัง (Non-Functional): GPU Workstation และ MacBook Pro (Qwen 4 35B ในเครื่อง) ผลิตสรุปกว่า 869 คาบและควิซกว่า 8,725 ข้อแบบตรวจสอบทุกขั้นด้วยต้นทุน API 0 บาท',
    },
    cols: 6,
    steps: [
      {
        id: 'ct-1', lane: 'transcribe', col: 1, stepNum: '01',
        title: { en: 'Claim Public RU Lecture', th: 'จองคิวคลิปบรรยายสาธารณะ ม.รามฯ' },
        sub: { en: 'ondemand.ru.ac.th · .worker-claim', th: 'คิวตามความต้องการ · .worker-claim' },
        detail: { en: 'A GPU Workstation worker atomically claims the next highest-demand course session (student enrollment demand order, POL first) so 3 GPU workers never collide.', th: 'Worker บน GPU Workstation จองคิววิชายอดนิยมด้วยไฟล์ล็อก .worker-claim เพื่อไม่ให้การ์ดจอ 3 ตัวทำคาบซ้ำกัน' },
        security: { en: 'Read-only public university lectures; zero student credentials or PII.', th: 'อ่านคลิปสาธารณะอย่างเดียว ไม่มีข้อมูลส่วนตัวนักศึกษา' },
        specs: { en: 'demand-ranked queue · atomic .worker-claim on /lectures (Private SMB Share)', th: 'จัดคิวตามความต้องการนักศึกษา · .worker-claim' },
        tags: ['Demand-Ranked', 'Atomic Lock'],
      },
      {
        id: 'ct-2', lane: 'transcribe', col: 2, stepNum: '02',
        title: { en: 'Dual-Pass GPU Whisper', th: 'ถอดเสียง 2 โมเดลบน GPU' },
        sub: { en: 'Typhoon-Whisper + Large-v3 (5090/4090)', th: 'Typhoon-Whisper + Large-v3' },
        detail: { en: 'Splits the lecture into 20-second chunks and runs both Thai Typhoon-Whisper and multilingual Whisper-Large-v3, flagging every chunk where the two models disagree.', th: 'แบ่งเสียงทีละ 20 วินาที ถอดเสียงด้วยโมเดลไทยและอังกฤษคู่กัน แล้วทำเครื่องหมายจุดที่สองโมเดลฟังไม่ตรงกัน' },
        security: { en: 'Runs 100% locally on dedicated RTX 5090 & 4090 — zero cloud transcription bill.', th: 'ประมวลผลในบ้าน 100% บน RTX 5090 และ 4090' },
        specs: { en: 'pc-5090 (RTX 5090 32GB), pc-4090 & pc-4090-2 (RTX 4090 24GB)', th: 'pc-5090 + pc-4090 + pc-4090-2' },
        tags: ['RTX 5090 + 4090', '20s Chunks'],
      },
      {
        id: 'ct-3', lane: 'transcribe', col: 3, stepNum: '03',
        title: { en: 'MLX 3rd-Pass + Qwen 4 35B Draft', th: 'ฟังซ้ำ MLX + Qwen 4 35B สรุป' },
        sub: { en: 'MacBook Pro M5 Max · No-Guessing', th: 'MacBook Pro · กฎห้ามเดา' },
        detail: { en: 'MacBook Pro pulls flagged chunks over Tailscale SMB, re-transcribes them locally with MLX Whisper, checks VAD speech evidence, and reconciles/drafts with locally hosted Qwen 4 35B-A3B.', th: 'MacBook Pro ดึงท่อนที่สงสัยมาฟังซ้ำด้วย MLX เช็ก VAD แล้วให้ Qwen 4 35B ในเครื่องตรวจบทบรรยายและเขียนสรุป' },
        security: { en: 'Strict no-guessing rule + 100% local execution; ground_audit.py checks every chunk.', th: 'กฎเหล็กห้ามเดา + รันในเครื่อง 100% + ตรวจด้วย ground_audit.py' },
        specs: { en: 'qwen4_editorial.py · Qwen4-35B-A3B (:9095, ~95 tok/s)', th: 'qwen4_editorial.py · Qwen4-35B-A3B (:9095)' },
        tags: ['MLX 3rd-Pass', 'Qwen 4 35B Local'],
      },
      {
        id: 'ct-4', lane: 'transcribe', col: 4, stepNum: '04',
        title: { en: 'Independent Skeptic QA Gate', th: 'ด่านจับผิดอิสระ (Skeptic QA)' },
        sub: { en: '2nd Qwen4 pass + stray-word/ts gates', th: 'ตรวจซ้ำ + กันคำหลุด + เช็ก Timestamp' },
        detail: { en: 'An independent Qwen 4 35B Skeptic pass + regex guardrails strip stray English leaks, verify every [mm:ss] timestamp verbatim against the transcript, and block ungrounded claims.', th: 'รอบตรวจอิสระ Skeptic + Regex Gate ตรวจจับคำอังกฤษหลุด เช็ก Timestamp ตรงทุกตัวอักษร และคัดกรองข้อเท็จจริงก่อนผ่านเกต' },
        security: { en: 'Programmatic SHA-256 hash gates block unapproved files from reaching production.', th: 'เกตตรวจ SHA-256 ห้ามไฟล์ที่ยังไม่ผ่านเกณฑ์เข้าโปรดักชัน' },
        specs: { en: 'approval.json + summary-review.json (ready: true) · 100% pass rate', th: 'approval.json + summary-review.json' },
        tags: ['Skeptic QA', 'Zero Hallucination'],
      },
      {
        id: 'ct-5', lane: 'backend', col: 5, stepNum: '05',
        title: { en: 'Backup DB → Atomic Wave Publish', th: 'สำรอง DB → อัปโหลดขึ้นเว็บจริง' },
        sub: { en: 'wave.sh → Mac mini SQLite + KB sync', th: 'wave.sh → SQLite + อัปเดต KB น้องเทอม' },
        detail: { en: 'wave.sh SSHs over Tailscale to Mac mini, creates a timestamped pre-publish SQLite backup, imports the wave atomically, and updates Nong Term’s support KB coverage count automatically.', th: 'wave.sh สำรอง SQLite บน Mac mini ก่อน แล้วนำเข้าสรุปทั้ง Wave พร้อมอัปเดตฐานความรู้ให้น้องเทอมทันที' },
        security: { en: 'Encrypted Tailscale SSH only; instant 60-second rollback via pre-publish backup.', th: 'ส่งผ่าน Tailscale SSH เข้ารหัสเท่านั้น และย้อนกลับได้ใน 60 วิ' },
        specs: { en: 'before-ondemand-wave*.db · onDemandImportCli.ts · kb/features.md sync', th: 'before-ondemand-wave*.db · onDemandImportCli.ts' },
        tags: ['Pre-Publish Backup', 'KB Auto-Sync'],
      },
      {
        id: 'ct-6', lane: 'quiz', col: 6, stepNum: '06',
        title: { en: 'Generate, Blind-QA & Import Quiz', th: 'สร้างควิซ ตรวจปิดเฉลย และนำเข้า' },
        sub: { en: 'Local Qwen 4 35B → 25 Qs → Live App', th: 'Qwen 4 35B ในเครื่อง → 25 ข้อ → ขึ้นแอป' },
        detail: { en: 'Quiz worker reads the published transcript, generates 25 cited questions via local Qwen 4 35B-A3B ($0 API cost!), runs key-blind review + cross-course dedup, dry-runs import, backs up SQLite, and publishes live.', th: 'ทีมควิซใช้ Qwen 4 35B ในเครื่องออกข้อสอบ 25 ข้อ (ค่า API 0 บาท) ตรวจแบบไม่ดูเฉลย กันข้อซ้ำ รัน dry-run สำรอง DB แล้วเปิดให้นักศึกษาฝึกทำ' },
        security: { en: 'SQLite authorizer blocks private student transcripts; dry-run + pre-import backup required.', th: 'SQLite Authorizer บล็อกบทบรรยายส่วนตัวนักศึกษา 100% + รัน dry-run ก่อนนำเข้า' },
        specs: { en: 'lecture-quiz-bank.py --local-qwen · lecture-quiz-review.mjs --local-qwen', th: 'lecture-quiz-bank.py & review.mjs (--local-qwen)' },
        tags: ['Qwen 4 35B Local', '$0 API Cost'],
      },
    ],
  },

  security: {
    category: 'nonfunctional',
    label: { en: '5. Security, Encrypted Backups & Health Watchdog', th: '5. ความปลอดภัย สำรองเข้ารหัส และระบบเฝ้าระวัง 24 ชม.' },
    summary: {
      en: 'Non-functional / reliability flow: How Cloudflare zero-port ingress, loopback Express enforcement, nightly AES-256 NAS backups, and automated watchdog alerts keep Termtrail safe 24/7.',
      th: 'ระบบเบื้องหลังด้านความปลอดภัยและความเสถียร: Cloudflare Tunnel ปิดพอร์ต 100%, Express Loopback, สำรองข้อมูลเข้ารหัส AES-256 ทุกคืน และ Watchdog เฝ้าระวังตลอด 24 ชม.',
    },
    cols: 5,
    steps: [
      {
        id: 'sc-1', lane: 'frontend', col: 1, stepNum: '01',
        title: { en: 'Cloudflare WAF & TLS 1.3 Shield', th: 'Cloudflare WAF & ใบรับรอง TLS 1.3' },
        sub: { en: 'Masks home IP · stops DDoS & bots', th: 'ซ่อน IP จริง · กรอง DDoS และบอต' },
        detail: { en: 'All public requests hit Cloudflare’s Anycast edge first, terminating TLS 1.3 with auto-renewing SSL certs and blocking DDoS/bots before traffic ever reaches our tunnel.', th: 'ทราฟฟิกทั้งหมดผ่านด่านหน้า Cloudflare ก่อน ตรวจใบรับรอง TLS 1.3 และกรองบอต/DDoS โดยไม่เปิดเผย IP บ้าน' },
        security: { en: 'Zero inbound router ports open (no 80, 443, 22); HSTS max-age=31536000 enforced.', th: 'ปิดพอร์ตขาเข้าเราเตอร์ 100% และบังคับ HSTS 1 ปี' },
        specs: { en: 'Cloudflare DNS + Universal SSL/TLS + Edge WAF + cloudflared QUIC/TLS', th: 'Cloudflare Edge + cloudflared Tunnel' },
        tags: ['0 Open Ports', 'Edge WAF'],
      },
      {
        id: 'sc-2', lane: 'backend', col: 2, stepNum: '02',
        title: { en: 'Loopback Origin & Secret Isolation', th: 'Loopback Origin & ตู้เซฟคีย์ chmod 600' },
        sub: { en: '127.0.0.1:3300 enforced in transport.ts', th: 'บังคับ 127.0.0.1:3300 ในโค้ด transport.ts' },
        detail: { en: 'In production, Express refuses to boot on any interface except 127.0.0.1. All API keys, OAuth secrets, VAPID private key, and NAS passphrase sit in chmod 600 files — never in Git.', th: 'ในโปรดักชัน Express ปฏิเสธการเปิดรับจากภายนอก (รับเฉพาะ 127.0.0.1) และเก็บคีย์ลับทั้งหมดในไฟล์สิทธิ์ 600 ไม่เคยขึ้น Git' },
        security: { en: 'Defense in depth: even a misconfigured router cannot expose Express.', th: 'ป้องกัน 2 ชั้น แม้เราเตอร์ตั้งค่าพลาดก็ยังเข้าถึงเซิร์ฟเวอร์ตรงๆ ไม่ได้' },
        specs: { en: 'server/src/transport.ts · ~/termtrail/secrets (chmod 600)', th: 'transport.ts · chmod 600 local vault' },
        tags: ['Loopback Guard', 'Secrets Vault'],
      },
      {
        id: 'sc-3', lane: 'backend', col: 3, stepNum: '03',
        title: { en: 'Nightly AES-256 Encrypted NAS Backup', th: 'สำรอง DB เข้ารหัส AES-256 ลง NAS ทุกคืน' },
        sub: { en: 'PRAGMA quick_check → AES-256 DMG → D+6 prune', th: 'ตรวจ DB → เข้ารหัส AES-256 → ลบวันที่ 6' },
        detail: { en: 'Every night, launchd runs PRAGMA quick_check, builds an AES-256 encrypted compressed disk image, test-opens it to verify readability, uploads to Backup NAS, and deletes copies ≥ 6 days old.', th: 'ทุกคืนระบบตรวจสุขภาพ DB ด้วย PRAGMA quick_check เข้ารหัสเป็นภาพดิสก์ AES-256 ทดสอบเปิดอ่านซ้ำ ส่งขึ้น Backup NAS และลบสำเนาเก่าวันที่ 6' },
        security: { en: 'Passphrase lives ONLY on Mac mini — stolen NAS drives yield unreadable ciphertext.', th: 'รหัสผ่านเก็บเฉพาะบน Mac mini ไม่ได้อยู่บน NAS ขโมยฮาร์ดดิสก์ไปก็อ่านไม่ได้' },
        specs: { en: 'deploy/nas-backup.sh · com.termtrail.nas-backup launchd', th: 'nas-backup.sh · AES-256 DMG' },
        tags: ['AES-256 At Rest', 'Verified Restore'],
      },
      {
        id: 'sc-4', lane: 'backend', col: 4, stepNum: '04',
        title: { en: '24/7 Watchdog & Health Monitoring', th: 'Watchdog & ระบบเฝ้าระวังสุขภาพ 24 ชม.' },
        sub: { en: 'Auto-restart + CPU/RAM/EventLoop telemetry', th: 'รีสตาร์ทอัตโนมัติ + เก็บกราฟสุขภาพระบบ' },
        detail: { en: 'watchdog.sh + systemHealth.ts continuously monitor /api/health, event-loop p95 latency, CPU, RAM, disk, and 5xx errors — displaying live metrics in /stats Performance.', th: 'watchdog.sh และ systemHealth.ts ตรวจ /api/health, ความหน่วง, CPU, RAM และ Error 5xx ตลอดเวลา แสดงสดในแท็บ Performance' },
        security: { en: 'launchd immediately restarts any crashed process within seconds.', th: 'launchd รีสตาร์ทโปรเซสให้อัตโนมัติทันทีภายในไม่กี่วินาทีหากขัดข้อง' },
        specs: { en: 'deploy/watchdog.sh · server/src/systemHealth.ts · /api/health', th: 'watchdog.sh · systemHealth.ts' },
        tags: ['Auto-Heal', 'Live Telemetry'],
      },
      {
        id: 'sc-5', lane: 'support', col: 5, stepNum: '05',
        title: { en: 'Automated Owner Alert Emails', th: 'อีเมลแจ้งเตือนผู้ดูแลระบบอัตโนมัติ' },
        sub: { en: 'Cloudflare Email API → Co-Founders', th: 'Cloudflare Email API → แจ้งเตือนทันที' },
        detail: { en: 'If server health degrades, disk runs low, or a LINE Support sidecar ever errors out, automated alert emails fire immediately via Cloudflare Email Sending API.', th: 'หากเซิร์ฟเวอร์ช้า พื้นที่ใกล้เต็ม หรือระบบซัพพอร์ต LINE เกิดข้อผิดพลาด ระบบจะส่งอีเมลเตือนผู้ดูแลทันทีผ่าน Cloudflare Email API' },
        security: { en: 'SPF/DKIM/DMARC signed operational alerts; zero student PII inside alert emails.', th: 'ลงนาม SPF/DKIM/DMARC ครบถ้วน และไม่ใส่ข้อมูลส่วนตัวนักศึกษาในอีเมลเตือน' },
        specs: { en: 'owner_alert_email.py · server/src/mail.ts (Cloudflare Email API)', th: 'owner_alert_email.py · mail.ts' },
        tags: ['Instant Alerts', 'Zero Blind Spots'],
      },
    ],
  },
};

const KEY_MATRIX: Array<{
  item: Bi;
  purpose: Bi;
  stored: Bi;
  guard: Bi;
}> = [
  {
    item: { en: 'SSL/TLS Certificate (termtrail.com)', th: 'ใบรับรอง SSL/TLS (termtrail.com)' },
    purpose: { en: 'Encrypts all browser & mobile app traffic (HTTPS) + enforces 1-year HSTS', th: 'เข้ารหัสทราฟฟิกเว็บและแอปมือถือทั้งหมด + บังคับ HSTS 1 ปี' },
    stored: { en: 'Cloudflare Global Edge (auto-renewed)', th: 'Cloudflare Edge (ต่ออายุอัตโนมัติ)' },
    guard: { en: 'Private cert keys never leave Cloudflare HSMs; HTTP auto-redirects to HTTPS', th: 'คีย์ส่วนตัวไม่เคยออกจาก HSM ของ Cloudflare และบังคับ HTTPS' },
  },
  {
    item: { en: 'Cloudflare Tunnel & API Tokens', th: 'โทเคน Cloudflare Tunnel & API' },
    purpose: { en: 'Authenticates Mac mini’s outbound tunnel, Email Sending API, and Traffic Stats', th: 'ยืนยันอุโมงค์ขาออกของ Mac mini, API ส่งอีเมล และดึงสถิติทราฟฟิก' },
    stored: { en: 'Mac mini local env (chmod 600)', th: 'ไฟล์ env สิทธิ์ 600 บน Mac mini' },
    guard: { en: 'Scoped least-privilege tokens; revocable in 1 click on Cloudflare dashboard', th: 'จำกัดสิทธิ์เฉพาะงาน ยกเลิกได้ใน 1 คลิกที่ Cloudflare' },
  },
  {
    item: { en: 'Google OAuth Secret & Apple P8 Key', th: 'คีย์ลับ Google OAuth และ Apple P8' },
    purpose: { en: 'Verifies student logins cleanly without storing any passwords on Termtrail', th: 'ยืนยันตัวตนตอนล็อกอินโดยไม่เก็บรหัสผ่านไว้ในระบบเลย' },
    stored: { en: 'Mac mini local env / key file (chmod 600)', th: 'ไฟล์สิทธิ์ 600 บน Mac mini' },
    guard: { en: 'Never committed to Git; never exposed to client JS bundles', th: 'ไม่เคยขึ้น Git และไม่มีในโค้ดฝั่งเบราว์เซอร์' },
  },
  {
    item: { en: 'LINE Channel Secret & Access Token', th: 'LINE Channel Secret และ Access Token' },
    purpose: { en: 'Verifies HMAC-SHA256 webhook signatures & sends Nong Term replies', th: 'ตรวจลายเซ็น HMAC-SHA256 ของ Webhook และส่งคำตอบน้องเทอม' },
    stored: { en: 'Mac mini local env (chmod 600)', th: 'ไฟล์ env สิทธิ์ 600 บน Mac mini' },
    guard: { en: 'Forged webhook posts fail HMAC check (HTTP 401) immediately', th: 'คำขอปลอมถูกปฏิเสธด้วย 401 ทันที' },
  },
  {
    item: { en: 'VAPID P-256 Push Keypair', th: 'คู่กุญแจ VAPID P-256 (Web Push)' },
    purpose: { en: 'Signs empty wakeup pings sent to Apple/Google/Mozilla push relays', th: 'เซ็นสัญญาณปลุกเปล่าส่งไปที่ระบบ Push ของ Apple/Google/Mozilla' },
    stored: { en: 'Public key in browser; Private key only on Mac mini', th: 'Public Key ในเว็บ; Private Key เฉพาะบน Mac mini' },
    guard: { en: 'Zero student text ever enters push payload (PDPA zero-payload architecture)', th: 'ไม่ส่งข้อความส่วนตัวนักศึกษาไปกับ Push เลย (Zero-Payload)' },
  },
  {
    item: { en: 'Local Qwen 4 35B API Key (:9095)', th: 'คีย์ภายใน Qwen 4 35B (:9095)' },
    purpose: { en: 'Authenticates editorial review, quiz writer & opt-in study helper against local llama-server', th: 'ยืนยันสิทธิ์การเรียกใช้ Qwen 4 35B ในเครื่องสำหรับตรวจสรุป เขียนควิซ และช่วยเรียน' },
    stored: { en: 'MacBook Pro (~/.weights api-key) & Mac mini env (chmod 600)', th: 'ไฟล์สิทธิ์ 600 บน MacBook Pro และ Mac mini' },
    guard: { en: 'Tailscale-only local server (127.0.0.1/VPN) — zero third-party cloud LLM cost or data leakage', th: 'รับเฉพาะภายในเครื่อง/Tailscale ไม่เสียค่าคลาวด์และข้อมูลไม่รั่วออกภายนอก' },
  },
  {
    item: { en: 'NAS AES-256 Backup Passphrase', th: 'รหัสผ่านเข้ารหัส AES-256 สำหรับ NAS' },
    purpose: { en: 'Encrypts nightly SQLite backups & Deletion Journals before copying to Backup NAS', th: 'เข้ารหัสไฟล์สำรองฐานข้อมูลและ Deletion Journal ก่อนส่งไป Backup NAS' },
    stored: { en: 'ONLY on Mac mini (~/termtrail/nas-backup/passphrase) — NEVER on Backup NAS', th: 'เก็บเฉพาะบน Mac mini — ไม่เคยเก็บไว้บน Backup NAS' },
    guard: { en: 'Stolen NAS drives contain only unreadable AES-256 ciphertext; auto-pruned at D+6', th: 'ต่อให้ขโมยฮาร์ดดิสก์ NAS ไปก็เปิดอ่านไม่ได้ และลบอัตโนมัติวันที่ 6' },
  },
  {
    item: { en: 'Tailscale WireGuard Keys', th: 'กุญแจ Tailscale WireGuard' },
    purpose: { en: 'End-to-end encrypted private mesh linking Mac mini ↔ MacBook Pro ↔ GPU Workstation', th: 'เชื่อมเครือข่ายส่วนตัวเข้ารหัสระหว่าง Mac mini ↔ MacBook Pro ↔ GPU Workstation' },
    stored: { en: 'Hardware-bound node keys per machine', th: 'กุญแจผูกเฉพาะแต่ละเครื่อง' },
    guard: { en: 'All admin SSH & SMB shares are invisible to the public internet', th: 'SSH และ SMB ทั้งหมดถูกซ่อนจากอินเทอร์เน็ตสาธารณะ 100%' },
  },
];

const DIRECTOR_QA: Array<{ q: Bi; a: Bi }> = [
  {
    q: { en: '1. Isn’t hosting on a Mac mini risky? What if someone scans or DDoS-attacks your home IP?', th: '1. โฮสต์บน Mac mini เสี่ยงไหม? ถ้ามีคนสแกนหรือยิง DDoS ใส่ IP บ้านจะทำยังไง?' },
    a: {
      en: 'Zero inbound ports are open on the home router — not even port 80, 443, or SSH. The Mac mini dials OUTBOUND through Cloudflare’s encrypted Tunnel, so our home IP is completely hidden behind Cloudflare’s global WAF & DDoS shield. In code (transport.ts), Express refuses to even start in production unless bound strictly to 127.0.0.1.',
      th: 'เราไม่เปิดพอร์ตขาเข้าบนเราเตอร์บ้านเลยแม้แต่พอร์ตเดียว (ปิดทั้ง 80, 443, 22) ตัว Mac mini เชื่อมขาออกผ่านอุโมงค์เข้ารหัส Cloudflare Tunnel ทำให้ไม่มีใครเห็น IP บ้าน และมี Cloudflare WAF/DDoS กันด่านหน้า แถมโค้ด Express (transport.ts) บังคับรันเฉพาะ 127.0.0.1 เท่านั้น',
    },
  },
  {
    q: { en: '2. How do you guarantee Thai PDPA compliance if a student deletes their account and you later restore a backup?', th: '2. ถ้านักศึกษากดลบบัญชีตาม PDPA แล้ววันหลังต้องกู้ Backup เก่า ข้อมูลเขาจะฟื้นคืนชีพไหม?' },
    a: {
      en: 'Never. We built a two-part PDPA defense: (1) Nightly AES-256 encrypted backups on Backup NAS are automatically pruned at Day 6 (well inside our 14-day policy), and (2) an encrypted, UUID-hashed Deletion Journal (containing zero PII) syncs to Backup NAS within minutes of every deletion or AI opt-out. On any disaster restore, the server automatically replays that journal before opening traffic so deleted accounts never resurrect.',
      th: 'ไม่มีวันฟื้นคืนชีพครับ เรามีเกราะ PDPA 2 ชั้น: (1) ไฟล์สำรองเข้ารหัส AES-256 บน NAS ถูกลบอัตโนมัติเมื่อครบ 6 วัน (ปลอดภัยกว่ากำหนด 14 วัน) และ (2) Deletion Journal ที่เก็บเฉพาะแฮช UUID (ไม่มีชื่อ/อีเมล) ซิงก์ไป NAS ภายในไม่กี่นาที เมื่อกู้ระบบ เซิร์ฟเวอร์จะเล่นคำสั่งลบซ้ำอัตโนมัติก่อนเปิดให้บริการ',
    },
  },
  {
    q: { en: '3. Why use Capacitor 8 instead of separate native Swift (iOS) and Kotlin (Android) teams?', th: '3. ทำไมใช้ Capacitor 8 แทนที่จะแยกทีมเขียน Swift (iOS) กับ Kotlin (Android)?' },
    a: {
      en: 'As a lean volunteer team serving 6,000+ students, speed of iteration matters most. With React 19 + TypeScript wrapped in Capacitor 8, we submit the native shell once (with native Apple & Google Sign-In) and every UI or university-rule fix deploys instantaneously to Web, iOS, and Android from a single tested pipeline — zero 5-day App Store review delays and zero platform drift.',
      th: 'ด้วยทีมอาสาขนาดเล็กที่ดูแลนักศึกษากว่า 6,000 คน ความเร็วในการปรับปรุงสำคัญที่สุด การใช้ React 19 + TypeScript ครอบด้วย Capacitor 8 ทำให้ส่งสโตร์แค่ครั้งเดียว (รองรับ Apple/Google Sign-In ครบ) และทุกครั้งที่แก้ UI หรือตารางสอบ อัปเดตจะขึ้นทั้งเว็บ iOS และ Android พร้อมกันทันทีภายใน 5 นาที',
    },
  },
  {
    q: { en: '4. How do you stop AI from hallucinating — and how do you keep AI costs sustainable as a free app?', th: '4. ป้องกัน AI มั่วเนื้อหายังไง และคุมต้นทุน AI ยังไงให้เปิดแอปฟรีได้ตลอดไป?' },
    a: {
      en: 'Two breakthroughs: (1) Quality — every lecture goes through Dual-Pass GPU Whisper on GPU Workstation (Thai Typhoon + Large-v3), targeted MLX 3rd-pass audio re-checking, a strict no-guessing draft, and an independent Skeptic verifier, while Quiz banks add blind second-pass QA + timestamp citations. (2) Cost — all transcription, editorial review, and quiz writing run on our own hardware (GPU Workstation RTX 5090+4090 & locally hosted Qwen 4 35B-A3B on MacBook Pro M5 Max 128GB), cutting per-token cloud LLM bills to $0!',
      th: '2 จุดแข็งสำคัญ: (1) ด้านคุณภาพ — ทุกคาบผ่านการถอดเสียง 2 โมเดลบน GPU → ฟังซ้ำด้วย MLX → เขียนสรุปตามกฎห้ามเดา → ตรวจจับผิดอิสระ (Skeptic) และควิซมีรอบตรวจปิดเฉลยพร้อมอ้างอิงเวลาทุกข้อ (2) ด้านต้นทุน — ทั้งถอดเสียง ตรวจสรุป และเขียนควิซรันบนฮาร์ดแวร์ของเราเอง (GPU Workstation การ์ดจอคู่ + Qwen 4 35B-A3B บน MacBook Pro M5 Max 128GB) ลดค่า API คลาวด์เหลือ 0 บาท ทำให้เปิดฟรีได้ยั่งยืน!',
    },
  },
  {
    q: { en: '5. How do you protect student privacy with Push Notifications and in-app AI?', th: '5. ปกป้องความเป็นส่วนตัวในระบบแจ้งเตือน (Push) และฟีเจอร์ AI ในแอปอย่างไร?' },
    a: {
      en: 'Web Push uses a Zero-Payload VAPID design: Mac mini sends an empty signed wakeup ping to Apple/Google, and the student’s device fetches the actual reminder directly from termtrail.com over their authenticated session — zero student text ever touches push relays. In-app AI is strictly opt-in (aiConsent.ts) and runs on our privately hosted Qwen 4 35B over Tailscale — full 100% PDPA data sovereignty.',
      th: 'ระบบ Push ใช้สถาปัตยกรรม Zero-Payload VAPID ส่งแค่สัญญาณเปล่าไปปลุกมือถือ แล้วแอปค่อยดึงข้อความเตือนจาก termtrail.com เอง จึงไม่มีข้อมูลนักศึกษาผ่านเซิร์ฟเวอร์ Apple/Google เลย ส่วน AI ในแอปต้องกดยินยอมก่อน (aiConsent.ts) และรันบน Qwen 4 35B ส่วนตัวของเราเองผ่าน Tailscale ข้อมูลไม่หลุดไปคลาวด์ AI ภายนอกเลย',
    },
  },
  {
    q: { en: '6. How do you keep reliability high and avoid breaking live features when shipping fast?', th: '6. อัปเดตระบบบ่อยมาก (14 รอบใน 2 วัน) มั่นใจได้ยังไงว่าจะไม่ทำระบบเดิมพัง?' },
    a: {
      en: 'Every deployment runs 2,201 automated Vitest tests (200 test files) covering curriculum rules, PDPA export/delete, transport security, and UI flows, followed by a clean build and live /api/health verification. Every content wave also takes an automatic pre-publish SQLite backup on Mac mini so rollback takes under 60 seconds.',
      th: 'ทุกครั้งก่อน Deploy ระบบรันชุดทดสอบอัตโนมัติ 2,201 เคส (200 ไฟล์) ครอบคลุมกฎหลักสูตร PDPA ความปลอดภัย และหน้าเว็บ ตามด้วยเช็ก /api/health และทุกครั้งที่อัปเดตสรุปหรือควิซจะสำรอง SQLite อัตโนมัติ ทำให้ย้อนคืนได้ภายใน 60 วินาที',
    },
  },
];

export default function SystemArchitectureTab({ lang }: { lang: Lang }) {
  const th = lang === 'th';
  const [diagram, setDiagram] = useState<DiagramKind>('tiered');
  const [focus, setFocus] = useState<FocusFilter>('all');
  const [selectedArchId, setSelectedArchId] = useState<string>('core-pdpa');
  const [selectedNetId, setSelectedNetId] = useState<string>('net-firewall');
  const [scenario, setScenario] = useState<SwimScenarioId>('student');
  const [selectedStepId, setSelectedStepId] = useState<string>('st-1');
  const [activeTerm, setActiveTerm] = useState<GlossaryKey | null>(null);
  const swimScrollRef = useRef<HTMLDivElement>(null);

  const activeScenario = SWIM_SCENARIOS[scenario];
  const selectedArch = ARCH_NODES.find((n) => n.id === selectedArchId) ?? ARCH_NODES[0];
  const selectedNet = NET_ITEMS[selectedNetId] ?? NET_ITEMS['net-firewall'];
  const selectedStep = activeScenario.steps.find((s) => s.id === selectedStepId) ?? activeScenario.steps[0];

  const handleScenarioChange = (next: SwimScenarioId) => {
    setScenario(next);
    setSelectedStepId(SWIM_SCENARIOS[next].steps[0].id);
    setActiveTerm(null);
    swimScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
  };

  const scrollSwim = (delta: number) => {
    swimScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const customerScenarios = (Object.keys(SWIM_SCENARIOS) as SwimScenarioId[]).filter(
    (k) => SWIM_SCENARIOS[k].category === 'customer',
  );
  const nonFunctionalScenarios = (Object.keys(SWIM_SCENARIOS) as SwimScenarioId[]).filter(
    (k) => SWIM_SCENARIOS[k].category === 'nonfunctional',
  );
  const visibleLanes = SWIM_LANES.filter((lane) => activeScenario.steps.some((s) => s.lane === lane.id));

  const isDimmed = (filters: FocusFilter[]) => focus !== 'all' && !filters.includes(focus);

  // Active glossary keys & unique Thai beginner resources for the right 1/3 Layman's Companion
  const glossaryLookupId =
    diagram === 'tiered' ? selectedArch.id : diagram === 'network' ? selectedNet.id : selectedStep.lane;
  const activeGlossaryKeys: GlossaryKey[] = NODE_GLOSSARY[glossaryLookupId] ?? ['client', 'server', 'api_schema'];
  const resolvedTermKey: GlossaryKey =
    activeTerm && activeGlossaryKeys.includes(activeTerm) ? activeTerm : activeGlossaryKeys[0];
  const resolvedTerm = GLOSSARY[resolvedTermKey];

  const companionResources = (() => {
    const seen = new Set<string>();
    const out: Array<{ title: Bi; source: string; url: string }> = [];
    for (const k of activeGlossaryKeys) {
      for (const r of GLOSSARY[k].resources) {
        if (!seen.has(r.url)) {
          seen.add(r.url);
          out.push(r);
        }
      }
    }
    return out;
  })();

  return (
    <div className="sys-arch">
      {/* Executive Intro Header */}
      <section className="stats-panel sys-hero">
        <div>
          <p className="stats-eyebrow" style={{ marginTop: 0 }}>
            {th
              ? 'System Architecture Design Document · ซ้าย 2/3 ศัพท์เทคนิคมาตรฐาน · ขวา 1/3 คู่มือแปลภาษาคนสำหรับผู้เริ่มต้น'
              : 'System Architecture Design Document · Left 2/3 Technical Spec · Right 1/3 Layman’s Learning Companion'}
          </p>
          <h2>{th ? 'สถาปัตยกรรมระบบ Termtrail (System Architecture & Security Design)' : 'Inside Termtrail: Complete System Architecture'}</h2>
          <p>
            {th
              ? 'ฝั่งซ้าย (2/3) ใช้คำศัพท์เทคนิคมาตรฐานที่วิศวกรและ Director of Technology ใช้คุยงานจริง ส่วนแถบขวา (1/3) แปลทุกกล่องเป็นภาษาคนพร้อมคำเปรียบเทียบ พจนานุกรมศัพท์เทคนิค และลิงก์แหล่งเรียนรู้ภาษาไทยสำหรับผู้เริ่มต้น'
              : 'The left 2/3 presents standard engineering diagrams and technical specifications for the Director of Technology. The sticky right 1/3 translates any selected box into plain language, analogies, clickable glossary terms, and curated Thai beginner learning resources.'}
          </p>
        </div>
      </section>

      {/* Diagram Switcher + Security/Focus Highlighter */}
      <div className="sys-subnav">
        <div className="sys-diagram-tabs" role="tablist" aria-label={th ? 'เลือกผังสถาปัตยกรรม' : 'Select architecture diagram'}>
          <button type="button" role="tab" aria-selected={diagram === 'tiered'} onClick={() => { setDiagram('tiered'); setActiveTerm(null); }}>
            {th ? '1. Tiered Architecture (ผังแบ่งชั้นระบบ)' : '1. Tiered Overall Architecture'}
          </button>
          <button type="button" role="tab" aria-selected={diagram === 'network'} onClick={() => { setDiagram('network'); setActiveTerm(null); }}>
            {th ? '2. Network Topology (ผังเครือข่าย & Zero-Trust)' : '2. Network & Security Topology'}
          </button>
          <button type="button" role="tab" aria-selected={diagram === 'swimlane'} onClick={() => { setDiagram('swimlane'); setActiveTerm(null); }}>
            {th ? '3. Swimlane Diagram (ผัง Workflow ข้ามระบบ)' : '3. End-to-End Swimlane Flows'}
          </button>
        </div>

        {diagram !== 'swimlane' && (
          <div className="sys-filter-pills" role="group" aria-label={th ? 'เน้นจุดสำคัญ' : 'Highlight focus'}>
            <span className="sys-filter-label">{th ? 'เน้นดู:' : 'Highlight:'}</span>
            {(
              [
                ['all', th ? 'ทั้งหมด' : 'All'],
                ['pdpa', th ? 'PDPA & ความเป็นส่วนตัว' : 'PDPA & Privacy'],
                ['keys', th ? 'ใบรับรอง & API Keys' : 'Certs & API Keys'],
                ['ai', th ? 'AI & ทีม Worker' : 'AI & Workers'],
              ] as [FocusFilter, string][]
            ).map(([k, lbl]) => (
              <button key={k} type="button" aria-pressed={focus === k} onClick={() => setFocus(k)}>
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Plain-Language "How to Read This Diagram" Primer */}
      <div className="sys-primer">
        <div>
          {diagram === 'tiered' && (
            <>
              <strong>{th ? 'วิธีอ่าน "ผังสถาปัตยกรรมแบ่งชั้น" (Tiered Architecture Diagram)' : 'How to read a Tiered Architecture Diagram'}</strong>
              <p>
                {th
                  ? 'อ่านจากบนลงล่างเหมือนตึก 6 ชั้น: ชั้นบนสุดคือสิ่งที่นักศึกษาเห็นและแตะต้อง (มือถือ/เว็บ) → ผ่านด่านความปลอดภัย Cloudflare → เข้าสู่เซิร์ฟเวอร์หลัก Mac mini และตู้เซฟข้อมูล NAS → เชื่อมต่อทีม Worker 3 เครื่องและบริการภายนอกชั้นล่าง การแยกชั้นช่วยให้เปลี่ยนหรือขยายทีละชั้นได้โดยไม่กระทบส่วนอื่น'
                  : 'Read top-to-bottom like a 6-floor building: what students touch on top (Web/iOS/Android) → Cloudflare security shield → core Mac mini app brain → SQLite & encrypted NAS vault → background AI worker machines → external 3rd-party services. Separating tiers keeps security tight and makes upgrades safe.'}
              </p>
            </>
          )}
          {diagram === 'network' && (
            <>
              <strong>{th ? 'วิธีอ่าน "ผังเครือข่ายและความปลอดภัย" (Network Topology Diagram)' : 'How to read a Network & Security Topology Diagram'}</strong>
              <p>
                {th
                  ? 'ผังนี้แสดง "พรมแดนความปลอดภัย" (เส้นประแต่ละโซน) และทิศทางที่ข้อมูลวิ่งข้ามกำแพงไฟ จุดขายสำคัญที่ผู้บริหารเทคจะประทับใจคือเราไม่เปิดพอร์ตเราเตอร์บ้านเลย (0 Open Ports) ทุกคำขอเข้าผ่านอุโมงค์ขาออก Cloudflare ส่วน Mac mini, MacBook Pro และ GPU Workstation คุยกันในวง VPN เข้ารหัส Tailscale เท่านั้น'
                  : 'This diagram maps security zones (dashed boxes) and how traffic crosses firewalls. The headline takeaway for any tech director: ZERO inbound ports are open on the home router — public traffic rides an outbound-only Cloudflare Tunnel, while our 3 machines talk privately inside an encrypted Tailscale WireGuard VPN mesh.'}
              </p>
            </>
          )}
          {diagram === 'swimlane' && (
            <>
              <strong>{th ? 'วิธีอ่าน "ผังขั้นตอนแบบ Swimlane" (Swimlane Process Diagram)' : 'How to read a Swimlane Diagram'}</strong>
              <p>
                {th
                  ? 'แต่ละแถวนอนคือ "ลู่วิ่ง" ของทีมหรือระบบแต่ละส่วน (เช่น นักศึกษา, LINE OA, หน้าแอป, หลังบ้าน, ทีมถอดเสียง, ทีมควิซ) ส่วนเวลาเดินจากซ้ายไปขวา (ขั้น 01 → 08) ช่วยให้เห็นชัดทันทีว่า "ใครส่งต่ออะไรให้ใคร" และด่านตรวจสอบคุณภาพ/ความปลอดภัยอยู่ตรงไหนบ้าง'
                  : 'Think of a swimming pool: each horizontal lane is one team or system (Client, LINE OA, Frontend, Backend, Support, Transcription, Quiz), and time flows left-to-right (Step 01 → 08). It instantly shows who hands off what to whom — and where every QA and PDPA checkpoint sits.'}
              </p>
            </>
          )}
        </div>
        <span className="sys-primer-hint">
          {th ? '👆 คลิกที่กล่องใดก็ได้เพื่อดูคำอธิบายละเอียด' : '👆 Click any box to inspect annotations'}
        </span>
      </div>

      {/* Main Interactive Workspace: Left 2/3 Technical Canvas + Spec | Right 1/3 Layman's Companion */}
      <div className="sys-workspace">
        <div className="sys-canvas-col">
        <div className="sys-canvas-panel">
          {/* DIAGRAM 1: TIERED OVERALL ARCHITECTURE */}
          {diagram === 'tiered' && (
            <div className="sys-tiers">
              {TIERS.map((tier) => {
                const nodes = ARCH_NODES.filter((n) => n.tier === tier.id);
                return (
                  <div key={tier.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="sys-tier" style={{ ['--tier-color' as string]: tier.color }}>
                      <div className="sys-tier-head">
                        <div className="sys-tier-title">
                          <span className="sys-tier-num">T{tier.id}</span>
                          <h3>{pick(tier.title, lang)}</h3>
                        </div>
                        <span className="sys-tier-note">{pick(tier.note, lang)}</span>
                      </div>
                      <div className="sys-tier-grid">
                        {nodes.map((node) => (
                          <button
                            key={node.id}
                            type="button"
                            className="sys-node-btn"
                            data-selected={selectedArch.id === node.id}
                            data-dimmed={isDimmed(node.filters)}
                            onClick={() => setSelectedArchId(node.id)}
                          >
                            <div className="sys-node-top">
                              <span className="sys-node-icon" aria-hidden="true">{node.icon}</span>
                              <span className="sys-node-pill">{pick(node.pill, lang)}</span>
                            </div>
                            <span className="sys-node-title">{pick(node.title, lang)}</span>
                            <span className="sys-node-short">{pick(node.short, lang)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    {(tier.flowDown || tier.flowUp) && (
                      <div className="sys-tier-connector" aria-hidden="true">
                        {tier.flowDown && (
                          <span className="sys-flow-pill sys-flow-pill-down">
                            <span className="sys-flow-dir" style={{ color: '#4f46e5' }}>↓</span>
                            {pick(tier.flowDown, lang)}
                          </span>
                        )}
                        {tier.flowUp && (
                          <span className="sys-flow-pill sys-flow-pill-up">
                            <span className="sys-flow-dir" style={{ color: '#0d9488' }}>↑</span>
                            {pick(tier.flowUp, lang)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* DIAGRAM 2: NETWORK & SECURITY TOPOLOGY SVG (Spacious, zero messy dotted lines, labeled flows) */}
          {diagram === 'network' && (
            <div className="sys-net-wrap">
              <svg
                className="sys-net-svg"
                viewBox="0 0 960 830"
                role="img"
                aria-label={th ? 'ผังเครือข่ายและความปลอดภัย Termtrail' : 'Termtrail Network and Security Topology'}
              >
                <defs>
                  <marker id="arr-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#4f46e5" />
                  </marker>
                  <marker id="arr-orange" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#ea580c" />
                  </marker>
                  <marker id="arr-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
                  </marker>
                  <marker id="arr-purple" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#7c3aed" />
                  </marker>
                  <marker id="arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                  </marker>
                </defs>

                {/* Zone A: Public Internet (clean solid soft container) */}
                <rect x="16" y="14" width="928" height="132" rx="16" fill="rgba(79,70,229,0.045)" stroke="rgba(79,70,229,0.32)" strokeWidth="1.5" />
                <text x="32" y="37" fontSize="11.5" fontWeight="800" fill="#4f46e5">
                  {th ? 'ZONE A · PUBLIC INTERNET (รับส่งเข้ารหัส HTTPS TLS 1.3 เท่านั้น)' : 'ZONE A · PUBLIC INTERNET (TLS 1.3 HTTPS ONLY)'}
                </text>

                {/* Node: Clients */}
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-clients'].filters)}
                  onClick={() => setSelectedNetId('net-clients')}
                >
                  <rect className="sys-svg-box" x="32" y="50" width="404" height="82" rx="11" fill="var(--bg-surface)" stroke={selectedNetId === 'net-clients' ? '#4f46e5' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-clients' ? 2.5 : 1.4} />
                  <text x="48" y="74" fontSize="13.5" fontWeight="700" fill="var(--text-primary)">🌐🍎🤖 {th ? 'Clients: Web · iOS · Android · LINE' : 'Clients: Web · iOS · Android · LINE'}</text>
                  <text x="48" y="95" fontSize="11.5" fill="var(--text-secondary)">{th ? 'HTTPS (443) · HSTS 1 ปี · Zero-Payload Push · .ics Feed' : 'HTTPS (443) · 1-yr HSTS · Zero-Payload Push · .ics Feed'}</text>
                  <text x="48" y="116" fontSize="10.5" fontWeight="700" fill="#4f46e5">{th ? 'ไม่เคยเห็น IP จริงของเครื่องหลัก' : 'Never sees origin IP address'}</text>
                </g>

                {/* Node: 3rd Parties */}
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-thirdparty'].filters)}
                  onClick={() => setSelectedNetId('net-thirdparty')}
                >
                  <rect className="sys-svg-box" x="492" y="50" width="436" height="82" rx="11" fill="var(--bg-surface)" stroke={selectedNetId === 'net-thirdparty' ? '#4f46e5' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-thirdparty' ? 2.5 : 1.4} />
                  <text x="508" y="74" fontSize="13.5" fontWeight="700" fill="var(--text-primary)">🔑 {th ? 'External 3rd-Party APIs & Official RU' : 'External 3rd-Party APIs & Official RU'}</text>
                  <text x="508" y="95" fontSize="11.5" fill="var(--text-secondary)">Google OAuth · Apple JWKS · LINE OA · Support AI · GitHub · RU</text>
                  <text x="508" y="116" fontSize="10.5" fontWeight="700" fill="#64748b">{th ? 'Outbound TLS 1.3 เท่านั้น · AI สรุปและควิซรันในเครื่อง 100%' : 'Outbound TLS 1.3 only · Summaries & Quizzes run 100% locally'}</text>
                </g>

                {/* Spacious Connector: Clients <-> Cloudflare */}
                <line x1="214" y1="132" x2="214" y2="206" stroke="#4f46e5" strokeWidth="2.2" markerStart="url(#arr-blue)" markerEnd="url(#arr-blue)" />
                <rect x="228" y="154" width="388" height="40" rx="8" fill="var(--bg-surface)" stroke="var(--border-light)" strokeWidth="1" />
                <text x="240" y="170" fontSize="10.5" fontWeight="700" fill="#4f46e5">
                  ↓ {th ? 'HTTPS (443): API Requests, OAuth, LINE Webhook' : 'HTTPS (443): API Requests, OAuth, LINE Webhook'}
                </text>
                <text x="240" y="186" fontSize="10.5" fontWeight="600" fill="#0d9488">
                  ↑ {th ? 'Cached React SPA, Study/Quiz JSON, Empty Push' : 'Cached React SPA, Study/Quiz JSON, Empty Push'}
                </text>

                {/* Zone B: Cloudflare Global Edge */}
                <rect x="16" y="210" width="928" height="104" rx="16" fill="rgba(234,88,12,0.05)" stroke="rgba(234,88,12,0.34)" strokeWidth="1.5" />
                <text x="32" y="232" fontSize="11.5" fontWeight="800" fill="#ea580c">
                  {th ? 'ZONE B · CLOUDFLARE GLOBAL EDGE (DNS · SSL/TLS CERTS · WAF · DDOS · EMAIL)' : 'ZONE B · CLOUDFLARE GLOBAL EDGE (DNS · SSL/TLS CERTS · WAF/DDOS · EMAIL)'}
                </text>

                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-cloudflare'].filters)}
                  onClick={() => setSelectedNetId('net-cloudflare')}
                >
                  <rect className="sys-svg-box" x="32" y="244" width="896" height="56" rx="11" fill="var(--bg-surface)" stroke={selectedNetId === 'net-cloudflare' ? '#ea580c' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-cloudflare' ? 2.5 : 1.4} />
                  <text x="48" y="268" fontSize="13.5" fontWeight="700" fill="var(--text-primary)">🛡️ Cloudflare Edge Proxy · termtrail.com</text>
                  <text x="48" y="288" fontSize="11.5" fill="var(--text-secondary)">
                    {th
                      ? 'Universal TLS 1.3 อัตโนมัติ · ซ่อน Origin IP · Edge WAF/DDoS · Email Routing & Sending API · GraphQL Stats'
                      : 'Auto-renewed Universal TLS certs · Origin IP masking · Edge WAF/DDoS · Email Routing & API · GraphQL Stats'}
                  </text>
                </g>

                {/* Firewall Boundary Bar (with generous vertical spacing above & below) */}
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-firewall'].filters)}
                  onClick={() => setSelectedNetId('net-firewall')}
                >
                  <rect className="sys-svg-box" x="16" y="346" width="928" height="44" rx="11" fill="rgba(220,38,38,0.08)" stroke={selectedNetId === 'net-firewall' ? '#dc2626' : 'rgba(220,38,38,0.45)'} strokeWidth={selectedNetId === 'net-firewall' ? 2.6 : 1.5} />
                  <text x="34" y="373" fontSize="12.5" fontWeight="800" fill="#dc2626">
                    🧱 {th ? 'HOME ROUTER FIREWALL: ปิดพอร์ตขาเข้า 100% (0 OPEN INBOUND PORTS) — เชื่อมออกทาง Tunnel เท่านั้น' : 'HOME ROUTER FIREWALL: ZERO INBOUND PORTS OPEN (0 OPEN PORTS) — OUTBOUND TUNNELS ONLY'}
                  </text>
                </g>

                {/* Spacious Outbound Tunnel Channel (Mac mini <-> Cloudflare across firewall) */}
                <line x1="170" y1="466" x2="170" y2="303" stroke="#ea580c" strokeWidth="2.4" markerStart="url(#arr-orange)" markerEnd="url(#arr-orange)" />
                <rect x="184" y="400" width="330" height="40" rx="8" fill="var(--bg-surface)" stroke="rgba(234,88,12,0.4)" strokeWidth="1" />
                <text x="196" y="416" fontSize="10.5" fontWeight="700" fill="#ea580c">
                  ↑ {th ? 'Outbound cloudflared Tunnel (QUIC/TLS)' : 'Outbound cloudflared Tunnel (QUIC/TLS)'}
                </text>
                <text x="196" y="432" fontSize="10.5" fontWeight="600" fill="var(--text-secondary)">
                  ↕ {th ? 'ทราฟฟิกนักศึกษา & Webhook → 127.0.0.1:3300' : 'Filtered student & webhook traffic ↔ 127.0.0.1:3300'}
                </text>

                {/* Spacious Outbound 3rd-Party API Channel (Mac mini/MacBook <-> Zone A 3rd Parties) */}
                <line x1="744" y1="466" x2="744" y2="135" stroke="#64748b" strokeWidth="2" markerStart="url(#arr-slate)" markerEnd="url(#arr-slate)" />
                <rect x="556" y="400" width="372" height="40" rx="8" fill="var(--bg-surface)" stroke="var(--border-light)" strokeWidth="1" />
                <text x="568" y="416" fontSize="10.5" fontWeight="700" fill="#475569">
                  ↑ {th ? 'Outbound TLS 1.3: OAuth, LINE Reply, Email, Git' : 'Outbound TLS 1.3: OAuth, LINE Reply, Email, Git'}
                </text>
                <text x="568" y="432" fontSize="10.5" fontWeight="600" fill="var(--text-secondary)">
                  ↓ {th ? 'Signed Identity Tokens & ข้อมูลสาธารณะ ม.รามฯ' : 'Signed Identity Tokens & Official RU Public Data'}
                </text>

                {/* Zone C: Private Tailscale WireGuard Mesh */}
                <rect x="16" y="454" width="928" height="222" rx="16" fill="rgba(13,148,136,0.05)" stroke="rgba(13,148,136,0.34)" strokeWidth="1.5" />
                <text x="32" y="476" fontSize="11.5" fontWeight="800" fill="#0d9488">
                  {th ? 'ZONE C · PRIVATE TAILSCALE WIREGUARD MESH (*.ts.net — เข้ารหัส E2E ปิดจากอินเทอร์เน็ตสาธารณะ)' : 'ZONE C · PRIVATE TAILSCALE WIREGUARD MESH (*.ts.net — E2E ENCRYPTED, ZERO PUBLIC EXPOSURE)'}
                </text>

                {/* Machine 1: Production Mac mini */}
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-macmini'].filters)}
                  onClick={() => setSelectedNetId('net-macmini')}
                >
                  <rect className="sys-svg-box" x="32" y="490" width="268" height="148" rx="11" fill="var(--bg-surface)" stroke={selectedNetId === 'net-macmini' ? '#0d9488' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-macmini' ? 2.6 : 1.5} />
                  <text x="46" y="513" fontSize="13" fontWeight="800" fill="var(--text-primary)">🖥️ Production Host · Mac mini</text>
                  <text x="46" y="532" fontSize="11" fill="#0d9488" fontWeight="700">127.0.0.1:3300 (Loopback Only)</text>
                  <text x="46" y="551" fontSize="11" fill="var(--text-secondary)">• Express API + React SPA + PDPA</text>
                  <text x="46" y="568" fontSize="11" fill="var(--text-secondary)">• SQLite WAL (studyos.db) + Watchdog</text>
                  <text x="46" y="585" fontSize="11" fill="var(--text-secondary)">• 2-Lane LINE Support Sidecars (SSE)</text>
                  <text x="46" y="602" fontSize="11" fill="var(--text-secondary)">• 🔐 Secrets Vault (chmod 600)</text>
                  <text x="46" y="620" fontSize="10.5" fontWeight="600" fill="#ea580c">• cloudflared Outbound Tunnel</text>
                </g>

                {/* Machine 2: MacBook Pro */}
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-macbook'].filters)}
                  onClick={() => setSelectedNetId('net-macbook')}
                >
                  <rect className="sys-svg-box" x="350" y="490" width="260" height="148" rx="11" fill="var(--bg-surface)" stroke={selectedNetId === 'net-macbook' ? '#0d9488' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-macbook' ? 2.6 : 1.5} />
                  <text x="364" y="513" fontSize="13" fontWeight="800" fill="var(--text-primary)">💻 MacBook Pro (M5 Max · 128GB)</text>
                  <text x="364" y="532" fontSize="11" fill="#db2777" fontWeight="700">Qwen 4 35B-A3B (:9095 · $0 API)</text>
                  <text x="364" y="551" fontSize="11" fill="var(--text-secondary)">• Local Qwen 4 35B (llama-server)</text>
                  <text x="364" y="568" fontSize="11" fill="var(--text-secondary)">• MLX 3rd-Pass + Skeptic QA</text>
                  <text x="364" y="585" fontSize="11" fill="var(--text-secondary)">• Quiz Writer + Blind QA + Dedup</text>
                  <text x="364" y="602" fontSize="11" fill="var(--text-secondary)">• wave.sh DB Backup & Import</text>
                  <text x="364" y="620" fontSize="10.5" fontWeight="600" fill="#0d9488">• Tailscale Only (100% Local AI)</text>
                </g>

                {/* Machine 3: GPU Workstation */}
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-patpc'].filters)}
                  onClick={() => setSelectedNetId('net-patpc')}
                >
                  <rect className="sys-svg-box" x="660" y="490" width="268" height="148" rx="11" fill="var(--bg-surface)" stroke={selectedNetId === 'net-patpc' ? '#0d9488' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-patpc' ? 2.6 : 1.5} />
                  <text x="674" y="513" fontSize="13" fontWeight="800" fill="var(--text-primary)">⚡ GPU Workstation (5090 + 4090)</text>
                  <text x="674" y="532" fontSize="11" fill="#7c3aed" fontWeight="700">96GB RAM · {th ? 'Zero Student PII' : 'Zero Student PII'}</text>
                  <text x="674" y="551" fontSize="11" fill="var(--text-secondary)">• 3× GPU Whisper Workers</text>
                  <text x="674" y="568" fontSize="11" fill="var(--text-secondary)">• Dual-Pass Typhoon + Large-v3</text>
                  <text x="674" y="585" fontSize="11" fill="var(--text-secondary)">• Atomic .worker-claim Locks</text>
                  <text x="674" y="602" fontSize="11" fill="var(--text-secondary)">• Private SMB Share (/lectures)</text>
                  <text x="674" y="620" fontSize="10.5" fontWeight="600" fill="#0d9488">• Public University Audio Only</text>
                </g>

                {/* Labeled Mesh Links inside Zone C */}
                <line x1="302" y1="564" x2="348" y2="564" stroke="#0d9488" strokeWidth="2.4" markerStart="url(#arr-teal)" markerEnd="url(#arr-teal)" />
                <line x1="612" y1="564" x2="658" y2="564" stroke="#0d9488" strokeWidth="2.4" markerStart="url(#arr-teal)" markerEnd="url(#arr-teal)" />
                <text x="190" y="661" fontSize="10.5" fontWeight="700" fill="#0d9488">
                  ↔ {th ? 'SSH + wave.sh Import + Local Qwen4 :9095' : 'SSH + wave.sh DB Import + Local Qwen4 :9095'}
                </text>
                <text x="560" y="661" fontSize="10.5" fontWeight="700" fill="#0d9488">
                  ↔ {th ? 'Private SMB: ไฟล์เสียงและบทถอดเสียงสาธารณะ (/lectures)' : 'Private SMB: Public Audio & Raw Transcripts (/lectures)'}
                </text>

                {/* Spacious Arrow: Mac mini -> Backup NAS */}
                <line x1="166" y1="638" x2="166" y2="730" stroke="#7c3aed" strokeWidth="2.4" markerEnd="url(#arr-purple)" />
                <rect x="182" y="688" width="600" height="32" rx="8" fill="var(--bg-surface)" stroke="rgba(124,58,237,0.38)" strokeWidth="1" />
                <text x="194" y="708" fontSize="10.5" fontWeight="700" fill="#7c3aed">
                  ↓ {th ? 'LAN SMB: ภาพดิสก์เข้ารหัส AES-256 (ทุกคืน, ลบวันที่ 6) + Deletion Journal แฮช UUID (ทุกไม่กี่นาที)' : 'LAN SMB: Pre-Encrypted AES-256 DMG (nightly, D+6 prune) + UUID Deletion Journal (minutes)'}
                </text>

                {/* Zone D: Isolated Home LAN Vault (Backup NAS) */}
                <rect x="16" y="734" width="928" height="84" rx="16" fill="rgba(124,58,237,0.05)" stroke="rgba(124,58,237,0.36)" strokeWidth="1.5" />
                <text x="32" y="756" fontSize="11.5" fontWeight="800" fill="#7c3aed">
                  {th ? 'ZONE D · ISOLATED LAN BACKUP VAULT (ZERO INTERNET EXPOSURE)' : 'ZONE D · ISOLATED HOME LAN BACKUP VAULT (ZERO INTERNET EXPOSURE)'}
                </text>
                <g
                  className="sys-svg-node"
                  data-dimmed={isDimmed(NET_ITEMS['net-nas'].filters)}
                  onClick={() => setSelectedNetId('net-nas')}
                >
                  <rect className="sys-svg-box" x="32" y="766" width="896" height="40" rx="10" fill="var(--bg-surface)" stroke={selectedNetId === 'net-nas' ? '#7c3aed' : 'var(--border-light)'} strokeWidth={selectedNetId === 'net-nas' ? 2.6 : 1.4} />
                  <text x="48" y="791" fontSize="12.5" fontWeight="700" fill="var(--text-primary)">
                    💾 Backup NAS — {th ? 'AES-256 DB Snapshots (D+6) + UUID Deletion Journal (รหัสผ่านแยกเก็บเฉพาะ Mac mini)' : 'AES-256 DB Snapshots (D+6) + UUID Deletion Journal (Passphrase stays off-NAS)'}
                  </text>
                </g>
              </svg>
            </div>
          )}

          {/* DIAGRAM 3: DETAILED SWIMLANE FLOWS (Customer-Facing vs Non-Functional + Guaranteed Horizontal Scroll) */}
          {diagram === 'swimlane' && (
            <div className="sys-swim-wrap">
              <div className="sys-scenario-groups">
                <div className="sys-scenario-group">
                  <span className="sys-scenario-group-label">
                    🙋‍♀️ {th ? 'Customer-Facing Flows (เส้นทางที่นักศึกษาใช้งานจริง)' : 'Customer-Facing Flows (Real Student Actions)'}
                  </span>
                  <div className="sys-scenario-bar" role="group" aria-label={th ? 'เส้นทางฝั่งนักศึกษา' : 'Customer-facing flows'}>
                    {customerScenarios.map((sid) => (
                      <button
                        key={sid}
                        type="button"
                        aria-pressed={scenario === sid}
                        onClick={() => handleScenarioChange(sid)}
                      >
                        {pick(SWIM_SCENARIOS[sid].label, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sys-scenario-group">
                  <span className="sys-scenario-group-label">
                    ⚙️ {th ? 'Non-Functional & Background Operations (เบื้องหลังความปลอดภัย คุณภาพ และโรงงานเนื้อหา)' : 'Non-Functional & Background Operations (Security, Reliability & Content Factory)'}
                  </span>
                  <div className="sys-scenario-bar" role="group" aria-label={th ? 'ระบบเบื้องหลัง' : 'Non-functional flows'}>
                    {nonFunctionalScenarios.map((sid) => (
                      <button
                        key={sid}
                        type="button"
                        aria-pressed={scenario === sid}
                        onClick={() => handleScenarioChange(sid)}
                      >
                        {pick(SWIM_SCENARIOS[sid].label, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="sys-swim-toolbar">
                <p style={{ margin: 0, fontSize: 13, flex: '1 1 320px' }}>{pick(activeScenario.summary, lang)}</p>
                <div className="sys-swim-scroll-btns" aria-label={th ? 'เลื่อนดูขั้นตอนซ้ายขวา' : 'Scroll swimlane horizontally'}>
                  <button type="button" onClick={() => scrollSwim(-280)} title={th ? 'เลื่อนซ้าย' : 'Scroll left'}>
                    ← {th ? 'ซ้าย' : 'Left'}
                  </button>
                  <button type="button" onClick={() => scrollSwim(280)} title={th ? 'เลื่อนขวาเพื่อดูขั้นตอนถัดไป' : 'Scroll right for later steps'}>
                    {th ? 'ขวา' : 'Right'} →
                  </button>
                </div>
              </div>

              <div className="sys-swim-scroll" ref={swimScrollRef}>
                <div className="sys-swim-grid">
                  {visibleLanes.map((lane) => {
                    const laneSteps = activeScenario.steps.filter((s) => s.lane === lane.id);
                    return (
                      <div key={lane.id} className="sys-lane" style={{ ['--lane-color' as string]: lane.color }}>
                        <div className="sys-lane-label">
                          <strong>{pick(lane.title, lang)}</strong>
                          <span>{pick(lane.sub, lang)}</span>
                        </div>
                        <div
                          className="sys-lane-cells"
                          style={{ gridTemplateColumns: `repeat(${activeScenario.cols}, 168px)` }}
                        >
                          {Array.from({ length: activeScenario.cols }, (_, idx) => {
                            const colNum = idx + 1;
                            const step = laneSteps.find((s) => s.col === colNum);
                            if (!step) return <div key={colNum} className="sys-lane-empty" />;
                            return (
                              <button
                                key={step.id}
                                type="button"
                                className="sys-step-btn"
                                data-selected={selectedStep.id === step.id}
                                onClick={() => setSelectedStepId(step.id)}
                              >
                                <span className="sys-step-num">{th ? `ขั้น ${step.stepNum}` : `STEP ${step.stepNum}`}</span>
                                <span className="sys-step-title">{pick(step.title, lang)}</span>
                                <span className="sys-step-sub">{pick(step.sub, lang)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

          {/* Straight Technical Specification Card (inside Left 2/3 Technical Column) */}
          <section className="sys-tech-spec" aria-live="polite">
            <div className="sys-tech-spec-head">
              <div>
                <span
                  className="sys-inspector-badge"
                  style={{
                    background:
                      diagram === 'tiered'
                        ? `${TIERS.find((t) => t.id === selectedArch.tier)?.color ?? '#4f46e5'}22`
                        : diagram === 'network'
                          ? 'rgba(13,148,136,0.14)'
                          : 'rgba(79,70,229,0.14)',
                    color:
                      diagram === 'tiered'
                        ? TIERS.find((t) => t.id === selectedArch.tier)?.color ?? '#4f46e5'
                        : diagram === 'network'
                          ? '#0d9488'
                          : '#4f46e5',
                  }}
                >
                  {th ? 'Technical Specification · ' : 'Technical Specification · '}
                  {diagram === 'tiered' && `T${selectedArch.tier} · ${pick(selectedArch.pill, lang)}`}
                  {diagram === 'network' && pick(selectedNet.zone, lang)}
                  {diagram === 'swimlane' && `STEP ${selectedStep.stepNum} · ${pick(SWIM_LANES.find((l) => l.id === selectedStep.lane)?.title ?? { en: '', th: '' }, lang)}`}
                </span>
                <h3>
                  {diagram === 'tiered' && `${selectedArch.icon} ${pick(selectedArch.title, lang)}`}
                  {diagram === 'network' && pick(selectedNet.title, lang)}
                  {diagram === 'swimlane' && pick(selectedStep.title, lang)}
                </h3>
                <p className="sys-inspector-sub">
                  {diagram === 'tiered' && pick(selectedArch.short, lang)}
                  {diagram === 'network' && pick(selectedNet.sub, lang)}
                  {diagram === 'swimlane' && pick(selectedStep.sub, lang)}
                </p>
              </div>
              <div className="sys-inspector-tags" style={{ marginTop: 0 }}>
                {(diagram === 'tiered' ? selectedArch.tags : diagram === 'network' ? selectedNet.tags : selectedStep.tags).map((tg) => (
                  <span key={tg} className="sys-inspector-tag">{tg}</span>
                ))}
              </div>
            </div>

            <div className="sys-tech-spec-grid">
              <div className="sys-tech-cell">
                <h4>{th ? 'Stack, Protocols & Endpoints' : 'Stack, Protocols & Endpoints'}</h4>
                <p>
                  {diagram === 'tiered' && pick(selectedArch.specs, lang)}
                  {diagram === 'network' && pick(selectedNet.specs, lang)}
                  {diagram === 'swimlane' && pick(selectedStep.specs, lang)}
                </p>
              </div>
              <div className="sys-tech-cell">
                <h4>{th ? 'Security, PDPA & Key Controls' : 'Security, PDPA & Key Controls'}</h4>
                <p>
                  {diagram === 'tiered' && pick(selectedArch.security, lang)}
                  {diagram === 'network' && pick(selectedNet.security, lang)}
                  {diagram === 'swimlane' && pick(selectedStep.security, lang)}
                </p>
              </div>
              <div className="sys-tech-cell">
                <h4>{th ? 'Resilience & Failure Mode' : 'Resilience & Failure Mode'}</h4>
                <p>
                  {diagram === 'tiered' && pick(selectedArch.resilience, lang)}
                  {diagram === 'network' && pick(selectedNet.resilience, lang)}
                  {diagram === 'swimlane' && pick(selectedStep.detail, lang)}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right 1/3 Sticky Layman's Companion Sidebar */}
        <aside className="sys-inspector" aria-live="polite">
          <div>
            <span className="sys-companion-kicker">
              ✨ {th ? 'คู่มือแปลภาษาคน (Layman’s Companion · 1/3)' : 'Layman’s Learning Companion (1/3)'}
            </span>
            <h3 style={{ marginTop: 4 }}>
              {diagram === 'tiered' && `${selectedArch.icon} ${pick(selectedArch.title, lang)}`}
              {diagram === 'network' && pick(selectedNet.title, lang)}
              {diagram === 'swimlane' && `${th ? `ขั้น ${selectedStep.stepNum}: ` : `Step ${selectedStep.stepNum}: `}${pick(selectedStep.title, lang)}`}
            </h3>
          </div>

          <div className="sys-inspector-block">
            <h4>💡 {th ? 'แปลเป็นภาษาคน (เข้าใจง่าย)' : 'Plain-Language Translation'}</h4>
            <p>
              {diagram === 'tiered' && pick(selectedArch.role, lang)}
              {diagram === 'network' && pick(selectedNet.role, lang)}
              {diagram === 'swimlane' && pick(selectedStep.detail, lang)}
            </p>
          </div>

          <div className="sys-inspector-block">
            <h4>🏠 {th ? 'เปรียบเทียบให้เห็นภาพ' : 'Everyday Analogy'}</h4>
            <p>
              {diagram === 'tiered' && pick(selectedArch.analogy, lang)}
              {diagram === 'network' && pick(selectedNet.analogy, lang)}
              {diagram === 'swimlane' && pick(LANE_ANALOGY[selectedStep.lane] ?? LANE_ANALOGY.backend, lang)}
            </p>
          </div>

          <div className="sys-inspector-block">
            <h4>📖 {th ? 'ถอดรหัสศัพท์เทคนิคในจุดนี้ (คลิกเพื่ออ่าน)' : 'Key Terms in This Box (Click to Decode)'}</h4>
            <div className="sys-glossary-pills" role="group" aria-label={th ? 'คำศัพท์เทคนิค' : 'Glossary terms'}>
              {activeGlossaryKeys.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={resolvedTermKey === k}
                  onClick={() => setActiveTerm(k)}
                >
                  {pick(GLOSSARY[k].term, lang)}
                </button>
              ))}
            </div>
            <div className="sys-glossary-def">
              <strong>{pick(resolvedTerm.term, lang)}</strong>
              {pick(resolvedTerm.plain, lang)}
            </div>
          </div>

          <div className="sys-inspector-block">
            <h4>🔗 {th ? 'แหล่งเรียนรู้เพิ่มเติมภาษาไทย (สำหรับผู้เริ่มต้น)' : 'Beginner Learning Resources (Thai & Official)'}</h4>
            <div className="sys-resource-list">
              {companionResources.map((res) => (
                <a
                  key={res.url}
                  href={res.url}
                  target="_blank"
                  rel="noreferrer"
                  className="sys-resource-link"
                >
                  <div>
                    <strong>{pick(res.title, lang)}</strong>
                    <span>{res.source}</span>
                  </div>
                  <span className="sys-resource-ext" aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Executive Reference: Certificates/Keys Matrix + Director of Technology Q&A */}
      <div className="sys-bottom-grid">
        <section className="stats-panel" style={{ marginBottom: 0 }}>
          <h2>{th ? '🔐 สรุปใบรับรอง การเข้ารหัส และ API Keys (เก็บบนไหน ป้องกันยังไง)' : '🔐 Certificates, Encryption & API Keys Matrix'}</h2>
          <p style={{ marginBottom: 12 }}>
            {th
              ? 'สรุปชัดๆ ว่ากุญแจลับและใบรับรองทุกตัวของ Termtrail ถูกเก็บไว้ที่ไหน และเหตุใดจึงไม่รั่วไหล'
              : 'Every certificate, secret key, and encryption boundary across Termtrail — where it lives and how it is protected.'}
          </p>
          <div className="stats-table-wrap">
            <table className="sys-key-table">
              <thead>
                <tr>
                  <th scope="col">{th ? 'ใบรับรอง / คีย์' : 'Cert / Key'}</th>
                  <th scope="col">{th ? 'ใช้ทำอะไร' : 'Purpose'}</th>
                  <th scope="col">{th ? 'เก็บไว้ที่ไหน' : 'Stored On'}</th>
                  <th scope="col">{th ? 'มาตรการป้องกัน' : 'Safeguard'}</th>
                </tr>
              </thead>
              <tbody>
                {KEY_MATRIX.map((row) => (
                  <tr key={row.item.en}>
                    <th scope="row">{pick(row.item, lang)}</th>
                    <td>{pick(row.purpose, lang)}</td>
                    <td>{pick(row.stored, lang)}</td>
                    <td>{pick(row.guard, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="stats-panel" style={{ marginBottom: 0 }}>
          <h2>{th ? '🎯 คู่มือตอบคำถาม Director of Technology (Executive Briefing)' : '🎯 Director of Technology Q&A Prep Sheet'}</h2>
          <p style={{ marginBottom: 12 }}>
            {th
              ? '6 คำถามเทคนิคยอดฮิตที่ผู้บริหารด้านเทคโนโลยีมักถาม พร้อมคำตอบจริงที่ตรงตามโค้ด 100%'
              : '6 high-signal architecture, PDPA, and reliability questions a Technology Director will likely ask — with crisp, code-verified answers.'}
          </p>
          <div className="sys-qa-list">
            {DIRECTOR_QA.map((item, i) => (
              <details key={item.q.en} className="sys-qa-item" open={i === 0}>
                <summary>{pick(item.q, lang)}</summary>
                <p>{pick(item.a, lang)}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
