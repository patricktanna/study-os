# Termtrail ทำงานที่ไหน และอัปเดตอย่างไร

> **Termtrail ทำงานที่เครื่องเดียว: Mac mini ของเจ้าของ ในประเทศไทย** เข้าถึงจากอินเทอร์เน็ตผ่าน
> Cloudflare Tunnel ที่ https://termtrail.com เท่านั้น
>
> นโยบายความเป็นส่วนตัวบอกนักศึกษาว่า "เซิร์ฟเวอร์ของ Termtrail อยู่ในประเทศไทย" และ "รับการเชื่อมต่อผ่าน
> ช่องทางของ Cloudflare เท่านั้น" ห้าม deploy ที่อื่น (เช่น Fly.io สิงคโปร์ที่เคยใช้) ถ้าจะย้ายเครื่อง
> ต้องแก้นโยบายก่อน และประกาศในแอปล่วงหน้าอย่างน้อย 7 วัน (`client/src/legal/policy.ts`)

ไฟล์ `fly.toml` ถูกลบแล้ว (2026-12-03) และเซิร์ฟเวอร์เองก็กันไว้: ในโหมด production มันฟังเฉพาะ
`127.0.0.1` ของเครื่องตัวเอง ถ้าตั้ง `HOST` เป็นอย่างอื่นจะไม่ยอมเปิด (`server/src/transport.ts`)
ดังนั้น `Dockerfile` ใช้ได้แค่ลองรันแบบ production บนเครื่องตัวเองเท่านั้น เปิดให้คนนอกเข้าไม่ได้

## ทุกอย่างอยู่ใน `docs/DEPLOY_SUBPATH.md`

ไฟล์นั้นคือคู่มือจริงของเครื่อง Mac mini: ค่าที่ตั้งใน `~/termtrail/termtrail.env`, ที่อยู่ของโค้ด ข้อมูล
และ log, กฎของ tunnel, การอัปเดต, การลบบัญชีที่ขอทางอีเมล, การทำสำเนาข้อมูลให้นักศึกษา และ
**รายการที่ต้องทำก่อน deploy ครั้งแรกของงานความเป็นส่วนตัว**

## สรุปคำสั่งที่ใช้บ่อย (บน Mac mini)

| อยากทำอะไร | คำสั่ง |
|---|---|
| อัปเดตเป็นโค้ดล่าสุด | `bash ~/termtrail/app/deploy/update.sh` |
| เปลี่ยนค่าหนึ่งค่า (ไม่โชว์ค่าบนจอ) | `bash ~/termtrail/app/deploy/set-env.sh <ชื่อ>` |
| ดูว่าตั้งค่าอะไรไว้บ้าง (ชื่ออย่างเดียว ห้ามโชว์ค่า) | `grep -o '^[A-Z_]*=' ~/termtrail/termtrail.env` |
| เริ่มเซิร์ฟเวอร์ใหม่ | `launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail` |
| ดู log | `~/termtrail/logs/termtrail.out.log` และ `termtrail.err.log` |
| ลบบัญชีที่ขอทางอีเมล | ดู "Deleting an account asked for by email" ใน `DEPLOY_SUBPATH.md` |
| ทำสำเนาข้อมูลให้นักศึกษา | ดู "A copy of her data asked for by email" ใน `DEPLOY_SUBPATH.md` |

## สิ่งที่ต้องมีในไฟล์ตั้งค่า (ชื่อ ไม่ใช่ค่า)

`NODE_ENV=production`, `HOST=127.0.0.1` (หรือไม่ใส่ก็ได้ เพราะ production ใช้ 127.0.0.1 เอง), `PORT`,
`APP_URL=https://termtrail.com`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`DB_PATH`, `UPLOAD_DIR`, `LOG_DIR`, `DEEPSEEK_API_KEY`, `VAPID_SUBJECT=mailto:hello@termtrail.com`
ดูความหมายของแต่ละตัวใน `.env.example`

## สำรองข้อมูล

เซิร์ฟเวอร์สำรองฐานข้อมูลเองทุกวันไว้ที่ `~/termtrail-data/backups/` และลบทุกไฟล์ในโฟลเดอร์นั้นที่อายุครบ
14 วัน (ไม่ว่าชื่ออะไร) ห้ามเก็บสำเนาไว้ที่อื่น (Time Machine, เครื่องอื่น) เพราะนโยบายสัญญาว่าข้อมูลสำรอง
ถูกลบภายใน 14 วัน
