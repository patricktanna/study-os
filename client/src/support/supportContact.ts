/** Shared support content for Settings, the landing page and the static help pages. */
export const SUPPORT_EMAIL = "support@termtrail.com";
export const LINE_ID = "@199vdfya";
export const SUPPORT_LINKS = {
  friend: "https://line.me/R/ti/p/@199vdfya",
  problem: "https://line.me/R/oaMessage/@199vdfya/?" + encodeURIComponent("แจ้งปัญหา"),
  help: "https://line.me/R/oaMessage/@199vdfya/?" + encodeURIComponent("ถามวิธีใช้"),
  ideas: "https://line.me/ti/g2/RCEm9CLwDvm4qwHn4jRjL2BaH5rkGbR43lZnLQ",
} as const;
export const SUPPORT_COPY = {
  th: {
    title: "ติดต่อทีมงาน", primary: "LINE · ช่องทางหลัก", intro: "มีปัญหาหรืออยากถามวิธีใช้? คุยกับทีมงานทาง LINE และส่งภาพหน้าจอประกอบได้ค่ะ",
    problem: "แจ้งปัญหาทาง LINE", help: "ถามวิธีใช้", ideas: "รีวิว & เสนอฟีเจอร์", friend: "เพิ่มเพื่อนทาง LINE", qr: "สแกนเพื่อเพิ่มเพื่อนทาง LINE", qrAlt: "QR code เพิ่มเพื่อน LINE @199vdfya",
    availability: "แอปนี้จัดทำและดูแลโดยอาสาสมัคร เราจะพยายามตอบกลับและช่วยดูแลปัญหาภายใน 24 ชั่วโมง แต่ไม่สามารถรับประกันเวลาตอบกลับหรือแก้ไขปัญหาได้ค่ะ",
    safety: "LINE ID @199vdfya · ทีมงานไม่ขอรหัสผ่านหรือ OTP ทุกกรณี",
    phone: "ปุ่มแจ้งปัญหาและถามวิธีใช้เปิดข้อความร่างใน LINE บนโทรศัพท์ที่ติดตั้ง LINE ไว้ คุณตรวจและกดส่งเองได้ค่ะ",
    community: "OpenChat สำหรับรีวิวและเสนอฟีเจอร์ หากเป็นปัญหาบัญชีหรือมีข้อมูลส่วนตัว กรุณาคุยกับทีมงานทาง LINE โดยตรงค่ะ",
    secondary: "อีเมล · ช่องทางสำรอง", emailHelp: "เล่าปัญหาและขั้นตอนที่พบ พร้อมภาพหน้าจอได้ค่ะ หากเกี่ยวกับบัญชี โปรดระบุอีเมลที่ใช้เข้าสู่ระบบ หรือแจ้งว่าใช้ Apple ซ่อนอีเมล โดยไม่ส่งรหัสผ่านหรือ OTP",
    more: "ดูวิธีใช้และความช่วยเหลือเพิ่มเติม",
  },
  en: {
    title: "Contact the team", primary: "LINE · Primary support", intro: "Need help or have a question? Chat with the team on LINE. You can send screenshots too.",
    problem: "Report a problem on LINE", help: "Ask how to use the app", ideas: "Reviews & feature ideas", friend: "Add us on LINE", qr: "Scan to add us on LINE", qrAlt: "QR code to add LINE @199vdfya",
    availability: "This app is created and supported by volunteers. We’ll do our best to respond and help address issues within 24 hours, but response and resolution times are not guaranteed.",
    safety: "LINE ID @199vdfya · We never ask for passwords or OTPs",
    phone: "On phones with LINE installed, the problem and help buttons open a draft message. Review it and send it yourself.",
    community: "OpenChat is for reviews and feature ideas. For account issues or personal information, message the team directly on LINE.",
    secondary: "Email · Alternative support", emailHelp: "Describe the problem and the steps that led to it; screenshots are welcome. For account issues, include your sign-in email or mention Apple Hide My Email. Never send passwords or OTPs.",
    more: "More help and how-to guides",
  },
} as const;

export const SUPPORT_STYLE = `
.support-contact{color:var(--support-text,var(--text-primary,var(--fg,#1f2937)));background:var(--support-surface,var(--bg-surface,var(--bg,#fff)));border:1px solid var(--support-border,var(--border-light,#cbd5e1));border-radius:20px;padding:clamp(16px,3vw,28px);text-align:left;font:inherit}
.support-contact h2{font-size:1.25rem;font-weight:700;margin:0 0 16px;line-height:1.4}.support-contact h3{font-size:1rem;font-weight:650;margin:0 0 8px}.support-contact p{font-size:.875rem;line-height:1.75;margin:8px 0;color:var(--support-muted,var(--text-secondary,var(--fg,#475569)))}
.support-grid{display:grid;gap:24px}.support-actions{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.support-contact a{color:inherit;text-underline-offset:3px}.support-contact .support-button{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:48px;padding:12px;max-width:100%;box-sizing:border-box;border:1px solid var(--support-border,var(--border-light,#cbd5e1));border-radius:12px;font-size:.875rem;font-weight:600;text-decoration:none;line-height:1.5}
.support-contact .support-line-logo{display:block;width:24px;height:24px;flex:none;object-fit:contain}
.support-contact .support-primary{background:#067a3b;color:#fff;border-color:#067a3b}.support-contact a:focus-visible{outline:3px solid var(--accent,#6366f1);outline-offset:4px}.support-qr{margin:0;align-self:start;text-align:center}.support-qr img{display:block;width:180px;height:180px;max-width:100%;margin:0 auto;background:#fff;border-radius:12px}.support-qr figcaption{font-size:.8rem;margin:8px 0}.support-email{border-top:1px solid var(--support-border,var(--border-light,#cbd5e1));padding-top:16px;margin-top:20px}.support-phone-actions{display:none}
@media(min-width:640px){.support-grid{grid-template-columns:minmax(0,1fr) 180px}}
@media(any-pointer:coarse){.support-phone-actions{display:flex}.support-contact .support-button{gap:20px;padding:20px}.support-contact .support-line-logo{width:40px;height:40px}}
`;
const esc = (s: string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
/** Only constants above and an escaped application base path enter this HTML. No user content. */
export function supportContactHtml(lang: "th" | "en", base = "", more = true): string {
  const c = SUPPORT_COPY[lang];
  const link = (href: string, label: string, primary = false) => `<a class="support-button${primary ? " support-primary" : ""}" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><img class="support-line-logo" src="${esc(base)}/support/line-brand.png" width="40" height="40" alt="" aria-hidden="true">${esc(label)}</a>`;
  return `<section class="support-contact" aria-label="${esc(c.title)}"><h2>${esc(c.title)}</h2><div class="support-grid"><div><h3>${esc(c.primary)}</h3><p>${esc(c.intro)}</p><div class="support-actions support-phone-actions">${link(SUPPORT_LINKS.problem,c.problem,true)}${link(SUPPORT_LINKS.help,c.help)}</div><div class="support-actions">${link(SUPPORT_LINKS.friend,c.friend,true)}${link(SUPPORT_LINKS.ideas,c.ideas)}</div><p>${esc(c.availability)}</p><p>${esc(c.safety)}</p><p class="support-phone-actions">${esc(c.phone)}</p><p>${esc(c.community)}</p></div><figure class="support-qr"><a href="${esc(SUPPORT_LINKS.friend)}" target="_blank" rel="noopener noreferrer"><img src="${esc(base)}/support/line-qr.png" width="360" height="360" alt="${esc(c.qrAlt)}" loading="lazy"></a><figcaption>${esc(c.qr)}<br>${LINE_ID}</figcaption></figure></div><div class="support-email"><h3>${esc(c.secondary)}</h3><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a><p>${esc(c.emailHelp)}</p>${more ? `<a href="${esc(base)}/support/${lang === "en" ? "en/" : ""}">${esc(c.more)}</a>` : ""}</div></section>`;
}
