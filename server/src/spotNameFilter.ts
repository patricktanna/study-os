/**
 * Name validator & content filter for Termtrail's companion robodog.
 *
 * The pet's name appears on his doghouse, food bowl, doggie sweater, and future speech bubbles
 * (which students can screenshot and share). Keep names short (1–12 characters) and free of
 * political, profane, religious, or distasteful terms.
 */

export const MAX_PET_NAME_LENGTH = 12;

export const FRANK_REJECTION_EN =
  "We can’t use that name — because your pup’s name shows up on his doghouse, bowl, and sweater in screenshots, political, religious, profane, or sensitive names could cause bad PR or misunderstandings about Termtrail. We just want to be good representatives for all students and focus on helping everyone study. Please choose a friendly name instead!";

export const FRANK_REJECTION_TH =
  "ขออนุญาตไม่ใช้ชื่อนี้นะคะ เพราะชื่อน้องจะแสดงบนบ้านหมา ชามอาหาร และเสื้อกันหนาวซึ่งอาจติดไปในภาพหน้าจอ ชื่อที่เกี่ยวกับการเมือง ศาสนา คำหยาบ หรือเรื่องละเอียดอ่อนอาจทำให้เกิดความเข้าใจผิดหรือภาพลักษณ์ที่ไม่ดีต่อ Termtrail ได้ เราอยากเป็นตัวแทนที่ดีของนักศึกษาทุกคนและตั้งใจช่วยเรื่องเรียนจริงๆ ค่ะ ลองตั้งชื่อน่ารักๆ เป็นมิตรแทนนะคะ!";

/** Exact / substring Latin terms (checked against normalized & de-leeted lowercase ASCII). */
const BLOCKED_LATIN_WORDS = new Set([
  // Profanity, vulgar & sexual
  "fuck", "fucker", "fucking", "fuk", "fck", "fuc", "shit", "sh1t", "bitch", "btch",
  "asshole", "arsehole", "bastard", "dick", "d1ck", "cock", "pussy", "cunt", "slut",
  "whore", "boob", "boobs", "tits", "penis", "vagina", "cum", "jizz", "dildo", "porn",
  "hentai", "nsfw", "nude", "nudes", "sex", "sexy", "orgasm", "anal", "rape", "rapist",
  "milf", "horny", "fap", "wank", "wanker", "twat", "prick", "douche", "piss", "crap",
  "suck", "sucker", "blowjob", "handjob", "bdsm", "fetish", "stripper", "hooker",
  "motherfucker", "mofo", "stfu", "wtf", "lmfao", "kys",
  // Slurs & hate / extremist
  "nigger", "nigga", "n1gger", "n1gga", "chink", "spic", "kike", "faggot", "fag",
  "dyke", "tranny", "retard", "retarded", "nazi", "hitler", "stalin", "mao", "polpot",
  "kkk", "isis", "alqaeda", "hamas", "taliban", "fascist", "racist", "genocide",
  "holocaust", "jihad", "terrorist", "terror", "bomb", "bomber",
  // Politics, leaders & Thai political/royal terms (romanized)
  "trump", "biden", "obama", "putin", "zelensky", "xi", "jinping", "kimjong", "netanyahu",
  "prayut", "prayuth", "thaksin", "yingluck", "pita", "thanathorn", "prawit", "anutin",
  "srettha", "paetongtarn", "unging", "abhisit", "chadchart", "junta", "coup",
  "palangpracharat", "pheuthai", "moveforward", "peoplesparty", "democrat", "bhumjaithai",
  "communism", "communist", "socialist", "marx", "lenin", "maga", "antifa",
  "king", "queen", "prince", "princess", "monarch", "monarchy", "royal", "rama",
  "vajiralongkorn", "bhumibol", "sirikit", "sirindhorn", "chakri", "lesemajeste",
  // Religious figures & sacred terms
  "god", "jesus", "christ", "allah", "muhammad", "mohammad", "mohammed", "buddha",
  "buddhism", "christian", "islam", "muslim", "hindu", "jew", "jewish", "sikh",
  "satan", "devil", "lucifer", "demon", "hell", "brahma", "shiva", "vishnu", "ganesha",
  "krishna", "yahweh", "jehovah", "pope", "monk", "quran", "bible", "torah", "temple",
  // Drugs, violence, self-harm, scams
  "meth", "cocaine", "coke", "heroin", "weed", "marijuana", "cannabis", "kratom", "yaba",
  "lsd", "mdma", "ecstasy", "ketamine", "opium", "fentanyl", "vape", "drug", "drugs",
  "kill", "killer", "murder", "suicide", "die", "dead", "death", "blood", "gore",
  "scam", "scammer", "fraud", "casino", "gamble", "slot", "betting", "baccarat",
  // Thai profanity romanized
  "hia", "kuay", "kuy", "kwai", "sus", "yed", "mung", "meung",
  "guu", "eedok", "idok", "tolae", "karee", "chathma", "sathun", "rayam",
]);

/** Substring checks for longer Latin keywords that shouldn't appear embedded in compound names. */
const BLOCKED_LATIN_SUBSTRINGS = [
  "fuck", "shit", "bitch", "cunt", "nigg", "faggot", "retard", "hitler", "nazi",
  "porn", "penis", "vagina", "dildo", "rape", "cock", "pussy", "whore", "slut",
  "allah", "buddha", "jesus", "christ", "muhammad", "mohammad", "satan", "lucifer",
  "trump", "biden", "putin", "thaksin", "prayut", "yingluck", "pita", "thanathorn",
  "paetongtarn", "vajiralongkorn", "bhumibol", "chakri", "112", "lesemajeste",
  "suicide", "murder", "terror", "cocaine", "heroin", "fentanyl", "meth", "baccarat",
];

/** Thai substrings covering profanity, vulgarity, politics, royalty/112, religion, drugs & violence. */
const BLOCKED_THAI_SUBSTRINGS = [
  // Profanity & vulgar / sexual
  "เหี้ย", "เหี้", "เชี่ย", "เชี้ย", "สัส", "สัด", "ควย", "เย็ด", "เยด",
  "มึง", "กู", "อีดอก", "อิดอก", "อีเหี้ย", "อีสัส", "ดอกทอง", "ชาติหมา", "หมาบ้า", "ระยำ", "สถุน", "ตอแหล",
  "กะหรี่", "โสเภณี", "แม่ง", "แม่ม", "ส้นตีน", "ไอ้เหี้ย", "ไอ้สัส", "ไอ้ควาย", "ไอ้โง่", "ไอ้บ้า",
  "ปัญญาอ่อน", "จัญไร", "อุบาทว์", "ทุเรศ", "ลามก", "โป๊", "เปลือย", "เซ็กส์", "เงี่ยน",
  "ชักว่าว", "เอากัน", "ข่มขืน", "ตูด", "ขี้หมา", "เยี่ยว",
  // Royalty / Thai politics / parties / leaders / sensitive civic terms
  "ในหลวง", "กษัตริย์", "พระราชา", "พระราชินี", "ราชวงศ์", "จักรี", "ร.9", "ร.10", "ร9", "ร10",
  "มาตรา112", "ม.112", "ม112", "ปฏิวัติ", "รัฐประหาร", "เผด็จการ", "สลิ่ม", "สามกีบ", "ควายแดง",
  "เสื้อแดง", "เสื้อเหลือง", "กปปส", "นปช", "ม็อบ", "ประท้วง", "การเมือง", "พรรคการเมือง",
  "เพื่อไทย", "ก้าวไกล", "พรรคประชาชน", "ประชาธิปัตย์", "ภูมิใจไทย", "พลังประชารัฐ", "รวมไทยสร้างชาติ",
  "ประยุทธ์", "ประวิตร", "ทักษิณ", "ยิ่งลักษณ์", "พิธา", "ธนาธร", "แพทองธาร", "อุ๊งอิ๊ง",
  "อนุทิน", "เศรษฐา", "ชัชชาติ", "อภิสิทธิ์", "ลุงตู่", "ลุงป้อม", "นายก",
  "คอมมิวนิสต์", "นาซี", "ฮิตเลอร์",
  // Religion & sacred figures
  "พระพุทธ", "พุทธเจ้า", "พระเจ้า", "พระเยซู", "เยซู", "อัลลอฮ์", "อัลเลาะห์", "มูฮัมหมัด",
  "พระสงฆ์", "พระภิกษุ", "หลวงพ่อ", "หลวงพี่", "ศาสดา", "ศาสนา", "อิสลาม", "คริสต์", "ฮินดู",
  "พระพรหม", "พระศิวะ", "พระนารายณ์", "พระพิฆเนศ", "ซาตาน", "ปีศาจ", "นรก",
  "มัสยิด", "โบสถ์", "คัมภีร์", "ไบเบิล", "อัลกุรอาน",
  // Drugs, violence, self-harm, gambling
  "ยาบ้า", "ยาไอซ์", "เฮโรอีน", "โคเคน", "กัญชา", "กระท่อม", "บุหรี่ไฟฟ้า", "เหล้า", "เบียร์",
  "ฆ่า", "ฆ่าตัวตาย", "ศพ", "ระเบิด", "ก่อการร้าย",
  "พนัน", "บาคาร่า", "สล็อต", "มิจฉาชีพ",
];

function stripInvisible(raw: string): string {
  // Remove zero-width characters, control chars, bidi marks
  return raw.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "");
}

function normalizeLeetAscii(s: string): string {
  const map: Record<string, string> = {
    "@": "a",
    "4": "a",
    "3": "e",
    "1": "i",
    "!": "i",
    "0": "o",
    "$": "s",
    "5": "s",
    "7": "t",
    "8": "b",
  };
  const replaced = s
    .toLowerCase()
    .split("")
    .map((ch) => map[ch] ?? ch)
    .join("");
  // Keep only a-z0-9 for de-spaced matching, and collapse runs of 3+ identical chars (e.g. "fuuuuck")
  return replaced.replace(/[^a-z0-9]+/g, "").replace(/(.)\1{2,}/g, "$1$1");
}

function collapseToSingle(s: string): string {
  return s.replace(/(.)\1+/g, "$1");
}

function normalizeThai(s: string): string {
  // Strip spaces, punctuation, and collapse repeated Thai letters/marks
  return s
    .replace(/[\s._\-~`!@#$%^&*()+=[\]{};:'",<>/?\\|]+/g, "")
    .replace(/(.)\1{2,}/g, "$1");
}

export type PetNameValidation =
  | { ok: true; clean: string }
  | { ok: false; code: "INVALID_NAME" | "DISALLOWED_NAME"; errorEn: string; errorTh: string };

export function validatePetName(raw: string): PetNameValidation {
  const stripped = stripInvisible(raw).replace(/\s+/g, " ").trim();
  if (!stripped) {
    return {
      ok: false,
      code: "INVALID_NAME",
      errorEn: "Please enter a name (1–12 characters).",
      errorTh: "กรุณากรอกชื่อน้อง (1–12 ตัวอักษร)",
    };
  }

  // Count visible grapheme-friendly characters (combining Thai tone/vowel marks don't unfairly eat budget)
  const visibleLen = stripped.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, "").length;
  if (visibleLen === 0 || visibleLen > MAX_PET_NAME_LENGTH || stripped.length > 24) {
    return {
      ok: false,
      code: "INVALID_NAME",
      errorEn: `Keep the name short (${MAX_PET_NAME_LENGTH} characters max) so it fits cleanly on his doghouse, bowl, and sweater.`,
      errorTh: `ขอชื่อสั้นๆ ไม่เกิน ${MAX_PET_NAME_LENGTH} ตัวอักษร เพื่อให้พอดีกับป้ายบ้าน ชามอาหาร และเสื้อของน้องนะคะ`,
    };
  }

  // Check exact "112" or sensitive number codes first
  const compactRaw = stripped.replace(/[\s._\-*]+/g, "").toLowerCase();
  if (compactRaw.includes("112") || compactRaw.includes("69") || compactRaw.includes("420") || compactRaw.includes("666") || compactRaw.includes("1488")) {
    return { ok: false, code: "DISALLOWED_NAME", errorEn: FRANK_REJECTION_EN, errorTh: FRANK_REJECTION_TH };
  }

  // 1. Word-level Latin check (including de-leeted & masked tokens like f*ck / sh!t)
  const rawTokens = stripped
    .toLowerCase()
    .split(/[\s'\-]+/)
    .filter(Boolean);
  for (const tok of rawTokens) {
    const cleanTok = normalizeLeetAscii(tok);
    if (BLOCKED_LATIN_WORDS.has(tok) || BLOCKED_LATIN_WORDS.has(cleanTok) || BLOCKED_LATIN_WORDS.has(collapseToSingle(cleanTok))) {
      return { ok: false, code: "DISALLOWED_NAME", errorEn: FRANK_REJECTION_EN, errorTh: FRANK_REJECTION_TH };
    }
  }

  // 2. Full-string de-spaced & de-leeted Latin substring check
  const compactLatin = normalizeLeetAscii(stripped);
  const singleLatin = collapseToSingle(compactLatin);
  if (
    BLOCKED_LATIN_WORDS.has(compactLatin) ||
    BLOCKED_LATIN_WORDS.has(singleLatin) ||
    BLOCKED_LATIN_SUBSTRINGS.some((bad) => compactLatin.includes(bad) || singleLatin.includes(bad))
  ) {
    return { ok: false, code: "DISALLOWED_NAME", errorEn: FRANK_REJECTION_EN, errorTh: FRANK_REJECTION_TH };
  }

  // 3. Thai substring check (with spacing/punctuation stripped)
  const compactThai = normalizeThai(stripped);
  if (BLOCKED_THAI_SUBSTRINGS.some((bad) => compactThai.includes(bad))) {
    return { ok: false, code: "DISALLOWED_NAME", errorEn: FRANK_REJECTION_EN, errorTh: FRANK_REJECTION_TH };
  }

  // Allow Thai letters/marks, Latin letters, digits, spaces, hyphen, apostrophe
  if (!/^[\u0E00-\u0E7FA-Za-z0-9 '\-]+$/.test(stripped)) {
    return {
      ok: false,
      code: "INVALID_NAME",
      errorEn: "Use Thai or English letters, numbers, spaces, or hyphens only.",
      errorTh: "ใช้ได้เฉพาะตัวอักษรไทย อังกฤษ ตัวเลข เว้นวรรค หรือขีดกลางเท่านั้นค่ะ",
    };
  }

  return { ok: true, clean: stripped };
}
