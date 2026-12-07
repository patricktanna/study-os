# Owner statistics: disclosure review (not published)

Prepared 7 December 2026. The user approved preparing aggregate tracking and revised Thai/English disclosures for review. No new student consent prompt or tracking cookie is proposed. Existing AI consent remains unchanged. These drafts have not changed the public policy or activated new collection.

## Implemented boundaries

- Owner-only dashboard at `/stats`, API `/api/owner-stats`. Access is configured server-side through `STATS_OWNER_EMAILS`, using each authenticated account's database email. No account-list or individual activity API exists.
- Aggregate counts of app/homepage requests, HTTP 5xx, HTTP 4xx and response duration, grouped by hour, current programme, verified course code when available, and broad feature. Raw URLs, request content, notes, email addresses and IPs are not stored in statistics.
- Estimated distinct signed-in accounts via HyperLogLog registers (1,024 registers, approximately 3% typical error). Account ID is used in memory with a server-secret HMAC, then only register maxima are stored. Neither IDs nor their hashes are persisted in statistics. Register union deduplicates across hours/groups without a student activity table. Anonymous visitors are unmeasured; no fingerprint or tracking cookie.
- AI cost records remain free of user IDs. New optional dimension rows attach programme/course/feature labels to existing usage records only when measurement is active. The dashboard returns aggregated totals, not those records.
- Aggregate statistics retain at most 90 days (hourly cleanup); existing AI records retain the existing 90 days. No external analytics vendor or new data transfer.
- Server aggregate measurements are for reliability, capacity planning and cost control. Dashboard privacy is separate from whether the processing needs a notice/legal basis; these are proposed disclosures, not a legal determination.

## Draft replacement: English privacy section 3 operational records

Keep the existing sign-in cookie, server-log and IP descriptions. Replace the AI-cost bullet with:

“AI cost records: for each AI request, the time, model, task type and token counts. When available, we also record the programme, course and app feature involved so we can understand costs and improve the service. These cost records do not contain your name, email address, account ID or the content of your notes or answers.”

Add:

“Service performance: we keep aggregate hourly request counts, server and client error counts, and response times, grouped by programme, course and app feature where known. We estimate distinct signed-in visitors using combined statistical counters, without storing individual visitor identifiers or activity histories. We do not measure distinct anonymous visitors. These measurements do not use new cookies, advertising identifiers, device fingerprints, IP addresses or note contents. They are available only to authorised members of the team for finding faults, improving reliability and controlling service costs.”

Replace the categorical no-analytics sentence with:

“{app} has no advertising, third-party usage tracking or client crash-reporting tools. We use the first-party aggregate service measurements described above. We do not sell your information or collect payment details.”

Update the legitimate-interest description to include aggregate service measurements; retain the existing statutory citation only after owner/legal review. Add to retention:

“Aggregate service performance records: deleted after 90 days.”

Audit the remaining policy and store declarations for categorical “no analytics” statements before publishing. Do not describe these counters as identifying individual students, and do not promise zero re-identification risk solely because an administrative dashboard displays aggregates.

## ร่างภาษาไทยสำหรับส่วนข้อมูลการทำงานของบริการ

คงข้อความเดิมเกี่ยวกับคุกกี้เข้าสู่ระบบ บันทึกเซิร์ฟเวอร์ และ IP โดยเปลี่ยนหัวข้อค่าใช้จ่าย AI เป็น:

“บันทึกค่าใช้จ่าย AI: เวลาที่เรียกใช้ โมเดล ประเภทงาน และจำนวนโทเคนของแต่ละคำขอ หากมีข้อมูล เราจะบันทึกสาขา วิชา และฟีเจอร์ที่เกี่ยวข้องด้วย เพื่อทำความเข้าใจค่าใช้จ่ายและปรับปรุงบริการ บันทึกค่าใช้จ่ายนี้ไม่มีชื่อ อีเมล รหัสบัญชี หรือเนื้อหาโน้ตและคำตอบของคุณ”

เพิ่ม:

“ประสิทธิภาพของบริการ: เราเก็บจำนวนคำขอ จำนวนข้อผิดพลาดฝั่งเซิร์ฟเวอร์และฝั่งคำขอ และเวลาตอบสนองแบบรวมรายชั่วโมง โดยแยกตามสาขา วิชา และฟีเจอร์เมื่อมีข้อมูล เราประมาณจำนวนบัญชีที่เข้าสู่ระบบและเข้าใช้งานแบบไม่ซ้ำด้วยตัวนับทางสถิติที่รวมกัน โดยไม่เก็บรหัสผู้เข้าชมรายบุคคลหรือประวัติการใช้งานรายบุคคล เราไม่วัดจำนวนผู้เข้าชมที่ยังไม่เข้าสู่ระบบแบบไม่ซ้ำ การวัดนี้ไม่ใช้คุกกี้ใหม่ รหัสโฆษณา ลายนิ้วมืออุปกรณ์ IP หรือเนื้อหาโน้ต เฉพาะทีมงานที่ได้รับอนุญาตเท่านั้นที่ดูข้อมูลนี้ได้ เพื่อค้นหาและแก้ไขข้อผิดพลาด ปรับปรุงความเสถียร และควบคุมค่าใช้จ่ายของบริการ”

แทนข้อความที่ระบุว่าไม่มีเครื่องมือวิเคราะห์ทั้งหมดด้วย:

“{app} ไม่มีโฆษณา ไม่มีการติดตามการใช้งานโดยบุคคลภายนอก และไม่มีเครื่องมือรายงานการขัดข้องจากอุปกรณ์ผู้ใช้ เราใช้การวัดบริการแบบรวมที่จัดการเองตามที่อธิบายข้างต้น เราไม่ขายข้อมูลของคุณและไม่เก็บข้อมูลการชำระเงิน”

ปรับหัวข้อฐานกฎหมายให้ครอบคลุมการวัดบริการแบบรวม โดยให้เจ้าของหรือผู้ตรวจด้านกฎหมายทบทวนก่อนเผยแพร่ และเพิ่มระยะเวลาเก็บ:

“ข้อมูลประสิทธิภาพบริการแบบรวม: ลบหลัง 90 วัน”

## Draft advance notice

EN: “We plan to add aggregate service-performance measurements to help find faults and control costs. These include request/error counts, response times, estimated distinct signed-in visitors, and AI usage grouped by programme, course and feature. We will not add tracking cookies or store individual visitor histories, emails, IP addresses or note contents in these measurements. Aggregate records will be kept for up to 90 days. Existing AI consent is unchanged.”

TH: “เราวางแผนเพิ่มการวัดประสิทธิภาพบริการแบบรวม เพื่อช่วยค้นหาข้อผิดพลาดและควบคุมค่าใช้จ่าย ได้แก่ จำนวนคำขอและข้อผิดพลาด เวลาตอบสนอง จำนวนผู้เข้าใช้ที่เข้าสู่ระบบแบบไม่ซ้ำโดยประมาณ และการใช้ AI แยกตามสาขา วิชา และฟีเจอร์ เราจะไม่เพิ่มคุกกี้ติดตามหรือเก็บประวัติผู้เข้าชมรายบุคคล อีเมล IP หรือเนื้อหาโน้ตในการวัดนี้ ข้อมูลแบบรวมเก็บไม่เกิน 90 วัน ความยินยอมใช้ AI เดิมไม่เปลี่ยนแปลง”

## Activation process — pending review

The current published policy requires at least seven days' advance notice of a processing change. `client/src/legal/policy.ts` documents and tests that process. If an announcement were approved and published on 7 December Bangkok time, the earliest effective date would be 14 December; if published later, move the date accordingly. This is not a scheduled activation or an approved policy date.

After owner review: prepare `changes.th.md` / `changes.en.md`, set UPCOMING_CHANGE with actual announcement/effective dates, and deploy the announcement. On the effective date, update the full policy texts/history/hash, matching server notice version/hash and store privacy declarations where needed. Only then set `STATS_PRIVACY_VERSION` to that effective policy version and `STATS_COLLECTION=on`. Code also requires the active policy version to be later than 2026-12-07. Do not turn collection on merely because the owner dashboard is live.

## Complete file & store audit checklist (verified 7 December 2026)

When approved, update **all** of the following together so code, tests, legal pages and store declarations stay consistent:

1. **Step 1 — 7-day advance announcement (e.g. announce `2026-12-07` → effective `2026-12-14`):**
   - Create `client/src/legal/changes.en.md` and `client/src/legal/changes.th.md` using only `{app}` and `{version}` placeholders, matching heading/list structure across Thai & English (enforced by `server/test/legalPages.test.ts`).
   - Set `UPCOMING_CHANGE = { version: "<effective-date>", announced: "<announce-date>" }` in `client/src/legal/policy.ts`.
   - Deploy (`PolicyBanner.tsx` automatically shows the banner until the day before the effective date).
2. **Step 2 — Effective date policy update (on or after the announced effective date):**
   - `client/src/legal/privacy.en.md` & `privacy.th.md`:
     - **Section 2 — Technical information** (lines 68–72): update AI cost records bullet, add Service performance bullet, replace categorical "no analytics or tracking tools" line, update legal basis sentence.
     - **Section 6 — How long we keep it** (lines 152–153): keep the exact `"AI cost records: deleted after 90 days."` / `"บันทึกค่าใช้จ่าย AI: ถูกลบเมื่อครบ 90 วัน"` wording (checked by `legalPages.test.ts`), and add `"Aggregate service performance records: deleted after 90 days."` / `"ข้อมูลประสิทธิภาพบริการแบบรวม: ถูกลบเมื่อครบ 90 วัน"`.
     - **Section 9 — Keeping your information safe** (line 186): align `"and the app has no advertising or tracking code"` / `"และแอปไม่มีโค้ดโฆษณาหรือโค้ดติดตามการใช้งาน"` with Section 2 (e.g. `"no advertising or third-party tracking code"` / `"ไม่มีโค้ดโฆษณาหรือโค้ดติดตามการใช้งานจากบุคคลภายนอก"`).
   - `client/src/legal/delete-account.en.md` & `delete-account.th.md`:
     - **What stays for a while** (line 29): add a bullet noting aggregate service performance records (not linked to you, deleted after 90 days).
   - `server/src/retention.ts` + `server/test/legalPages.test.ts`: add `siteStatsDays: 90` to `RETENTION` and assert it against Section 6 + delete-account.
   - `client/src/legal/policy.ts` + `server/src/privacyNotice.ts`: append `{ version, announced, sha256 }` to `POLICY_HISTORY`, set `UPCOMING_CHANGE = null`, and sync `POLICY_VERSION` / `POLICY_SHA256` in `server/src/privacyNotice.ts`.
3. **Store privacy declarations (update alongside Step 2, after initial store reviews settle or as part of the next update):**
   - **Apple App Store Connect (`native/ios/store/APP_STORE.md` lines 258–265):**
     - `Diagnostics → Performance Data`: change from **No** to **Yes** (Purpose: Analytics, Not Linked to User, Tracking: No).
     - `Usage Data → Product Interaction`: add **Analytics** alongside App Functionality (or separate unlinked aggregate measurement if Apple's form permits).
   - **Google Play Console (`native/android/store/PLAY_CONSOLE.md` lines 460–472):**
     - `App info and performance → Other app performance data`: change from **No** to **Yes** (Collected, Not shared, Required, Purpose: Analytics).
     - `App activity → App interactions`: add **Analytics** alongside App functionality and Account management.
4. **Step 3 — Unlock live collection on `pat-mac-mini` (only AFTER Step 2 is deployed):**
   - `bash ~/termtrail/app/deploy/set-env.sh STATS_PRIVACY_VERSION` → `<effective-date>` (e.g. `2026-12-14`)
   - `bash ~/termtrail/app/deploy/set-env.sh STATS_COLLECTION` → `on`
   - Verify `/api/owner-stats` returns `collectionEnabled: true` and `site_stat_buckets` begins populating.

## Ready-to-use `changes.en.md` / `changes.th.md` drafts (validated for `parseLegal`)

### `client/src/legal/changes.en.md`

```markdown
# What changes on {version}

We are adding first-party aggregate service-performance measurements in {app} to help find faults, improve reliability and keep service costs under control.

- **Service performance:** hourly aggregate request counts, server and client error counts, and response times, grouped by programme, course and app feature where known, plus an estimated count of distinct signed-in visitors using combined statistical counters (without storing individual visitor identifiers or activity histories).
- **AI cost records:** when available, our existing unlinked AI cost records will also note the programme, course and app feature involved. They still contain no name, email address, account ID, notes or answers.
- **No tracking cookies or third-party analytics:** {app} still has no advertising, no third-party tracking tools and no new cookies. IP addresses and note contents are not stored in these measurements.
- **Retention:** aggregate service-performance records are deleted after 90 days. Existing AI consent is unchanged.
```

### `client/src/legal/changes.th.md`

```markdown
# สิ่งที่จะเปลี่ยนในวันที่ {version}

เรากำลังเพิ่มการวัดประสิทธิภาพบริการแบบรวมใน {app} เพื่อช่วยค้นหาข้อผิดพลาด ปรับปรุงความเสถียร และควบคุมค่าใช้จ่ายของบริการ

- **ประสิทธิภาพของบริการ:** เก็บจำนวนคำขอ จำนวนข้อผิดพลาดฝั่งเซิร์ฟเวอร์และฝั่งคำขอ และเวลาตอบสนองแบบรวมรายชั่วโมง แยกตามสาขา วิชา และฟีเจอร์เมื่อมีข้อมูล พร้อมประมาณจำนวนผู้เข้าใช้ที่เข้าสู่ระบบแบบไม่ซ้ำด้วยตัวนับทางสถิติที่รวมกัน (โดยไม่เก็บรหัสผู้เข้าชมรายบุคคลหรือประวัติการใช้งานรายบุคคล)
- **บันทึกค่าใช้จ่าย AI:** หากมีข้อมูล บันทึกค่าใช้จ่าย AI เดิมที่ไม่ผูกกับตัวคุณจะระบุสาขา วิชา และฟีเจอร์ที่เกี่ยวข้องด้วย โดยยังคงไม่มีชื่อ อีเมล รหัสบัญชี โน้ต หรือคำตอบของคุณ
- **ไม่มีคุกกี้ติดตามหรือเครื่องมือวิเคราะห์จากบุคคลภายนอก:** {app} ยังคงไม่มีโฆษณา ไม่มีเครื่องมือติดตามจากบุคคลภายนอก และไม่เพิ่มคุกกี้ใหม่ โดยไม่เก็บที่อยู่ IP หรือเนื้อหาโน้ตในการวัดนี้
- **ระยะเวลาเก็บ:** ข้อมูลประสิทธิภาพบริการแบบรวมจะถูกลบเมื่อครบ 90 วัน ความยินยอมเรื่องการใช้ AI เดิมไม่เปลี่ยนแปลง
```
