/**
 * Labels, descriptions, Nong Term's tips and doghouse level names for Spot's shop.
 * Item ids and prices come from the server (server/src/spotCatalog.ts); this file only adds words.
 */
export type SpotShopTab = "treats" | "colors" | "hats" | "costumes" | "doghouse";

/** Cheapest tab first (default) -> most expensive (the doggie mansion). */
export const SPOT_SHOP_TABS: ReadonlyArray<{ id: SpotShopTab; th: string; en: string }> = [
  { id: "treats", th: "ขนม", en: "Treats" },
  { id: "colors", th: "สี", en: "Colors" },
  { id: "hats", th: "หมวก", en: "Hats" },
  { id: "costumes", th: "ชุด", en: "Costumes" },
  { id: "doghouse", th: "บ้านหมา", en: "Doghouse" },
];

type Copy = { th: string; en: string; descTh: string; descEn: string };

export const SPOT_ITEM_COPY: Record<string, Copy> = {
  hat_bow: { th: "โบว์น่ารัก", en: "Sweetheart Bow", descTh: "โบว์สีชมพูติดหัว", descEn: "A pink bow on the ear" },
  hat_cap: { th: "หมวกแก๊ป", en: "Baseball Cap", descTh: "หมวกแก๊ปเท่ๆ พร้อมออกลุย", descEn: "Sporty red cap with navy brim" },
  hat_beanie: { th: "หมวกไหมพรมปอมปอม", en: "Pom-Pom Beanie", descTh: "อุ่นๆ สำหรับคืนอ่านหนังสือ", descEn: "Warm for late-night study" },
  hat_party: { th: "หมวกปาร์ตี้", en: "Party Hat", descTh: "ฉลองทุกครั้งที่ผ่านควิซ!", descEn: "Celebrate every quiz pass!" },
  hat_sun: { th: "หมวกปีกกว้างหน้าร้อน", en: "Sunny Straw Hat", descTh: "หมวกฟางริบบิ้นแดง", descEn: "Straw hat with a red ribbon" },
  hat_chef: { th: "หมวกเชฟ", en: "Chef Hat", descTh: "พร้อมเสิร์ฟขนมให้ตัวเอง", descEn: "Ready to cook up some treats" },
  hat_tophat: { th: "หมวกทรงสูง", en: "Top Hat", descTh: "หมวกคลาสสิกสายริบบิ้นแดงสุดหรู", descEn: "Dapper tall hat with red ribbon" },
  hat_grad: { th: "หมวกบัณฑิต", en: "Graduation Cap", descTh: "ฝึกไว้ก่อนวันรับปริญญา", descEn: "Practice for graduation day" },
  hat_wizard: { th: "หมวกพ่อมดดาว", en: "Starry Wizard Hat", descTh: "เวทมนตร์ช่วยจำเนื้อหา", descEn: "Magic for memorising notes" },
  hat_crown: { th: "มงกุฎทอง", en: "Golden Crown", descTh: "ราชาแห่งการอ่านหนังสือ", descEn: "Ruler of the study kingdom" },
  costume_scarf: { th: "ผ้าพันคอแดง", en: "Red Scarf", descTh: "ผ้าพันคอลายทางปลายพู่", descEn: "Striped scarf with a long tail" },
  costume_sweater: { th: "เสื้อไหมพรมปักชื่อ", en: "Cozy Name Sweater", descTh: "ปักชื่อน้องไว้ที่อก", descEn: "His name stitched on the chest" },
  costume_bumblebee: { th: "ชุดผึ้งน้อย", en: "Bumble Bee Suit", descTh: "ลายทางเหลืองดำพร้อมปีกใสแสนซน", descEn: "Buzzing stripes with fluttering wings" },
  costume_hotdog: { th: "ชุดฮอตดอก", en: "Hotdog Costume", descTh: "ขนมปังนุ่มๆ ราดซอสมัสตาร์ดสุดน่ากิน", descEn: "Toasty bun with a zig-zag of mustard" },
  costume_raincoat: { th: "เสื้อกันฝนสีเหลือง", en: "Yellow Raincoat", descTh: "ลุยฝนไปเรียนได้สบาย", descEn: "Ready for rainy commutes" },
  costume_cape: { th: "ผ้าคลุมซูเปอร์ฮีโร่", en: "Hero Cape", descTh: "ซูเปอร์น้องหมาช่วยติวสอบ", descEn: "Super pup to the exam rescue" },
  costume_gown: { th: "ชุดครุยบัณฑิต", en: "Graduation Gown", descTh: "ครุยดำสายทองพร้อมหมวกบัณฑิต", descEn: "Black gown with gold stole & matching cap" },
  costume_astronaut: { th: "ชุดนักบินอวกาศ", en: "Astronaut Suit", descTh: "ชุดอวกาศพร้อมหมวกแก้วใส!", descEn: "Space suit with clear visor helmet!" },
  color_coral: { th: "สีคอรัล", en: "Coral", descTh: "ส้มแดงสดใส", descEn: "A bright coral coat" },
  color_lemon: { th: "สีเลมอน", en: "Lemon", descTh: "เหลืองสดชื่น", descEn: "A sunny lemon coat" },
  color_teal: { th: "สีเขียวทีล", en: "Teal", descTh: "เขียวน้ำทะเลเย็นตา", descEn: "A cool ocean teal coat" },
  color_grape: { th: "สีม่วงองุ่น", en: "Grape", descTh: "ม่วงหวานๆ", descEn: "A sweet grape coat" },
  color_cocoa: { th: "สีโกโก้", en: "Cocoa", descTh: "น้ำตาลอบอุ่นแบบหมาน้อยคลาสสิก", descEn: "Classic warm brown pup" },
  color_snow: { th: "สีขาวสโนว์", en: "Snow", descTh: "ขาวฟู ราวปุยหิมะ", descEn: "Fluffy snow white" },
};

export const SPOT_HOUSE_LEVELS: ReadonlyArray<{ level: number; th: string; en: string; descTh: string; descEn: string }> = [
  { level: 1, th: "บ้านหมาเริ่มต้น", en: "Starter Doghouse", descTh: "บ้านไม้หลังเล็กอบอุ่น", descEn: "A snug little wooden house" },
  { level: 2, th: "กระท่อมแสนอบอุ่น", en: "Cozy Cottage", descTh: "ปล่องไฟ หน้าต่าง และรั้วไม้", descEn: "Chimney, windows and a picket fence" },
  { level: 3, th: "วิลล่าสวน", en: "Garden Villa", descTh: "วิลล่าเรือนกระจก ห้องใต้หลังคา และสระบัว", descEn: "Sunlit conservatory wings, loft dormer and lily pond" },
  { level: 4, th: "คฤหาสน์หลังใหญ่", en: "Grand Manor", descTh: "คฤหาสน์ 2 ชั้นเต็ม หอคอยคู่ และระเบียงชั้นบน", descEn: "Full 2-storey manor, twin towers and 2nd-floor balcony" },
  { level: 5, th: "คฤหาสน์น้องหมา", en: "Doggie Mansion", descTh: "คฤหาสน์ 3 ชั้น สไลเดอร์ใหญ่ลงสระ และหอชมวิว", descEn: "3 tall storeys, 2nd-floor lookout and waterslide pool" },
];

export function houseLevelCopy(level: number) {
  return SPOT_HOUSE_LEVELS[Math.min(SPOT_HOUSE_LEVELS.length, Math.max(1, level)) - 1];
}

/**
 * Nong Term's tips. The first one is always shown to new students and tells them to check back;
 * a new tip unlocks every day (server `hintsUnlocked`). Every number matches server/src/spotCompanion.ts.
 */
export function spotTips(n: string, isTh: boolean): string[] {
  return isTh
    ? [
        "แวะกลับมาดูบ่อยๆ นะ! ทุกวันน้องเทอมจะมีคำใบ้ใหม่เกี่ยวกับการหาแต้มและการดูแลน้องหมามาบอกเรื่อยๆ",
        `เปิดอ่านสรุปบรรยายได้ +8 แต้มต่อคาบ (นับสูงสุด 3 คาบต่อวัน) ดังนั้นอ่านบรรยายสัก 2 วันก็ได้ขนมชิ้นแรกให้ ${n} แล้ว`,
        "ทำควิซบรรยายผ่าน 70% ขึ้นไป ได้ +20 แต้มต่อคาบ (ควิซแรกที่ผ่านได้โบนัส +10) ควิซที่ผ่านยังเป็นเงื่อนไขปลดล็อกเสื้อไหมพรมและบ้านหมาด้วยนะ",
        "ติ๊กงานในแผนอ่านว่าเสร็จแล้ว ได้ +5 แต้มต่อข้อ (นับสูงสุด 6 ข้อต่อวัน ส่วนที่เหลือจะทยอยได้ในวันถัดไป) ช่วงเริ่มต้นมีโบนัสเล็กๆ: เพิ่มวิชา +10, สร้างแผนอ่าน +25, จดโน้ตแรก +5",
        "ขีดเขียนหรือไฮไลต์โน้ตได้ครั้งละ +3 แต้ม (สูงสุด 3 ครั้งต่อวัน)",
        "ทำข้อสอบจำลองให้จบ ได้ +80 แต้ม และถ้าได้ตั้งแต่ 60% ขึ้นไปจะได้ +100 แต้ม",
        "เรียนอย่างน้อย 3 วันในสัปดาห์เดียวกัน ได้โบนัสสตรีค +30 แต้ม ไม่ต้องเรียนทุกวันก็ได้ ขอแค่สม่ำเสมอ",
        "ผ่านควิซก่อนสอบจริงล่วงหน้า 2 สัปดาห์ (ครึ่งหนึ่งของวิชาที่ลง) ได้ +150 แต้มกับข้าวเหนียวมะม่วงไบต์ฟรี และถ้าล่วงหน้า 1 สัปดาห์ได้ +75 กับแบตชาเย็น",
        `สัปดาห์นี้ ${n} แอบซ่อนลูกบอลโฮโลไว้ในโน้ตเลกเชอร์ของวิชาหนึ่ง หาเจอได้ +15 แต้ม และถ้ามีน็อตหรือคราบน้ำหล่อเย็นตกอยู่ ให้แตะเก็บ +2 แต้มต่อชิ้น (วันละ 5 ชิ้น)`,
        `“พลังงาน” คือแบตของ ${n} เริ่มต้นราว 82% และค่อยๆ ลดลงประมาณ 2.5% ต่อชั่วโมง แต่ไม่เคยต่ำกว่า 25% และไม่มีอะไรแย่เกิดขึ้นกับน้องเลย`,
        `พลังงานมีผลกับนิสัยของ ${n}: ถ้าต่ำกว่า 35% น้องจะง่วงและชอบขดตัวนอนบ่อยขึ้น ถ้าต่ำกว่า 32% น้องจะนั่งพักโหมดแบตอ่อนพร้อมไอคอนแบต ส่วนตอนพลังงานเต็มน้องจะสดใสและซนกว่า`,
        `ชาร์จพลังงานให้ ${n} ได้ 3 ทาง: ให้ขนม (เพิ่ม 16–60%), พาไปงีบที่หน้าแผนอ่านหรือสถิติ (+35%), หรือหาลูกบอลโฮโลให้เจอ (พลังงานอย่างน้อย 65%)`,
        `ใช้แต้มได้ทุกหน้าเลย! ป้อนขนมให้ ${n} ที่ไหนก็ได้ และมีสีใหม่ หมวก ชุด กับบ้านหมาอัปเกรด 5 ระดับ แต่ของใหญ่ต้องใช้ความสม่ำเสมอ: สีใหม่ต้องเรียนครบ 3 วันนับจากสีก่อนหน้า, เสื้อไหมพรมต้องผ่านควิซ 3 คาบ, และบ้านระดับ 3–5 ต้องทำฟีเจอร์หลัก 3 อย่างให้ถึง 40% / 60% / 80% (คฤหาสน์ดูได้ในหน้าตั้งค่า)`,
      ]
    : [
        "Check back from time to time! Nong Term shares a new tip about earning points and caring for your pup every day.",
        `Reading a lecture summary earns +8 pts per lecture (up to 3 a day), so about 2 days of lectures buys ${n} his first treat.`,
        "Pass a lecture quiz with 70% or more for +20 pts per session (your first pass adds +10). Passed quizzes also unlock the sweater and the bigger doghouses.",
        "Tick off Study Plan tasks for +5 pts each (up to 6 a day; the rest are paid on later days). Getting started pays a little: adding courses +10, making a study plan +25, your first note +5.",
        "Annotating or highlighting notes gives +3 pts each, up to 3 a day.",
        "Finish a full mock exam for +80 pts — score 60% or higher and it becomes +100 pts.",
        "Study on at least 3 different days in one week for a +30 pts streak bonus. No need to study every day — just stay steady.",
        "Pass quizzes 2 weeks before real exams (for half of your courses) for +150 pts and a free Mango Sticky-Byte; 1 week ahead earns +75 pts and a Cha-Yen Energy Cell.",
        `Each week ${n} hides a glowing Holo-Ball inside one course’s Lecture Notes — find it for +15 pts. Dropped nuts and coolant puddles? Tap to recycle for +2 pts each (5 a day).`,
        `“Energy” is ${n}’s battery. It starts around 82% and slowly drains about 2.5% per hour, but it never goes below 25% and nothing bad ever happens to him.`,
        `Energy changes how ${n} behaves: below 35% he gets sleepy and curls up for naps more often, below 32% he sits in a quiet low-battery standby with a little battery icon, and with plenty of energy he’s livelier and more playful.`,
        `You can recharge ${n} three ways: feed a treat (+16 to +60%), let him nap on Study Plan or Progress (+35%), or help him find his Holo-Ball (energy to at least 65%).`,
        `Spend points on any screen! Feed ${n} anywhere and unlock colors, hats, costumes and 5 doghouse levels. Big rewards take steady effort: a new color needs 3 study days since the last one, the sweater needs 3 passed quizzes, and doghouse levels 3–5 need 40% / 60% / 80% in 3 key features (see the mansion in Settings).`,
      ];
}
