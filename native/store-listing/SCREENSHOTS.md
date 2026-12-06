# Thai screenshots and upload order

All current screenshots are Thai JPEGs. Use the numbered order below for every device set.
The separate sizes contain the same eight screens. Upload each set to its matching store/device
slot; do not mix device sizes in one slot. The larger iPhone set is supplied separately from
the standard iPhone set so the appropriate accepted size can be selected in App Store Connect.

| Order | File | Screen |
|---|---|---|
| 1 | 01-trail.jpg | วางเส้นทางสู่ปริญญา |
| 2 | 02-term-credits.jpg | ปรับหน่วยกิตแต่ละเทอม |
| 3 | 03-passed-courses.jpg | เพิ่มวิชาที่ผ่านแล้ว |
| 4 | 04-study-plan.jpg | จัดเวลาอ่านก่อนสอบ |
| 5 | 05-timetable.jpg | ดูตารางเรียน |
| 6 | 06-exams.jpg | รู้วันสอบ |
| 7 | 07-notes.jpg | เก็บโน้ตเลกเชอร์ |
| 8 | 08-remaining-courses.jpg | ดูวิชาที่ยังเหลือ |

| Set | Size | Repository source | Folder inside the ZIP |
|---|---|---|---|
| apple / iphone | 1206 × 2622 | `native/ios/store/screenshots/th/iphone/` | `screenshots/apple/th/iphone/` |
| apple / iphone-large | 1320 × 2868 | `native/ios/store/screenshots/th/iphone-large/` | `screenshots/apple/th/iphone-large/` |
| apple / ipad | 2064 × 2752 | `native/ios/store/screenshots/th/ipad/` | `screenshots/apple/th/ipad/` |
| play / phone | 1080 × 1920 | `native/android/store/screenshots/th/` | `screenshots/play/th/phone/` |

The ZIP also includes the Thai Play feature graphic (1024 × 500) and Play icon (512 × 512)
in `images/play/`. Apple's app icon comes from the uploaded app build, so no separate
App Store icon image is required by this pack.

`screenshots-manifest.json` lists every source file, archive path, dimensions and SHA-256.
In the repository the pack references the source images above; the ZIP includes their actual
bytes and can be used on its own. The old fourteen Android PNGs are preserved under
`native/android/store/screenshots/legacy-2026-12-02/{th,en}/` and are not included in the ZIP.
There is no current English screenshot set in this pack; English text remains available.
