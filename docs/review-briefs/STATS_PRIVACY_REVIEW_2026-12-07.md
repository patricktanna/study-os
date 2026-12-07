# Owner statistics, error triage & missing-course prioritization: disclosure review (not published)

Prepared 7 December 2026 (updated with sitewide error hotspots, missing-course/content gap signals, zero-result course searches, and sanitized 5xx server error logs). No new student consent prompt or tracking cookie is proposed. Existing AI consent remains unchanged. These drafts have not changed the public policy or activated new collection.

## Implemented boundaries

- **Owner-only dashboard:** `/stats` (API `/api/owner-stats`), gated server-side by `STATS_OWNER_EMAILS` exact-email allowlist. No account-list or individual-student activity API exists.
- **Aggregate service performance (`site_stat_buckets`):** hourly counts of app/homepage requests, HTTP 5xx, HTTP 4xx, response duration, and HyperLogLog (1,024 registers, ~3% error) estimated distinct signed-in accounts, grouped by programme, verified course code, and broad feature. Account ID is HMAC-hashed in memory only; neither IDs nor hashes are persisted. Anonymous visitors are unmeasured.
- **Sitewide error hotspots (`site_stat_errors`):** hourly aggregate counts and HLL affected-account estimates for HTTP 4xx/5xx responses grouped by HTTP method, parameterized route template (e.g. `/api/study-notes/:code` — never raw IDs, query strings or user input), status code, machine error code (`INTERNAL_ERROR`, `NOT_FOUND`, etc. — never free-text messages), programme, course, and feature.
- **Missing course & content data (`site_stat_gaps`):** hourly aggregate counts and HLL affected-account estimates when a request returns empty/missing course content or curriculum data (missing lecture recordings/summaries, RU On-Demand videos, official study notes, lecture quizzes, course mocks, retake schedules, exam schedules, term offerings, or unverified curricula), grouped by gap kind, route template, programme, course, and feature.
- **Zero-result course-catalogue searches (`site_stat_search_misses`):** debounced aggregate counts and HLL affected-account estimates of what students searched for in public course-catalogue pickers (`This term courses`, `Passed courses`, `Official study notes`) when 0 matching courses were returned, grouped by picker surface, sanitized search term (emails, URLs and 9+ digit numbers rejected; RU course codes normalized; max 48 chars), and programme. **Personal note, transcript, and lecture-annotation searches are never collected or stored.** While `STATS_COLLECTION=off`, `/api/auth/config` returns `statsSignals: false` and the client sends zero search-miss requests.
- **Sanitized structured 5xx server logs (`[StudyOS][API_ERROR]`):** single-line JSON entries written to `termtrail.err.log` (automatically rotated and deleted after 90 days by `logRetention.ts`) with a random 8-hex correlation ID (`X-Request-Id`), method, normalized route template, status, machine error code, sanitized top 3 stack frames, and duration. No user ID, email, IP, cookie, query string or request body. Programme/course are only included when `statsEnabled()` is active.
- **AI cost dimensions (`ai_stat_dimensions`):** optional coarse `(programme, course, feature)` labels linked to existing unlinked `ai_usage` rows only when measurement is active.
- **App and browser crash reports (`site_stat_crashes`):** first-party aggregate hourly counts and HLL affected-account estimates of React ErrorBoundary crashes, uncaught window errors, and unhandled promise rejections, storing only crash kind, normalized screen path, error class name, sanitized bundle/component location, coarse platform (`ios`/`android`/`web`), and programme — zero third-party SDKs, zero device IDs, zero user IDs, zero student content. Sanitized `[StudyOS][CLIENT_CRASH]` lines are also written to `termtrail.err.log` (90-day rotation). While `STATS_COLLECTION=off`, `/api/auth/config` returns `statsSignals: false` and the client sends zero crash requests.
- **Retention:** all aggregate measurement tables (`site_stat_buckets`, `site_stat_errors`, `site_stat_gaps`, `site_stat_search_misses`, `site_stat_crashes`), `ai_usage`, and server logs are automatically deleted after **90 days**.

---

## Draft updates: English privacy policy (`client/src/legal/privacy.en.md`)

### 1. Section 2 — Technical information (lines 66–72)

Update the **Server logs** bullet to note sanitized 5xx API error lines (optional minor clarification, consistent with existing wording):

> - Server logs: each step of a sign-in writes one line with the time, the kind of device (for example "Android") and what happened; each report about an AI result writes one line with the time only; each message from Apple about Sign in with Apple can write a line with at most the time, the kind of message and what we did; and a server error (HTTP 5xx) writes one structured diagnostic line with the time, a random request code, the general route pattern, the error type and code location. The lines have no name, email address, account ID or internet address. Other error messages are written to the logs too, and now and then one can include part of what was being saved or read.

Replace the **AI cost records** bullet (line 68) with:

> - AI cost records: for each AI request, the time, the AI model, the kind of task and its size. When available, we also record the programme, course and app feature involved so we can understand costs and improve the service. These records contain no name, email address, account ID, notes or answers.

Add two bullets immediately after **AI cost records**:

> - Service performance, errors and missing course data: we keep aggregate hourly counts of requests, HTTP 4xx and 5xx errors (by general route pattern and machine error code, never raw request text), response times, and requests where course summaries, recordings, quizzes, mock exams, schedules or curriculum data were missing or empty, grouped by programme, course and app feature where known. We estimate how many distinct signed-in accounts were affected using combined statistical counters, without storing individual visitor identifiers or activity histories. We do not measure distinct anonymous visitors.
> - Zero-result course searches: when you search in a public course picker (this term's courses, passed courses or official study notes) and get no matching course, we keep an aggregate count of the course code or search term and your programme (plus an estimated count of distinct signed-in accounts using the same combined statistical counters) so we can see which courses students cannot find and add them. Emails, web addresses and long numbers are stripped before anything is stored, and no account ID is kept. Searches inside your own notes, imported transcripts or lecture annotations are never stored.

Replace the categorical no-analytics paragraph (line 70) with:

> {app} has no advertising, no third-party analytics or tracking tools and no client crash-reporting tools. We use only the first-party aggregate service measurements described above, with no new cookies, advertising identifiers, device fingerprints, IP addresses or note contents. They are available only to authorised members of our team to fix bugs, add missing course data, improve reliability and control service costs. We do not sell your information, and we do not collect payment details.

Update the **Legal basis** paragraph (line 72) to:

> Legal basis: the sign-in cookie is needed to give you the service (section 24(3)). Server logs, internet addresses, AI cost records, aggregate service performance and error measurements, missing-course signals and aggregate zero-result course searches serve our legitimate interest in keeping the service safe, reliable and complete, and its costs under control (section 24(5)).

### 2. Section 6 — How long we keep it (lines 152–153)

Keep the exact existing lines (`Server logs: deleted after 90 days.` and `AI cost records: deleted after 90 days.`), and add directly below them:

> - Aggregate service performance, error hotspot, missing-course and zero-result course search records: deleted after 90 days.

### 3. Section 9 — Keeping your information safe (line 186)

Replace line 186 with:

> - Fonts come from our own server, and the app has no advertising or third-party tracking code.

---

## ร่างฉบับปรับปรุง: นโยบายความเป็นส่วนตัวภาษาไทย (`client/src/legal/privacy.th.md`)

### 1. ข้อ 2 — ข้อมูลทางเทคนิค (บรรทัด 66–72)

ปรับหัวข้อ **บันทึกการทำงานของเซิร์ฟเวอร์**:

> - บันทึกการทำงานของเซิร์ฟเวอร์: การเข้าสู่ระบบแต่ละขั้นเขียนหนึ่งบรรทัด มีเวลา ประเภทอุปกรณ์ (เช่น "Android") และผลที่เกิดขึ้น การส่งรายงานเกี่ยวกับผลลัพธ์ AI แต่ละครั้งเขียนหนึ่งบรรทัดที่มีแค่เวลา การแจ้งจาก Apple เรื่องการเข้าสู่ระบบด้วย Apple แต่ละครั้งอาจเขียนบรรทัดที่มีอย่างมากแค่เวลา ประเภทของการแจ้ง และสิ่งที่เราทำ และเมื่อเกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์ (HTTP 5xx) ระบบจะเขียนบรรทัดวินิจฉัยหนึ่งบรรทัดที่มีเวลา รหัสคำขอแบบสุ่ม รูปแบบเส้นทางทั่วไป ประเภทข้อผิดพลาด และตำแหน่งในโค้ด บรรทัดเหล่านี้ไม่มีชื่อ อีเมล รหัสบัญชี หรือที่อยู่อินเทอร์เน็ตของคุณ ข้อความแจ้งข้อผิดพลาดอื่นก็ถูกเขียนลงบันทึกด้วย และบางครั้งอาจมีบางส่วนของสิ่งที่กำลังบันทึกหรืออ่านอยู่

แทนหัวข้อ **บันทึกค่าใช้จ่าย AI** (บรรทัด 68) ด้วย:

> - บันทึกค่าใช้จ่าย AI: ทุกครั้งที่ใช้ AI เราบันทึกเวลา รุ่นของ AI ประเภทงาน และขนาดงาน หากมีข้อมูล เราจะบันทึกสาขา วิชา และฟีเจอร์ที่เกี่ยวข้องด้วย เพื่อทำความเข้าใจค่าใช้จ่ายและปรับปรุงบริการ บันทึกนี้ไม่มีชื่อ อีเมล รหัสบัญชี โน้ต หรือคำตอบของคุณ

เพิ่มสองหัวข้อต่อจาก **บันทึกค่าใช้จ่าย AI**:

> - ประสิทธิภาพของบริการ ข้อผิดพลาด และข้อมูลวิชาที่ยังขาด: เราเก็บจำนวนคำขอแบบรวมรายชั่วโมง จำนวนข้อผิดพลาด HTTP 4xx และ 5xx (แยกตามรูปแบบเส้นทางทั่วไปและรหัสข้อผิดพลาดของระบบ ไม่เก็บข้อความคำขอของคุณ) เวลาตอบสนอง และคำขอที่ยังไม่พบข้อมูลสรุปคำบรรยาย วิดีโอ แบบทดสอบ ข้อสอบจำลอง ตารางสอบ หรือหลักสูตร แยกตามสาขา วิชา และฟีเจอร์เมื่อมีข้อมูล เราประมาณจำนวนบัญชีที่เข้าสู่ระบบและได้รับผลกระทบแบบไม่ซ้ำด้วยตัวนับทางสถิติที่รวมกัน โดยไม่เก็บรหัสผู้เข้าชมรายบุคคลหรือประวัติการใช้งานรายบุคคล เราไม่วัดจำนวนผู้เข้าชมที่ยังไม่เข้าสู่ระบบแบบไม่ซ้ำ
> - การค้นหารายวิชาที่ไม่พบผลลัพธ์: เมื่อคุณค้นหาในช่องเลือกวิชาสาธารณะ (วิชาที่เรียนภาคนี้ วิชาที่ผ่านแล้ว หรือสรุปจากเอกสาร) แล้วไม่พบวิชาที่ตรงกัน เราเก็บยอดรวมของรหัสวิชาหรือคำค้นนั้นพร้อมสาขาของคุณ (และจำนวนบัญชีที่เข้าสู่ระบบแบบไม่ซ้ำโดยประมาณด้วยตัวนับทางสถิติที่รวมกัน) เพื่อดูว่านักศึกษาหาววิชาใดไม่พบและนำมาเพิ่มให้ ระบบตัดอีเมล ที่อยู่เว็บ และตัวเลขยาวออกก่อนเก็บ และไม่เก็บรหัสบัญชีของคุณ การค้นหาในโน้ตของคุณเอง คำบรรยายที่นำเข้า หรือโน้ตประกอบคำบรรยายจะไม่ถูกเก็บไว้เลย

แทนย่อหน้า "ไม่มีเครื่องมือวิเคราะห์" (บรรทัด 70) ด้วย:

> {app} ไม่มีโฆษณา ไม่มีเครื่องมือวิเคราะห์หรือติดตามการใช้งานจากบุคคลภายนอก และไม่มีเครื่องมือรายงานเมื่อแอปขัดข้องจากอุปกรณ์ผู้ใช้ เราใช้เฉพาะการวัดบริการแบบรวมที่จัดการเองตามที่อธิบายข้างต้น โดยไม่เพิ่มคุกกี้ใหม่ รหัสโฆษณา ลายนิ้วมืออุปกรณ์ ที่อยู่ IP หรือเนื้อหาโน้ต เฉพาะทีมงานที่ได้รับอนุญาตเท่านั้นที่ดูข้อมูลนี้ได้ เพื่อแก้ไขข้อผิดพลาด เพิ่มข้อมูลวิชาที่ยังขาด ปรับปรุงความเสถียร และควบคุมค่าใช้จ่ายของบริการ เราไม่ขายข้อมูลของคุณ และไม่เก็บข้อมูลการชำระเงิน

ปรับย่อหน้า **ฐานทางกฎหมาย** (บรรทัด 72) เป็น:

> ฐานทางกฎหมาย: คุกกี้เข้าสู่ระบบจำเป็นเพื่อให้บริการ (มาตรา 24(3)) บันทึกการทำงานของเซิร์ฟเวอร์ ที่อยู่อินเทอร์เน็ต บันทึกค่าใช้จ่าย AI การวัดประสิทธิภาพและข้อผิดพลาดแบบรวม สัญญาณข้อมูลวิชาที่ยังขาด และยอดรวมการค้นหารายวิชาที่ไม่พบผลลัพธ์ ใช้เพื่อประโยชน์โดยชอบด้วยกฎหมายของเรา ในการดูแลให้บริการปลอดภัย เสถียร ครบถ้วน และควบคุมค่าใช้จ่ายได้ (มาตรา 24(5))

### 2. ข้อ 6 — เราเก็บข้อมูลไว้นานแค่ไหน (บรรทัด 152–153)

คงบรรทัดเดิม (`บันทึกการทำงานของเซิร์ฟเวอร์: ถูกลบเมื่อครบ 90 วัน` และ `บันทึกค่าใช้จ่าย AI: ถูกลบเมื่อครบ 90 วัน`) และเพิ่มต่อท้าย:

> - ข้อมูลประสิทธิภาพบริการแบบรวม จุดเกิดข้อผิดพลาด ข้อมูลวิชาที่ยังขาด และยอดรวมการค้นหารายวิชาที่ไม่พบผลลัพธ์: ถูกลบเมื่อครบ 90 วัน

### 3. ข้อ 9 — การดูแลข้อมูลของคุณให้ปลอดภัย (บรรทัด 186)

แทนบรรทัด 186 ด้วย:

> - แบบอักษรโหลดจากเซิร์ฟเวอร์ของเราเอง และแอปไม่มีโค้ดโฆษณาหรือโค้ดติดตามการใช้งานจากบุคคลภายนอก

---

## Draft updates: Delete-account page (`client/src/legal/delete-account.en.md` & `.th.md`)

Under **What stays for a while** (right after the AI cost records bullet, line 29):

- **EN:**
  > - Aggregate service performance, error hotspot, missing-course and zero-result course search records, which are not linked to you, are deleted after 90 days.
- **TH:**
  > - ข้อมูลประสิทธิภาพบริการแบบรวม จุดเกิดข้อผิดพลาด ข้อมูลวิชาที่ยังขาด และยอดรวมการค้นหารายวิชาที่ไม่พบผลลัพธ์ ซึ่งไม่ผูกกับคุณ ถูกลบเมื่อครบ 90 วัน

---

## Ready-to-publish 7-day advance notice (`changes.en.md` & `changes.th.md`, validated for `parseLegal`)

### `client/src/legal/changes.en.md`

```markdown
# What changes on {version}

We are adding first-party aggregate service-performance, bug-triage and missing-course measurements in {app} so we can fix errors faster, add missing courses and summaries, and keep service costs under control.

- **Service performance and error hotspots:** hourly aggregate counts of requests, HTTP 4xx and 5xx errors (by general route pattern and machine error code, never raw request text), response times, and estimated counts of distinct signed-in accounts using combined statistical counters (without storing individual visitor identifiers or activity histories).
- **Missing course data:** aggregate counts of requests where course summaries, recordings, quizzes, mock exams, schedules or curricula were missing or empty, grouped by programme, course and app feature.
- **Zero-result course searches:** when a search in a public course picker (this term's courses, passed courses or official study notes) returns no match, we keep an aggregate count of the course code or search term and programme (with emails, web addresses and long numbers stripped, and no account ID). Searches in your own notes, imported transcripts or annotations are never stored.
- **AI cost records:** when available, our existing unlinked AI cost records will also note the programme, course and app feature involved. They still contain no name, email address, account ID, notes or answers.
- **No tracking cookies or third-party analytics:** {app} still has no advertising, no third-party tracking tools and no new cookies. All aggregate measurement records are deleted after 90 days, and existing AI consent is unchanged.
```

### `client/src/legal/changes.th.md`

```markdown
# สิ่งที่จะเปลี่ยนในวันที่ {version}

เรากำลังเพิ่มการวัดประสิทธิภาพบริการ จุดเกิดข้อผิดพลาด และข้อมูลวิชาที่ยังขาดแบบรวมใน {app} เพื่อช่วยให้แก้ไขบั๊กได้เร็วขึ้น เพิ่มข้อมูลวิชาและสรุปที่ยังขาด และควบคุมค่าใช้จ่ายของบริการ

- **ประสิทธิภาพของบริการและจุดเกิดข้อผิดพลาด:** เก็บจำนวนคำขอ จำนวนข้อผิดพลาด HTTP 4xx และ 5xx (ตามรูปแบบเส้นทางทั่วไปและรหัสข้อผิดพลาดของระบบ ไม่เก็บข้อความคำขอ) เวลาตอบสนอง และจำนวนบัญชีที่เข้าสู่ระบบแบบไม่ซ้ำโดยประมาณด้วยตัวนับทางสถิติที่รวมกัน (โดยไม่เก็บรหัสผู้เข้าชมรายบุคคลหรือประวัติการใช้งานรายบุคคล)
- **ข้อมูลวิชาที่ยังขาด:** เก็บยอดรวมของคำขอที่ยังไม่พบสรุปคำบรรยาย วิดีโอ แบบทดสอบ ข้อสอบจำลอง ตารางสอบ หรือหลักสูตร แยกตามสาขา วิชา และฟีเจอร์
- **การค้นหารายวิชาที่ไม่พบผลลัพธ์:** เมื่อค้นหาในช่องเลือกวิชาสาธารณะ (วิชาที่เรียนภาคนี้ วิชาที่ผ่านแล้ว หรือสรุปจากเอกสาร) แล้วไม่พบผลลัพธ์ เราเก็บยอดรวมของรหัสวิชาหรือคำค้นนั้นพร้อมสาขา (โดยตัดอีเมล ที่อยู่เว็บ และตัวเลขยาวออก และไม่เก็บรหัสบัญชี) การค้นหาในโน้ตของคุณเอง คำบรรยายที่นำเข้า หรือโน้ตประกอบคำบรรยายจะไม่ถูกเก็บเลย
- **บันทึกค่าใช้จ่าย AI:** หากมีข้อมูล บันทึกค่าใช้จ่าย AI เดิมที่ไม่ผูกกับตัวคุณจะระบุสาขา วิชา และฟีเจอร์ที่เกี่ยวข้องด้วย โดยยังคงไม่มีชื่อ อีเมล รหัสบัญชี โน้ต หรือคำตอบของคุณ
- **ไม่มีคุกกี้ติดตามหรือเครื่องมือวิเคราะห์จากบุคคลภายนอก:** {app} ยังคงไม่มีโฆษณา ไม่มีเครื่องมือติดตามจากบุคคลภายนอก และไม่เพิ่มคุกกี้ใหม่ ข้อมูลแบบรวมทั้งหมดถูกลบเมื่อครบ 90 วัน และความยินยอมเรื่องการใช้ AI เดิมไม่เปลี่ยนแปลง
```

---

## Store privacy declaration updates (required before enabling `STATS_COLLECTION=on`)

### Apple App Store Connect → App Privacy (`native/ios/store/APP_STORE.md`, lines 252–265) — **PUBLISHED 7 December 2026**

| Data type | Previous answer | Published answer (7 Dec 2026) |
|---|---|---|
| **Usage Data → Product Interaction** | Yes · App Functionality · Linked · No tracking | **Yes** · Purposes: **App Functionality, Analytics** · Linked: **Yes** · Tracking: **No** |
| **Diagnostics → Performance Data** | No | **Yes** · Purpose: **Analytics** · Linked: **No** · Tracking: **No** |
| **Diagnostics → Crash Data** | No | **Yes** · Purposes: **App Functionality, Analytics** · Linked: **No** · Tracking: **No** |
| **Search History** | Yes · App Functionality · Linked · No tracking | **Yes** · Purposes: **App Functionality, Analytics** · Linked: **Yes** · Tracking: **No** |

### Google Play Console → Data safety (`native/android/store/PLAY_CONSOLE.md`, lines 458–473) — **Pending Play developer verification**

| Data type | Planned answer when Termtrail is created in Play Console |
|---|---|
| **App activity → App interactions** | Yes · Collected · Not shared · Not ephemeral · Required · Purposes: **App functionality, Account management, Analytics** |
| **App activity → In-app search history** | Yes · Collected · Not shared · Not ephemeral · Optional · Purposes: **App functionality, Analytics** (zero-result public course searches kept up to 90 days; personal note/annotation searches remain unstored) |
| **App info and performance → Crash logs** | **Yes** · Collected · Not shared · Not ephemeral · Required · Purposes: **App functionality, Analytics** (first-party aggregate client/app crash reports, 90-day retention, no third-party SDK) |
| **App info and performance → Other app performance data** | **Yes** · Collected · Not shared · Not ephemeral · Required · Purpose: **Analytics** (hourly aggregate server latency, error hotspots & missing-course signals; 90-day retention) |

---

## Activation sequence (2 steps, compliant with 7-day notice rule)

1. **Step 1 — Publish 7-day advance notice (safe while iOS/Android initial reviews are in flight):**
   - Create `client/src/legal/changes.en.md` and `client/src/legal/changes.th.md` from the validated drafts above.
   - Set `UPCOMING_CHANGE = { version: "2026-12-14", announced: "2026-12-07" }` in `client/src/legal/policy.ts` (adjust dates if published later).
   - Deploy (`PolicyBanner.tsx` shows the in-app announcement banner for 7 days; `STATS_COLLECTION` stays `off` and `POLICY_VERSION` stays `2026-12-07`).
2. **Step 2 — Effective date activation (on or after the announced effective date, once store declarations are updated):**
   - Apply the Thai & English edits above to `privacy.en.md`, `privacy.th.md`, `delete-account.en.md`, `delete-account.th.md`.
   - Add `siteStatsDays: 90` to `server/src/retention.ts` and assert it in `server/test/legalPages.test.ts`.
   - Append `{ version, announced, sha256 }` to `POLICY_HISTORY`, set `UPCOMING_CHANGE = null` in `client/src/legal/policy.ts`, and sync `POLICY_VERSION` / `POLICY_SHA256` in `server/src/privacyNotice.ts`.
   - Update App Store Connect **App Privacy** and Google Play Console **Data safety** per the tables above (plus `native/ios/store/APP_STORE.md` & `native/android/store/PLAY_CONSOLE.md`).
   - Deploy, then run on `pat-mac-mini`:
     - `bash ~/termtrail/app/deploy/set-env.sh STATS_PRIVACY_VERSION` → `<effective-date>` (e.g. `2026-12-14`)
     - `bash ~/termtrail/app/deploy/set-env.sh STATS_COLLECTION` → `on`
