/**
 * Private Thai UX walkthrough & media showcase for Spot ("พีนัท"), strictly restricted
 * by signed-in account email (`amsima809@gmail.com` + owner `patrick.tanna@gmail.com` by default).
 *
 * All guide prose and every PNG/MP4 media file live on the server behind `requireAuth` +
 * `noticeGate()` and an explicit email allowlist — nothing is placed in `client/public/`
 * or `client/dist/`, so unauthenticated visitors or other signed-in users cannot inspect
 * either the text or the media.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router, type NextFunction, type Request, type Response } from "express";

const DEFAULT_SPOT_GUIDE_EMAILS = "amsima809@gmail.com,patrick.tanna@gmail.com";

const DEFAULT_MEDIA_DIR = fileURLToPath(new URL("../data/spot-guide-media", import.meta.url));

const MEDIA_MIME = new Map<string, string>([
  ["clip_1_doghouse_run_out.mp4", "video/mp4"],
  ["clip_2_schedule_todo_jump.mp4", "video/mp4"],
  ["clip_3_library_sleep_annotate.mp4", "video/mp4"],
  ["clip_4_treasure_holoball.mp4", "video/mp4"],
  ["clip_5_quiz_and_points.mp4", "video/mp4"],
  ["clip_6_feed_treat_ceremony.mp4", "video/mp4"],
  ["shot_01_pouch_overview.png", "image/png"],
  ["shot_02_locked_mystery.png", "image/png"],
  ["shot_03_unlocked_costumes.png", "image/png"],
  ["shot_04_closeup_treat_call.png", "image/png"],
  ["shot_05_doghouse_levels.png", "image/png"],
  ["shot_06_settings_mansion.png", "image/png"],
  ["shot_07_treasure_holoball.png", "image/png"],
  ["mobile_clip_1_doghouse_run_out.mp4", "video/mp4"],
  ["mobile_clip_2_schedule_todo_jump.mp4", "video/mp4"],
  ["mobile_clip_3_library_sleep_annotate.mp4", "video/mp4"],
  ["mobile_clip_4_treasure_holoball.mp4", "video/mp4"],
  ["mobile_clip_5_quiz_and_points.mp4", "video/mp4"],
  ["mobile_clip_6_feed_treat_ceremony.mp4", "video/mp4"],
  ["mobile_shot_01_pouch_overview.png", "image/png"],
  ["mobile_shot_02_locked_mystery.png", "image/png"],
  ["mobile_shot_03_doghouse_levels.png", "image/png"],
  ["mobile_shot_04_settings_mansion.png", "image/png"],
  ["mobile_shot_05_treasure_holoball.png", "image/png"],
]);

function allowedSet(raw?: string): Set<string> {
  const src = raw ?? process.env.SPOT_GUIDE_EMAILS ?? DEFAULT_SPOT_GUIDE_EMAILS;
  return new Set(
    src
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

const GUIDE_CONTENT = {
  title: "ทำความรู้จักกับ “น้องพีนัท” (Spot) เพื่อนซี้คู่ใจวัยเรียนใน Termtrail",
  subtitle: "คู่มือฉบับเข้าใจง่าย เน้นประสบการณ์ใช้งานจริงของนักศึกษา (เฉพาะผู้ได้รับอนุญาต)",
  badge: "ส่งตรงสำหรับ Amsima",
  intro:
    "“พีนัท” (Spot) คือน้องหมาหุ่นยนต์ผู้ช่วยประจำแอป Termtrail ที่ไม่ได้มีไว้แค่วิ่งเล่นน่ารักๆ บนหน้าจอ แต่ถูกออกแบบให้เป็น “เพื่อนร่วมอ่านหนังสือ” (Study Buddy) ที่คอยให้กำลังใจ สร้างนิสัยการเรียนสม่ำเสมอแบบไม่กดดัน และชวนให้ลองใช้เครื่องมือช่วยเรียนสำคัญในแอปจนคล่อง",
  namingTip:
    "ตั้งชื่อน้องเองได้ด้วย! ในภาษาไทยน้องชื่อ “พีนัท” (หรือ Spot ในภาษาอังกฤษ) และสามารถเปลี่ยนชื่อเฉพาะตัวได้ในหัวข้อด้านบนสุดของกระเป๋าขนม หรือใน ตั้งค่า → บ้านของน้อง → เปลี่ยนชื่อน้อง",
  sections: [
    {
      id: "interact",
      title: "1. โต้ตอบและเล่นกับพีนัทในชีวิตประจำวันได้อย่างไร?",
      lead: "พีนัทอยู่กับเราได้แทบทุกหน้าในแอป — ทั้งตอนเช็กตารางเรียน ติ๊กรายการต้องทำ อ่านโน้ตในคลัง หรือฝึกทำควิซ หลังวิ่งทักทายสั้นๆ ราว 4–5 วินาที น้องจะปรับเข้าสู่ “โหมดเพื่อนเรียนแสนสงบ” (นั่งเอียงคอ เกาหู หรือขดตัวงีบ) เพื่อไม่รบกวนสมาธิ",
      bullets: [
        "แตะสั้นๆ ที่ตัวน้อง (หรือปุ่ม แต้ม มุมขวาบน): เปิดกระเป๋าขนมและรางวัล",
        "แตะค้างสั้นๆ / ลูบเบาๆ: น้องจะดีใจและส่งหัวใจลอยฟุ้งให้กำลังใจ",
        "แตะหรือคลิกค้างแล้วลาก: อุ้มน้องย้ายไปวางมุมไหนของหน้าจอก็ได้ (มีเคล็ดลับบอกใต้ปุ่ม ให้พักรอบนี้ ด้วย)",
        "ต้องการหน้าจอเงียบสนิท: กด ให้พักรอบนี้ หรือ ปิดน้อง (น้องจะวิ่งกลับเข้าบ้านในหน้า ตั้งค่า และแตะบ้านเพื่อปล่อยออกมาเล่นใหม่ได้เสมอ)",
      ],
      clips: [
        {
          file: "clip_1_doghouse_run_out.mp4",
          mobileFile: "mobile_clip_1_doghouse_run_out.mp4",
          title: "วิ่งพุ่งออกจากคฤหาสน์มาทักทาย",
          caption: "แตะบ้านหมาในหน้า ตั้งค่า แล้วพีนัทจะโผล่หน้าจากชั้นบนก่อนพุ่งทะยานออกจากประตูหน้ามาวิ่งเล่นทั่วจอ",
        },
        {
          file: "clip_2_schedule_todo_jump.mp4",
          mobileFile: "mobile_clip_2_schedule_todo_jump.mp4",
          title: "กระโดดวิ่งเล่นข้างๆ ตอนเช็กตารางเรียน & สิ่งที่ต้องทำ",
          caption: "เปิดดู วิชาของฉัน เช็กห้องเรียนกับเวลา และสลับมาตรวจเช็ก สิ่งที่ต้องทำ พีนัทจะเดินสำรวจและกระโดดเกาะบนการ์ดเป็นเพื่อนตลอดเวลา",
        },
        {
          file: "clip_3_library_sleep_annotate.mp4",
          mobileFile: "mobile_clip_3_library_sleep_annotate.mp4",
          title: "ขดตัวนอนหลับปุ๋ยระหว่างอ่านและแก้ไขโน้ต",
          caption: "เวลาเปิด โน้ตเลกเชอร์ / โน้ตของฉัน เพื่อทบทวนหรือเพิ่มหมายเหตุ พีนัทจะขดตัวนอนหลับ (zzz) เงียบๆ ข้างโต๊ะอ่านหนังสือ",
        },
        {
          file: "clip_4_treasure_holoball.mp4",
          mobileFile: "mobile_clip_4_treasure_holoball.mp4",
          title: "ตามล่าลูกบอลโฮโลแกรมลับ & เก็บของตกบนจอ",
          caption: "เจอลูกบอลโฮโลแกรมซ่อนอยู่ในสรุปคำบรรยาย พร้อมน็อต/คราบน้ำหล่อเย็นบนพื้น แตะเก็บแล้วโยนให้พีนัทกระโดดรับโบนัสแต้มทันที",
        },
      ],
    },
    {
      id: "points",
      title: "2. “แต้มเรียนสะสม” หาได้จากไหน และปลดล็อกอะไรได้บ้าง?",
      lead: "แต้มเรียนสะสมคือรางวัลตอบแทนความตั้งใจในทุกก้าวของการเรียนจริง ยิ่งใช้เครื่องมือใน Termtrail เตรียมสอบ แต้มก็ยิ่งเพิ่มขึ้นอัตโนมัติ (ไม่มีระบบหักคะแนนหรือบทลงโทษ)",
      pointsRows: [
        { activity: "เริ่มต้นใช้งาน: เพิ่มวิชาเรียน (+10) · สร้างแผนอ่าน (+25) · จด/ขีดเขียนครั้งแรก (+5) · ผ่านควิซแรก (+10)", reward: "สูงสุด +50 แต้ม ช่วงเริ่มต้น" },
        { activity: "เปิดอ่านสรุปคำบรรยาย (เนื้อหา → โน้ตเลกเชอร์ → การบรรยาย)", reward: "+8 แต้ม / คาบ (สูงสุด 3 คาบ/วัน)" },
        { activity: "ทำควิซคำบรรยายผ่าน 70% ขึ้นไป (ฝึกทำ → ทดสอบ → จากคำบรรยาย)", reward: "+20 แต้ม / คาบ" },
        { activity: "ติ๊กงานในแผนอ่านว่าทำเสร็จแล้ว (แผนอ่าน)", reward: "+5 แต้ม / ข้อ (สูงสุด 6 ข้อ/วัน)" },
        { activity: "ขีดเขียนหรือไฮไลต์โน้ต", reward: "+3 แต้ม / ครั้ง (สูงสุด 3 ครั้ง/วัน)" },
        { activity: "ทำข้อสอบจำลองจนจบชุด (ฝึกทำ → ข้อสอบจำลอง)", reward: "+80 แต้ม (ได้ 60%+ เป็น +100 แต้ม)" },
        { activity: "สตรีครายสัปดาห์: เรียนอย่างน้อย 3 วันในสัปดาห์เดียวกัน", reward: "โบนัส +30 แต้ม + ตัวคูณสตรีคสูงสุด ×1.5" },
        { activity: "โบนัสพร้อมสอบล่วงหน้า: ผ่านควิซครึ่งหนึ่งของวิชาที่ลงก่อนสอบ 2 สัปดาห์ / 1 สัปดาห์", reward: "+150 แต้ม + ข้าวเหนียวมะม่วงไบต์ฟรี / +75 แต้ม + แบตชาเย็น" },
        { activity: "ลูกบอลโฮโลแกรมประจำสัปดาห์ & เก็บน็อต/คราบน้ำหล่อเย็นตกบนพื้น", reward: "โบนัสพิเศษ (+15 ถึง +25 แต้ม) และ +2 แต้ม/ชิ้น (วันละ 5 ชิ้น)" },
      ],
      clips: [
        {
          file: "clip_5_quiz_and_points.mp4",
          mobileFile: "mobile_clip_5_quiz_and_points.mp4",
          title: "ทำควิซคำบรรยายผ่านแล้วรับแต้มทันที",
          caption: "ตัวอย่างการฝึกทำควิซคำบรรยาย ACC1101 พอตอบถูกครบและกดส่ง แต้มมุมขวาบนจะเด้งเพิ่มขึ้นทันที",
        },
      ],
      shots: [
        {
          file: "shot_01_pouch_overview.png",
          mobileFile: "mobile_shot_01_pouch_overview.png",
          title: "ภาพรวมกระเป๋าขนม: แต้ม พลังงาน คำใบ้ และสตรีค",
          caption: "เปิดดูแต้มสะสม เปอร์เซ็นต์พลังงาน คำแนะนำรายวันจากน้องเทอม สตรีครายสัปดาห์ และโบนัสล่วงหน้าได้ในที่เดียว",
        },
        {
          file: "shot_02_locked_mystery.png",
          mobileFile: "mobile_shot_02_locked_mystery.png",
          title: "ของรางวัลที่ยังไม่ถึงเกณฑ์จะซ่อนเป็นปริศนา (?)",
          caption: "ไอเทมที่แต้มหรือเงื่อนไขยังไม่พอจะขึ้นเครื่องหมายคำถามและแม่กุญแจ ให้ลุ้นสะสมแต้มมาเปิดดู",
        },
        {
          file: "shot_03_unlocked_costumes.png",
          title: "ปลดล็อกสีขน หมวก และชุดแฟชั่นสุดน่ารัก",
          caption: "มีทั้งสีขน 12 สี (ฟรี 6 สี + ปลดล็อก 6 สี), หมวก 10 แบบ, และชุด 8 แบบ เช่น เสื้อไหมพรมปักชื่อ ชุดผึ้งน้อย ชุดฮอตดอก ชุดครุย และชุดนักบินอวกาศ",
        },
        {
          file: "shot_05_doghouse_levels.png",
          mobileFile: "mobile_shot_03_doghouse_levels.png",
          title: "ความคืบหน้าการสร้างบ้านหมา 5 ระดับ",
          caption: "บ้านระดับ 3–5 ไม่ได้ใช้แค่แต้ม แต่ต้องใช้งานฟีเจอร์หลักให้ถึง 40% / 60% / 80% ควบคู่กันด้วย",
        },
        {
          file: "shot_06_settings_mansion.png",
          mobileFile: "mobile_shot_04_settings_mansion.png",
          title: "ระดับสูงสุด: คฤหาสน์น้องหมา 3 ชั้น พร้อมสไลเดอร์ลงสระ",
          caption: "ขยายจากบ้านไม้หลังเล็ก → กระท่อม → วิลล่าสวน → คฤหาสน์ 2 ชั้น → คฤหาสน์ 3 ชั้นที่มีสไลเดอร์ใหญ่ลงสระว่ายน้ำในหน้าตั้งค่า",
        },
      ],
    },
    {
      id: "energy",
      title: "3. “พลังงาน” (Energy) ทำอะไรได้ และเราดูแลพีนัทอย่างไร?",
      lead: "พลังงานคือแบตเตอรี่ความกระปรี้กระเปร่าของพีนัท เริ่มต้นราว 82% และค่อยๆ ลดลงช้าๆ ประมาณ 2.5% ต่อชั่วโมง — แต่จะไม่ต่ำกว่า 25% และไม่มีวันเกิดเรื่องแย่กับน้อง (ไม่มีการลงโทษหากหายไปหลายวัน)",
      bullets: [
        "พลังงาน > 35%: พีนัทจะสดใส ซุกซน ชอบวิ่งเล่น กระโดดเกาะการ์ด และเล่นไล่ตามเคอร์เซอร์บ่อยกว่าเดิม",
        "พลังงาน <= 35%: พีนัทจะง่วงและขดตัวนอนหลับ (zzz) บ่อยขึ้นข้างๆ ระหว่างอ่านหนังสือ",
        "พลังงาน <= 32%: พีนัทจะนั่งพักในโหมดประหยัดแบตพร้อมไอคอนแบตเตอรี่เล็กๆ รอให้เราแวะมาเติมพลัง",
        "ชาร์จพลังได้ 3 ทาง: 1) ป้อนขนมสไตล์ไทย 10 เมนู (เช่น ข้าวเหนียวมะม่วงไบต์ ที่เรียกพีนัทมากินแบบใกล้ชิดและทำให้พีนัทตัวเป็นสีทอง 30 นาที หรือทุเรียนกาแล็กซีสีรุ้งออโรรา) · 2) พาไปงีบพักในหน้าแผนอ่าน/ความคืบหน้า (+35%) · 3) หาลูกบอลโฮโลแกรมให้เจอ (เติมอย่างน้อย 65% + อารมณ์ดี 100%)",
      ],
      clips: [
        {
          file: "clip_6_feed_treat_ceremony.mp4",
          mobileFile: "mobile_clip_6_feed_treat_ceremony.mp4",
          title: "ป้อนข้าวเหนียวมะม่วงไบต์แบบใกล้ชิด & แปลงร่างสีทอง",
          caption: "เลือกขนมแล้วจานขนมจานใหญ่จะเด้งขึ้นมาพร้อมฟองคำพูด แตะเรียกพีนัทมากิน พีนัทจะตกใจตื่นเต้น วิ่งเข้ามาใกล้จอ เคี้ยวกรุบๆ ในร่างสีทอง แล้วงีบพักอย่างมีความสุข",
        },
      ],
      shots: [
        {
          file: "shot_04_closeup_treat_call.png",
          title: "หน้าจอเรียกพีนัทมากินขนมแบบใกล้ชิด",
          caption: "แตะที่ขนมจานโปรดเพื่อเรียกพีนัทมากินได้ทุกหน้า",
        },
      ],
    },
    {
      id: "habits",
      title: "4. ช่วยสร้างนิสัยการเรียนที่ดี & มีเซอร์ไพรส์ใหม่ทุกสัปดาห์อย่างไร?",
      lead: "แทนที่จะบังคับให้อ่านหนักทุกวัน ระบบออกแบบให้ชื่นชมความสม่ำเสมอแบบพอดีตัว และพาให้นักศึกษาได้สัมผัสครบทุกเครื่องมือช่วยเตรียมสอบ:",
      bullets: [
        "สตรีคที่ใจดี (3 วัน/สัปดาห์): แค่เข้ามาเรียนสัปดาห์ละ 3 วัน ไม่ต้องติดกันทุกวันก็ได้โบนัส ช่วยลดอาการหมดไฟ",
        "จูงใจให้อ่านล่วงหน้าไม่ดองก่อนสอบ: รางวัล Early-Bird ล่วงหน้า 2 สัปดาห์ (+150 แต้ม + ข้าวเหนียวมะม่วงไบต์ฟรี) ชวนให้เก็บควิซตั้งแต่เนิ่นๆ",
        "พัฒนาทักษะรอบด้านเพื่ออัปเกรดบ้านใหญ่: คฤหาสน์ระดับ 3–5 กำหนดให้ลองครบทั้งอ่านสรุป ควิซ แผนอ่าน และข้อสอบจำลอง (ถึงเกณฑ์ 40% / 60% / 80% อย่างน้อย 3 ด้าน)",
        "ความสดใหม่ทุกวันและทุกสัปดาห์: ทุกวันน้องเทอมจะปลดล็อกคำใบ้ใหม่ในกระเป๋าขนม และทุกสัปดาห์พีนัทจะย้ายที่ซ่อน “ลูกบอลโฮโลแกรม” ไปไว้ในสรุปคำบรรยายของวิชาใหม่ พร้อมอัปเดตไอเทมและท่าทางสนุกๆ เรื่อยๆ",
      ],
      shots: [
        {
          file: "shot_07_treasure_holoball.png",
          mobileFile: "mobile_shot_05_treasure_holoball.png",
          title: "ลูกบอลโฮโลแกรมประจำสัปดาห์และของตกบนหน้าสรุปคำบรรยาย",
          caption: "ทุกสัปดาห์จะมีลูกบอลโฮโลแกรมซ่อนอยู่ในวิชาบรรยายหนึ่ง ชวนให้เปิดเข้ามาอ่านทบทวนแล้วโยนให้พีนัท!",
        },
      ],
    },
  ],
};

export type SpotGuideConfig = {
  allowedEmails?: string;
  mediaDir?: string;
};

export function createSpotGuideRouter(cfg: SpotGuideConfig = {}): Router {
  const router = Router();
  const allowed = allowedSet(cfg.allowedEmails);
  const mediaDir = cfg.mediaDir ?? DEFAULT_MEDIA_DIR;

  const requireRecipient = (req: Request, res: Response, next: NextFunction) => {
    const email = req.user?.email?.trim().toLowerCase();
    if (!email) {
      res.status(401).json({ error: "กรุณาเข้าสู่ระบบ Termtrail ก่อนเปิดดูคู่มือนี้" });
      return;
    }
    if (!allowed.has(email)) {
      res.status(403).json({ error: "คู่มือนี้เปิดให้เข้าดูได้เฉพาะผู้ได้รับอนุญาตเท่านั้น" });
      return;
    }
    res.set("X-Robots-Tag", "noindex, nofollow");
    next();
  };

  router.get("/spot-guide", requireRecipient, (req: Request, res: Response) => {
    res.set("Cache-Control", "private, no-store");
    res.json({
      ok: true,
      viewerEmail: req.user!.email,
      guide: GUIDE_CONTENT,
    });
  });

  router.get("/spot-guide/media/:file", requireRecipient, (req: Request, res: Response) => {
    const file = String(req.params.file ?? "");
    const mime = MEDIA_MIME.get(file);
    if (!mime) {
      res.status(404).json({ error: "Media not found" });
      return;
    }
    const fullPath = join(mediaDir, file);
    if (!existsSync(fullPath)) {
      res.status(404).json({ error: "Media file missing" });
      return;
    }
    res.set("Content-Type", mime);
    res.set("Cache-Control", "private, max-age=300");
    res.sendFile(fullPath);
  });

  return router;
}
