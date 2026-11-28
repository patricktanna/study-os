# น้องเทอม — ตัวละครนักเล่าของ Termtrail

ชื่อ "น้องเทอม" เป็นชื่อชั่วคราว เปลี่ยนได้ตามต้องการ ตัวละครนี้วาดขึ้นใหม่ทั้งหมด ไม่ได้ลอกจากตัวการ์ตูนของใคร

## ไฟล์ในโฟลเดอร์นี้

| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `svg/character-01…07-*.svg` | ไฟล์ต้นฉบับแบบเวกเตอร์ ขยายเท่าไหร่ก็ไม่แตก ใช้ในแอปและเว็บ |
| `png/character-01…07-*.png` | ภาพพื้นใส 800×1120 px ใช้ได้ทันที |
| `character-sheet.png` | ภาพรวม 7 ท่าทาง ใช้แนบให้ AI หรือนักวาดดูเป็นต้นแบบ |

ท่าทาง: 01 ยิ้มปกติ · 02 กำลังพูด · 03 โบกมือทักทาย · 04 ชี้อธิบาย · 05 กังวล · 06 ตื่นเต้น · 07 ขยิบตา

---

## 1. หน้าตาและบุคลิก

- **ใคร:** นักศึกษาหญิงมหาวิทยาลัยรามคำแหง ร่าเริง เป็นกันเอง ชอบช่วยเพื่อนวางแผนการเรียน
- **มุมภาพ:** ครึ่งตัว หันหน้าตรง สไตล์การ์ตูนแบน (flat vector) สัดส่วนหัวโต (หัวกว้างประมาณ 55% ของความกว้างไหล่)
- **ผม:** บ็อบสั้นระดับคาง สีม่วงเข้มเกือบดำ หน้าม้าแหลมเป็นแฉก 3–4 แฉก **กิ๊บสีทองติดผมด้านขวาของภาพ**
- **หน้า:** ตากลมโตสีม่วงเข้ม มีจุดสะท้อนแสงสีขาว 2 จุด (ใหญ่บนขวา เล็กล่างซ้าย) แก้มแดงอมชมพูรูปวงรี จมูกเป็นเส้นโค้งเล็กๆ คิ้วเส้นโค้งบาง
- **ชุด:** เสื้อเชิ้ตนักศึกษาสีขาว ปกแหลม **เนกไทสีกรมท่า มีแถบสีทองพาดเฉียง 1 เส้น**
- **พร็อพประจำตัว:** มือซ้ายของภาพถือมือถือขอบม่วง หน้าจอไล่สีม่วง (สื่อถึงแอป Termtrail)
- **เส้น:** ใบหน้าไม่มีเส้นขอบ เสื้อผ้ามีเส้นขอบสีม่วงอ่อนบางๆ ไม่มีแสงเงาไล่สี

## 2. ชุดสี (ห้ามเปลี่ยน เพื่อให้ทุกคนวาดออกมาเหมือนกัน)

| ส่วน | สี |
|---|---|
| ผม / ตา / คิ้ว | `#2B1B3D` |
| ผิว | `#FFD9C0` (เงาคอ `#F2C0A4`, เส้นมือ `#E8B294`) |
| แก้ม | `#FF8FA6` ความทึบ 55% |
| ปาก (ด้านใน) / ลิ้น | `#6B1730` / `#FF7A90` |
| เสื้อ / เส้นขอบเสื้อ | `#FAFAFF` / `#CFCAE6` |
| เนกไท | `#1E2A78` |
| กิ๊บผม / แถบเนกไท | `#FFC940` |
| มือถือ: ขอบ / จอ | `#7C5CFF` / ไล่สี `#8F74FF` → `#4A2FC0` |
| สีเหงื่อ (ท่ากังวล) | `#9BDCFF` เส้น `#3A8FD0` |

## 3. กฎที่ต้องคงไว้ทุกครั้ง

1. กิ๊บทองอยู่ด้านขวาของภาพเสมอ
2. เนกไทกรมท่ามีแถบทองเสมอ
3. ถือมือถือจอม่วงไว้ในมือซ้ายของภาพเสมอ (แขนอีกข้างใช้ทำท่าทาง)
4. ตามีจุดสะท้อนแสง 2 จุด
5. สไตล์แบน สีทึบ ไม่มีเงาสมจริง ไม่ใช่อนิเมะตาวิบวับ ไม่ใช่ 3D
6. ไม่ใส่ตราหรือโลโก้มหาวิทยาลัยจริงบนเสื้อ

---

## 4. คำสั่ง (Prompt) สำหรับ AI สร้างภาพ

ใช้ได้กับ ChatGPT, Gemini, Midjourney, Leonardo ฯลฯ **ภาษาอังกฤษให้ผลแม่นกว่า** และ **ควรแนบไฟล์ `character-sheet.png` ไปด้วยทุกครั้ง** แล้วบอกว่า "use the attached character sheet as the exact reference"

### คำสั่งหลัก (คัดลอกทั้งก้อน)

```
Flat vector cartoon mascot, half-body, facing the viewer, centered, transparent or plain background.
A cheerful Thai university student girl named "Nong Term".
Big round head (about 55% of shoulder width), short chin-length bob haircut in very dark purple (#2B1B3D) with pointed spiky bangs, a small gold hair clip (#FFC940) on the right side of the image.
Large round dark purple eyes, each with two white highlights (big top-right, small bottom-left), thin curved eyebrows, tiny curved nose line, oval pink blush on both cheeks (#FF8FA6), skin #FFD9C0.
White student shirt (#FAFAFF) with a pointed collar and thin lavender outlines (#CFCAE6), navy necktie (#1E2A78) with one diagonal gold stripe (#FFC940).
Her left hand (image left) holds a smartphone with a purple frame (#7C5CFF) and a purple gradient screen.
Clean flat colors, no gradients on skin or clothes, no realistic shading, no outlines on the face, simple rounded shapes, friendly and cute, children's-app illustration style.
```

### เติมท้ายคำสั่งหลักตามท่าทางที่ต้องการ

| ท่าทาง | เติมข้อความนี้ |
|---|---|
| ยิ้มปกติ | `Expression: gentle closed-mouth smile, free arm relaxed at her side.` |
| กำลังพูด | `Expression: talking happily, mouth open showing a small pink tongue, free arm relaxed.` |
| โบกมือ | `Pose: waving hello with her free hand raised beside her head, open happy smile.` |
| ชี้อธิบาย | `Pose: pointing up and to the right with her index finger, explaining something, open smile.` |
| กังวล | `Expression: worried, eyebrows raised in the middle, head tilted slightly, small blue sweat drop near her head, small open mouth.` |
| ตื่นเต้น | `Expression: excited, eyes slightly bigger, eyebrows raised high, big open smile, free arm raised up in celebration.` |
| ขยิบตา | `Expression: winking with her right eye (image right) closed as a curved line, playful closed smile, free arm raised up, head tilted.` |
| ท่าใหม่อื่นๆ | `Pose: <อธิบายท่าที่ต้องการเป็นภาษาอังกฤษ>. Keep the exact same character design, colors and proportions as the reference.` |

### สิ่งที่ไม่ต้องการ (ใส่ช่อง Negative prompt ถ้ามี)

```
3D, realistic, anime sparkle eyes, gradients on skin, heavy shading, photo, extra fingers, university logo, text, watermark, different hairstyle, missing hair clip, missing tie stripe
```

### เคล็ดลับให้ได้ตัวละครเหมือนเดิมทุกครั้ง

- แนบ `character-sheet.png` ทุกครั้ง (Midjourney ใช้ `--cref <ลิงก์รูป>`)
- อย่าเปลี่ยนคำในคำสั่งหลัก เปลี่ยนแค่บรรทัดท่าทาง
- ถ้า AI วาดผิด ให้ชี้จุดผิดเทียบกับกฎข้อ 3 เช่น "the hair clip must be on the right side"

---

## 5. คำสั่งสำหรับนักพัฒนา / AI เขียนโค้ด (ใส่ตัวละครที่ขยับได้ในแอป)

ไฟล์ SVG ทุกไฟล์มี id ของชิ้นส่วนไว้ให้สั่งขยับได้เหมือนในคลิป:

| id | ชิ้นส่วน |
|---|---|
| `n-body` | ทั้งตัว (ใช้ขยับหายใจขึ้นลง) |
| `n-head` / `n-headbob` | หัว (เอียงตามอารมณ์ / โยกตอนพูด) หมุนรอบจุด 200,330 |
| `n-arm` | แขนที่ทำท่าทาง หมุนรอบหัวไหล่ 300,400 (-10 = ห้อยปกติ, -148 = ชี้, -158 = ยกขึ้น) |
| `n-finger` | นิ้วชี้ (เปิดเฉพาะตอนชี้) |
| `n-eyeL`, `n-eyeR` (ข้างใน `n-eyeLb`, `n-eyeRb`) | ตา (กะพริบ = ย่อแนวตั้งเหลือ 10% นาน 0.1 วินาที) |
| `n-browL`, `n-browR` | คิ้ว (กังวล = หมุน ±14°) |
| `n-smile`, `n-mouth`, `n-tongue` | ปากยิ้ม / ปากเปิด / ลิ้น |
| `n-sweat` | หยดเหงื่อ |

คัดลอกคำสั่งนี้ไปให้นักพัฒนาหรือ AI (เช่น Claude):

```
Add an animated narrator character to the app using the SVG file svg/character-01-neutral.svg (inline the SVG so its element ids can be animated).
Behaviour:
- Idle: move #n-body up and down by 7px every 1.7s (sine), blink both eyes (#n-eyeLb, #n-eyeRb scaleY 1→0.1→1 in 0.15s, left eye one frame before the right) every 3–4s at varied intervals.
- Talking (lip-sync): while a voice clip plays, measure its loudness every frame (Web Audio AnalyserNode RMS), map -42 dB→0 and -12 dB→1, smooth it, and when the value is above 0.06 hide #n-smile and show #n-mouth with path
  M(200-w) 257 Q200 (254-2v) (200+w) 257 Q(200+0.85w) (257+h) 200 (257+h) Q(200-0.85w) (257+h) (200-w) 257 Z  where w = 12+9v, h = 5+17v;
  show #n-tongue at cy = 255+0.85h when v > 0.35. Rock #n-headbob by sin(t·6.1)·1.4·v degrees around (200,300).
- Gestures: rotate #n-arm around (300,400): rest -10°, point -148° (also show #n-finger), raise -158°, wave = swing between -150° and -136°.
- Moods: worried = #n-browL rotate -14° around (163,180), #n-browR +14° around (237,180), tilt #n-head -7° around (200,330), show #n-sweat; excited = scale both eyes 1.18 and lift brows 9px.
Use back.out easing for gestures (about 0.25s) and never snap between moods.
```

## 6. ขนาดที่แนะนำเวลาใส่ในแอป

- **เว็บ / แอปที่รองรับ SVG:** ใช้ไฟล์ `.svg` โดยตรง คมทุกขนาด
- **iOS / Android:** ใช้ `.svg` (Android: import เป็น Vector Asset, iOS: ลากใส่ Assets แล้วเลือก Preserve Vector Data) หรือใช้ PNG ที่ให้ไว้
- ภาพมีสัดส่วน 5:7 (กว้าง:สูง) ถ้าจะทำเป็นรูปโปรไฟล์วงกลม ให้ครอปเฉพาะช่วงหัวถึงไหล่
