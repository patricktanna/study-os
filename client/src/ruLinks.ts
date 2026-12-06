/**
 * Ramkhamhaeng's own pages where a student actually registers, books or checks, linked from the
 * screens that talk about them. Every address here was read on the university's own site or
 * document (15 Nov 2569); none is guessed. When one moves, change it here only.
 *
 * - E_SERVICE: the student e-Service. The e-Testing office's 2569 registration manual (linked
 *   from easi.ru.ac.th) shows it at beta-e-service.ru.ac.th, where the menu
 *   "เข้าสู่ระบบลงทะเบียน e-Testing" opens the booking; the older e-service.ru.ac.th redirects there.
 * - EXAM_TIMETABLE: the former e-service.ru.ac.th/search/index.php now redirects to the HTTPS
 *   e-Service portal (verified 6 Dec 2569). The registrar's handbook puts individual exam rooms
 *   and seats there about a week before the finals.
 * - REGISTER_GUIDE: "คำแนะนำการลงทะเบียนเรียนทาง Application สำหรับนักศึกษาส่วนกลางและส่วนภูมิภาค",
 *   the registrar's guide to registering for courses, linked from its home page.
 * - REGISTRAR: the registrar's site (สวป.), with every registration form and calendar.
 * - ETESTING_OFFICE: the e-Testing office's site: this term's course list, the manual, news.
 * The registrar home/manual still return HTTP 200 and fail TLS on 6 Dec 2569. Do not replace
 * their schemes without verifying RU supports it. RuLink sends native top-level navigation
 * through Capacitor's external-browser handler; the app never loads these HTTP pages itself.
 */
export const RU_LINKS = {
  E_SERVICE: "https://beta-e-service.ru.ac.th/",
  EXAM_TIMETABLE: "https://beta-e-service.ru.ac.th/",
  REGISTER_GUIDE: "http://www.regis.ru.ac.th/document/20231206_AppRegisManual.pdf",
  REGISTRAR: "http://www.regis.ru.ac.th/",
  ETESTING_OFFICE: "https://easi.ru.ac.th/",
} as const;
