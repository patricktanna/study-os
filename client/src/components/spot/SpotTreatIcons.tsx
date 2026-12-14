/**
 * Bespoke cute vector illustrations for Spot's 10 Thai-themed treats & Cozy Name Sweater.
 * Imported only inside lazy-loaded SpotPouchDrawer so initial bundle stays lean.
 */

import { useId } from "react";

export const SPOT_TREAT_NAMES: Record<string, { th: string; en: string }> = {
  bolt_kibble: { th: "คิบเบิ้ลน็อตกรอบ", en: "Bolt-Kibble" },
  pandan_biscuit: { th: "บิสกิตใบเตยไบต์", en: "Pandan Byte-Biscuit" },
  electro_treat: { th: "อิเล็กโทรทรีต", en: "Electro-Treat" },
  mooping_skewer: { th: "หมูปิ้งเซอร์โว", en: "Moo-Ping Skewer" },
  somtum_spark: { th: "ส้มตำสปาร์ก", en: "Somtum Spark" },
  chayen_cell: { th: "ชาเย็นเอนเนอร์จี", en: "Cha-Yen Cell" },
  matcha_zen: { th: "มัทฉะเซน", en: "Matcha Zen Bowl" },
  boba_plasma: { th: "ไข่มุกพลาสมา", en: "Boba Plasma" },
  mango_sticky_byte: { th: "ข้าวเหนียวมะม่วงไบต์", en: "Mango Sticky-Byte" },
  galaxy_durian: { th: "ทุเรียนกาแล็กซี", en: "Galaxy Durian" },
};

export function SpotSweaterIcon({ petName }: { petName: string }) {
  const label = (petName.trim() || "Spot").slice(0, 7);
  const fontSize = label.length > 5 ? 6.2 : 7.6;
  return (
    <svg viewBox="0 0 44 44" className="w-11 h-11 shrink-0 drop-shadow-sm" aria-hidden="true">
      {/* Knitted sleeves & cozy doggie sweater silhouette */}
      <path
        d="M14,10 L30,10 L39,18 L34,25 L31,22 L31,36 Q31,38 29,38 L15,38 Q13,38 13,36 L13,22 L10,25 L5,18 Z"
        fill="#be185d"
        stroke="#fbcfe8"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Cream ribbed turtleneck collar & bottom hem */}
      <rect x="14.5" y="7" width="15" height="5" rx="2.5" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1" />
      <rect x="13" y="34" width="18" height="4.2" rx="1.8" fill="#fef3c7" />
      {/* Cute subtle fair-isle knit chevron dots */}
      <path d="M15,15 L18,17.5 L21,15 L24,17.5 L27,15 L29,16.8" fill="none" stroke="#fde68a" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
      {/* Stitched custom name across the chest */}
      <text x="22" y="28.2" textAnchor="middle" fontSize={fontSize} fontWeight="800" fill="#fef9c3">
        {label}
      </text>
    </svg>
  );
}

export function SpotTreatIcon({ id, className = "w-10 h-10 shrink-0" }: { id: string; className?: string }) {
  const uid = useId().replace(/:/g, "");
  switch (id) {
    case "bolt_kibble":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Cute ceramic bowl heaped with crunchy golden hex-nut kibble */}
          <ellipse cx="20" cy="33" rx="14" ry="3" fill="#0f172a" opacity=".16" />
          <polygon points="15,18 18,16 21,18 21,21 18,23 15,21" fill="#fbbf24" stroke="#b45309" strokeWidth="1" />
          <polygon points="21,16 24,14 27,16 27,19 24,21 21,19" fill="#f59e0b" stroke="#92400e" strokeWidth="1" />
          <circle cx="13" cy="20" r="3" fill="#fcd34d" stroke="#b45309" strokeWidth="1" />
          <circle cx="26.5" cy="20.5" r="2.8" fill="#fde68a" stroke="#b45309" strokeWidth="1" />
          <path d="M7,21 L33,21 L30,32 Q20,35 10,32 Z" fill="#4f46e5" stroke="#818cf8" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M16,26.5 L18.5,25 L21.5,25 L24,26.5 L21.5,28 L18.5,28 Z" fill="#fef3c7" opacity=".9" />
          <path d="M31,10 L32,12.5 L34.5,13.5 L32,14.5 L31,17 L30,14.5 L27.5,13.5 L30,12.5 Z" fill="#facc15" />
        </svg>
      );

    case "pandan_biscuit":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Fragrant green pandan bone-biscuit with cream swirl & pandan leaf */}
          <path d="M9,14 Q16,6 24,10 Q18,16 9,14 Z" fill="#16a34a" />
          <g transform="rotate(-18 20 22)">
            <circle cx="10" cy="18.5" r="4.2" fill="#34d399" stroke="#059669" strokeWidth="1.4" />
            <circle cx="10" cy="25.5" r="4.2" fill="#34d399" stroke="#059669" strokeWidth="1.4" />
            <circle cx="30" cy="18.5" r="4.2" fill="#34d399" stroke="#059669" strokeWidth="1.4" />
            <circle cx="30" cy="25.5" r="4.2" fill="#34d399" stroke="#059669" strokeWidth="1.4" />
            <rect x="10" y="17.5" width="20" height="9" rx="3" fill="#34d399" />
            <path d="M13,22 Q16.5,19 20,22 Q23.5,25 27,22" fill="none" stroke="#ecfdf5" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <circle cx="32" cy="11" r="1.8" fill="#a7f3d0" />
        </svg>
      );

    case "electro_treat":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Glowing electric cyan energy bone + bright golden lightning bolt */}
          <circle cx="20" cy="20" r="16" fill="#38bdf8" opacity=".18" />
          <g transform="rotate(-15 20 21)">
            <circle cx="10.5" cy="17.5" r="4" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.4" />
            <circle cx="10.5" cy="24.5" r="4" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.4" />
            <circle cx="29.5" cy="17.5" r="4" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.4" />
            <circle cx="29.5" cy="24.5" r="4" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.4" />
            <rect x="10.5" y="16.5" width="19" height="9" rx="3" fill="#38bdf8" />
          </g>
          <polygon points="22,8 14,21 20,21 17.5,32 27,18 21,18" fill="#fef08a" stroke="#f59e0b" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );

    case "mooping_skewer":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Thai street-food glazed Moo-Ping skewer on bamboo stick with steam curls */}
          <line x1="7" y1="33" x2="32" y2="8" stroke="#d97706" strokeWidth="2.6" strokeLinecap="round" />
          <g transform="rotate(-45 21 19)">
            <rect x="11" y="13" width="8" height="11" rx="3.8" fill="#c2410c" stroke="#7c2d12" strokeWidth="1.2" />
            <rect x="18" y="12.5" width="8.5" height="12" rx="4" fill="#ea580c" stroke="#7c2d12" strokeWidth="1.2" />
            <rect x="25.5" y="13.5" width="7" height="10" rx="3.5" fill="#d97706" stroke="#7c2d12" strokeWidth="1.2" />
            <path d="M13,16 Q16,15 18,16 M20,15.5 Q23,14.5 25,15.5" fill="none" stroke="#fed7aa" strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
          </g>
          <path d="M14,11 Q12,7 15,4 M20,9 Q18,5 21,3" fill="none" stroke="#fdba74" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case "somtum_spark":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Clay Thai mortar (ครก) with papaya strands & fiery red chili! */}
          <ellipse cx="20" cy="34" rx="11" ry="2.6" fill="#0f172a" opacity=".16" />
          <line x1="23" y1="18" x2="31" y2="7" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
          {/* Papaya salad & bright red Thai chili */}
          <path d="M11,18 Q16,13 21,16 Q25,13 29,18" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.2" />
          <path d="M13,16 Q16,10 21,13" fill="none" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="24.5" cy="15.5" r="2.2" fill="#ef4444" />
          <circle cx="16.5" cy="16.5" r="1.8" fill="#22c55e" />
          {/* Classic brown clay mortar */}
          <path d="M9,18 L31,18 L27,32 Q20,35 13,32 Z" fill="#9a3412" stroke="#7c2d12" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M9,18 Q20,21 31,18" fill="none" stroke="#fdba74" strokeWidth="1.4" opacity=".6" />
          {/* Spicy sparks */}
          <path d="M9,9 L11,12 M7,13 L10,14" stroke="#f97316" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case "chayen_cell":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Iconic Thai Iced Milk Tea (Cha-Yen) cup with straw, milk swirl & lightning charge */}
          <line x1="23" y1="12" x2="27" y2="4" stroke="#f43f5e" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M11,13 L29,13 L26.5,34 Q20,36 13.5,34 Z" fill="#fb923c" stroke="#c2410c" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Creamy condensed milk top layer */}
          <path d="M11.6,17 L28.4,17 L27.9,21 Q24,23 20,20.5 Q16,18.5 12.1,21 Z" fill="#fffbeb" opacity=".92" />
          {/* Ice cubes */}
          <rect x="14" y="13.5" width="4.5" height="4.5" rx="1" fill="#fff" opacity=".65" transform="rotate(-10 16 15.5)" />
          <rect x="21" y="14" width="4.5" height="4.5" rx="1" fill="#fff" opacity=".65" transform="rotate(12 23 16)" />
          {/* Lid rim */}
          <rect x="9.5" y="11" width="21" height="3.2" rx="1.6" fill="#fed7aa" stroke="#ea580c" strokeWidth="1.2" />
          {/* Little energy bolt */}
          <polygon points="21,23 17,28.5 20.2,28.5 19,33 23.5,27 20.3,27" fill="#fef08a" />
        </svg>
      );

    case "matcha_zen":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Glowing zen aura & frothy emerald matcha ceramic bowl */}
          <circle cx="20" cy="21" r="15.5" fill="none" stroke="#4ade80" strokeWidth="1.4" strokeDasharray="3 3" opacity=".65" />
          <ellipse cx="20" cy="20" rx="11.5" ry="4" fill="#22c55e" />
          <ellipse cx="18" cy="19.5" rx="5.5" ry="1.8" fill="#bbf7d0" opacity=".8" />
          <path d="M8.5,20 Q9,33 20,33 Q31,33 31.5,20 Z" fill="#14532d" stroke="#4ade80" strokeWidth="1.4" />
          <path d="M16,13 Q14,9 17,7 M23,12 Q25,8 22,6" fill="none" stroke="#86efac" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case "boba_plasma":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Glowing purple taro/plasma milk tea cup with glossy boba pearls & wide straw */}
          <line x1="22" y1="12" x2="25" y2="4" stroke="#c084fc" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M11,13 L29,13 L26.5,34 Q20,36 13.5,34 Z" fill="#d8b4fe" stroke="#9333ea" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="9.5" y="11" width="21" height="3.2" rx="1.6" fill="#f3e8ff" stroke="#9333ea" strokeWidth="1.2" />
          {/* Glossy dark boba pearls at the bottom */}
          {[
            [16, 30.5], [20.2, 31.5], [24.2, 30.5], [18, 27.2], [22.4, 27.2],
          ].map(([bx, by], i) => (
            <g key={i}>
              <circle cx={bx} cy={by} r="2.2" fill="#4c1d95" />
              <circle cx={bx - 0.6} cy={by - 0.7} r="0.6" fill="#f5d0fe" />
            </g>
          ))}
          <circle cx="32" cy="14" r="2.2" fill="#a855f7" opacity=".75" />
          <circle cx="8" cy="20" r="1.6" fill="#e879f9" opacity=".8" />
        </svg>
      );

    case "mango_sticky_byte":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          {/* Golden Mango Sticky Rice (ข้าวเหนียวมะม่วง) on green banana-leaf plate! */}
          <ellipse cx="20" cy="28" rx="16.5" ry="7.5" fill="#16a34a" stroke="#15803d" strokeWidth="1.4" />
          {/* Creamy coconut sticky rice mound */}
          <ellipse cx="14.5" cy="25" rx="7.2" ry="5.5" fill="#fffbeb" stroke="#fde68a" strokeWidth="1.2" />
          {/* Crispy golden mung beans */}
          <circle cx="13" cy="22.5" r="1" fill="#f59e0b" />
          <circle cx="15.8" cy="23.2" r="1" fill="#d97706" />
          <circle cx="14.5" cy="21.5" r="0.9" fill="#fbbf24" />
          {/* Sliced glowing golden mango cheeks */}
          <path d="M18,27 Q21,15 31,17 Q33,26 24,30 Q19,31 18,27 Z" fill="#facc15" stroke="#d97706" strokeWidth="1.3" />
          <path d="M22,20 L29,21 M21,24 L28,25" stroke="#eab308" strokeWidth="1.1" strokeLinecap="round" />
          {/* Golden transformation sparkle */}
          <path d="M29,8 L30.3,11.2 L33.5,12.5 L30.3,13.8 L29,17 L27.7,13.8 L24.5,12.5 L27.7,11.2 Z" fill="#facc15" />
        </svg>
      );

    case "galaxy_durian":
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`sp-gd-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#facc15" />
            </linearGradient>
          </defs>
          {/* Cosmic glowing spiky Galaxy Durian Core with starry halo & tiny crown */}
          <circle cx="20" cy="21" r="16" fill="#a855f7" opacity=".2" />
          <polygon
            points="20,7 23.5,11 29,10 28.5,15.5 33,19.5 28.5,23.5 29.5,29 24,29 20,34 16,29 10.5,29 11.5,23.5 7,19.5 11.5,15.5 11,10 16.5,11"
            fill={`url(#sp-gd-${uid})`}
            stroke="#fef08a"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          {/* Golden creamy durian core glowing inside */}
          <ellipse cx="20" cy="20.5" rx="6" ry="7.2" fill="#fef08a" opacity=".92" />
          <circle cx="18.2" cy="18.2" r="1.6" fill="#fff" opacity=".85" />
          {/* Cosmic stars */}
          <circle cx="8" cy="10" r="1.5" fill="#fde047" />
          <circle cx="33" cy="11" r="1.7" fill="#67e8f9" />
          <circle cx="32" cy="31" r="1.4" fill="#f472b6" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <circle cx="20" cy="20" r="12" fill="#a78bfa" />
        </svg>
      );
  }
}
