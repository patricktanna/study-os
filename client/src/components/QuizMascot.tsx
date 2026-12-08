/**
 * Cute, encouraging Nong Termie reactions for quizzes:
 * - QuizAnswerReaction: celebrates right answers (excited / wink + gold sparkles) and cheers
 *   on wrong or partial answers (determined sweatband / wink + motivating message).
 * - QuizExplanationMascot: animated Nong Termie pointing and talking through the explanation.
 * - QuizResultMascot: cheerful Nong Termie on the quiz score summary card.
 */
import type { ReactNode } from "react";
import { useT } from "../i18n.tsx";
import { NongTerm } from "./NongTerm.tsx";
import type { NongTermMotion, NongTermPose } from "../landing/nongTerm.ts";

export type QuizOutcome = "correct" | "partial" | "incorrect";

const CHEERS: Record<QuizOutcome, { th: readonly string[]; en: readonly string[] }> = {
  correct: {
    th: [
      "เฉียบมาก! ความเข้าใจแน่นขนาดนี้ ไปต่อให้สุดเลย",
      "แม่นยำมาก! รักษามาตรฐานนี้ไว้เลยนะ",
      "ยอดเยี่ยมเลย! เก็บรายละเอียดได้ครบถ้วนมาก",
      "จับประเด็นได้คมกริบ! น้องเทอมแอบจดโน้ตตามไม่ทันแล้วนะ",
      "ตอบได้มั่นใจและตรงเป้ามาก! พลังนี้แหละที่จะพาไปคว้า A",
      "คล่องปรื๋อเลย! เห็นความตั้งใจชัดเจนมาก",
      "เป๊ะทุกจุด! อ่านทบทวนมาอย่างดีเลยใช่ไหมเนี่ย",
      "สมองแล่นสุดๆ! ข้อนี้เก็บเข้าคลังความจำถาวรเรียบร้อย",
      "ชัดเจนและมีเหตุผลมาก! ภูมิใจในมาตรฐานของเธอเลย",
      "มาแรงมาก! ทีละข้อแบบนี้ใกล้ระดับเซียนแล้วนะ",
      "นิ่งและแม่น! ลงสนามสอบจริงต้องปังแน่นอน",
      "วิเคราะห์ได้เฉียบขาด! น้องเทอมปรบมือรัวๆ ให้เลย",
      "ทำได้สวยมาก! ทุกนาทีที่ทุ่มเทเริ่มออกดอกออกผลแล้ว",
      "เยี่ยมมากเลย! จังหวะกำลังดี ลุยข้อต่อไปกัน",
      "เข้าใจลึกจริงข้อนี้! รักษาวินัยและจังหวะดีๆ นี้ไว้นะ",
    ],
    en: [
      "Sharp thinking — that kind of clarity really shows!",
      "Nailed it! That mastery is paying off.",
      "Spot on — keep building on that precision.",
      "Crisp and confident! You read that one like a pro.",
      "Look at that accuracy — steady effort turns into real skill.",
      "Right on target! Locking this one straight into long-term memory.",
      "Clean reasoning! That's the standard that wins exam day.",
      "Love the focus — you saw straight through the tricky part.",
      "Boom, crystal clear! I'm cheering from the sidelines over here.",
      "Strong recall! Every sharp answer builds real exam confidence.",
      "Precision on point! Ready to keep this streak rolling?",
      "You owned that question — love seeing your hard work click!",
      "Calm, sharp, and accurate. That's excellence in action.",
      "Brilliant catch! You're really getting into a groove now.",
      "Textbooks watch out — you're mastering this material fast!",
    ],
  },
  partial: {
    th: [
      "มาถูกทางและจับแก่นได้แล้ว เติมรายละเอียดอีกนิดเดียวก็สมบูรณ์แบบเลย",
      "พื้นฐานแน่นแล้ว เพิ่มมุมมองอีกนิดเดียวก็เต็มร้อย",
      "โครงคิดดีมากเลย! ขัดเกลาจุดสำคัญอีกนิดเดียวจะคมกริบเลย",
      "จับใจความหลักได้แม่นแล้ว เสริมรายละเอียดอีกหน่อยคือเป๊ะเลย",
      "เห็นความเข้าใจชัดเจนแล้ว ลองเทียบคำตอบต้นแบบเพื่อเก็บให้ครบทุกเม็ดนะ",
      "เริ่มได้ดีมาก! ต่อยอดอีกนิดเดียวก็แตะระดับสมบูรณ์แบบแล้ว",
      "แก่นความรู้มาเต็มแล้ว เก็บรายละเอียดเสริมอีกนิดจะยิ่งมั่นใจขึ้น",
      "แนวคิดเฉียบอยู่แล้ว เติมอีกนิดเดียวข้อนี้กลายเป็นจุดแข็งเลย",
    ],
    en: [
      "Strong foundation — one more detail and you've mastered this completely.",
      "You've got the core insight; sharpen the last piece and it's airtight.",
      "Great structure in your thinking — add one more nuance to make it 10/10.",
      "Solid instinct! Compare with the model answer to polish the finishing touch.",
      "You're right on the pulse of this topic — just tighten up the final detail.",
      "Really promising reasoning! One small upgrade and this concept is locked.",
      "Halfway to bulletproof — check the key detail below to complete the picture.",
      "Smart angle! Rounding out that last point will make your answer shine.",
    ],
  },
  incorrect: {
    th: [
      "ข้อนี้เก็บรายละเอียดเพิ่มอีกนิดเดียว ก็แม่นขึ้นอีกระดับแล้ว — ไปดูคำอธิบายกัน",
      "จุดนี้แหละที่จะทำให้เธอแกร่งขึ้นกว่าเดิม มาเก็บหลักคิดของข้อนี้ไว้ให้แม่นเลย",
      "ฝึกตรงนี้คือการลับคมก่อนลงสนามจริง มาดูเหตุผลแล้วลุยข้อต่อไปกัน",
      "ข้อหินๆ แบบนี้แหละตัวเร่งสกิล! เปิดดูคำอธิบายแล้วเก็บเป็นอาวุธลับเลย",
      "เจอจุดหลอกของข้อสอบแล้ว! พอเข้าใจหลักนี้ รอบหน้าจะมองทะลุทันที",
      "น้องเทอมผูกผ้าคาดหัวพร้อมลุยแล้ว! มาดูเฉลยแล้วเก็บแต้มข้อต่อไปกัน",
      "ความเก่งสร้างจากข้อที่ท้าทายแบบนี้แหละ — มาดูว่าแก่นของข้อนี้อยู่ตรงไหน",
      "ดีเลยที่ได้เจอโจทย์แนวนี้ตอนซ้อม! พอจับทริกได้แล้วจะจำแม่นเป็นพิเศษ",
      "ข้อนี้มีจุดพลิกนิดนึง มาแกะเหตุผลด้วยกันแล้วลุยต่ออย่างมั่นใจเลย",
      "ยิ่งเจอข้อที่ชวนคิด ยิ่งเก่งขึ้นไว! ลองเปิดดูคำอธิบายสักครู่แล้วไปต่อกัน",
      "เก็บจุดนี้เข้าสมุดโน้ตในหัวเลย! พอเก็ตแล้วข้อนี้จะกลายเป็นคะแนนฟรีในห้องสอบ",
      "ทุกครั้งที่แกะโจทย์ยากได้หนึ่งข้อ ความมั่นใจก็พุ่งขึ้นอีกระดับ — มาดูกันเลย",
      "นี่แหละจังหวะอัปเลเวล! ดูเหตุผลให้เคลียร์แล้วไปเฉิดฉายข้อถัดไปกัน",
      "โจทย์หลอกเก่งนะข้อนี้ แต่เรารู้ทันแล้ว! ลองดูที่มาในคำอธิบายกัน",
      "โฟกัสเต็มร้อย! ทำความเข้าใจหลักการข้อนี้ให้ขาด แล้วไปลุยต่อด้วยกัน",
      "การก้าวข้ามอุปสรรคคือเส้นทางสู่ความแข็งแกร่ง — แบบนี้แหละที่จะทำให้เธอเก่งขึ้นจริง สู้ๆ!",
      "อุปสรรคตรงหน้าคือทางที่จะพาเราเก่งขึ้นอีกระดับ มาแกะข้อนี้ให้ขาดแล้วลุยต่อกัน สู้ๆ!",
      "ความแกร่งไม่ได้เกิดจากข้อง่าย แต่เกิดจากข้อที่เราฝ่าฟันไปได้นี่แหละ! มาดูคำอธิบายกัน สู้ๆ นะ",
      "ทุกด่านหินที่ผ่านไปได้จะทำให้เราแข็งแกร่งขึ้นเสมอ — น้องเทอมเอาใจช่วยอยู่ข้างๆ นะ สู้ๆ!",
      "โจทย์ยากไม่ใช่กำแพง แต่คือบันไดสู่ความเก่ง! เก็บหลักคิดข้อนี้แล้วไปต่อกันเลย สู้ๆ!",
      "ยิ่งเจอโจทย์ที่ท้าทาย ยิ่งได้ฝึกความแข็งแกร่งให้ตัวเอง — ผูกผ้าคาดหัวแน่นๆ แล้วลุยต่อ สู้ๆ!",
    ],
    en: [
      "Every sharp edge gets honed on the tough ones — let's lock this concept in.",
      "This is how mastery is built. Check the reasoning and carry it into the next one.",
      "Great concept to sharpen now — once this clicks, it's yours for good.",
      "Sweatband on! Tricky questions like this are where real exam strength is forged.",
      "Love catching a subtle distinction during practice — let's unpack it together.",
      "Tough question, high reward! Peek at the explanation and add this to your toolkit.",
      "This one had a clever twist — once you spot the pattern, it won't fool you again.",
      "Level-up moment right here! Read the why, lock it in, and roll into the next one.",
      "The sharpest students love finding these edge cases early — let's master it!",
      "Game face on — let's break down the key principle so it sticks effortlessly.",
      "Challenging questions are the fastest shortcut to excellence. Let's inspect this one!",
      "You just uncovered a high-value detail! Check the explanation and claim it.",
      "Every tough rep makes the real exam feel lighter — let's see what makes this tick.",
      "Good challenge! Take ten seconds with the explanation and turn this into a strength.",
      "That's a sneaky exam angle — let's decode it now so you breeze past it next time!",
      "Overcoming obstacles is the way — that's how you get stronger! Susu!",
      "The obstacle in front of you is the path forward. Push through it and level up — susu!",
      "Strength is built right here in the tough moments. Let's crack this one together — susu!",
      "Every hurdle you clear makes the next climb feel lighter. That's how you grow stronger — susu!",
      "Tough questions aren't roadblocks, they're how champions train! Check the why and keep going — susu!",
      "Resistance is what makes you sharper and stronger. Game face on — susu!",
    ],
  },
};

function pickLine(outcome: QuizOutcome, lang: "th" | "en", seed: number): string {
  const list = CHEERS[outcome][lang];
  // Knuth multiplicative hash so sequential question IDs still cycle with fresh variety
  const idx = (Math.imul(Math.abs(seed) + 1, 2654435761) >>> 0) % list.length;
  return list[idx];
}

function Sparkle({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="#ffc940">
      <path d="M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3L12 2z" />
    </svg>
  );
}

export function QuizAnswerReaction({
  outcome,
  seed = 0,
  headline,
  children,
}: {
  outcome: QuizOutcome;
  seed?: number;
  headline: ReactNode;
  children?: ReactNode;
}) {
  const { lang } = useT();
  const pose: NongTermPose =
    outcome === "correct" ? (Math.abs(seed) % 2 === 0 ? "excited" : "wink")
      : outcome === "partial" ? "wink"
        : "determined";
  const motion: NongTermMotion = outcome === "incorrect" ? "determined" : "celebrate";
  const tone =
    outcome === "correct"
      ? {
          bg: "color-mix(in srgb, var(--success) 10%, var(--bg-surface))",
          border: "color-mix(in srgb, var(--success) 32%, var(--border))",
          title: "var(--success)",
        }
      : outcome === "partial"
        ? {
            bg: "color-mix(in srgb, var(--warning) 10%, var(--bg-surface))",
            border: "color-mix(in srgb, var(--warning) 32%, var(--border))",
            title: "var(--amber-text)",
          }
        : {
            bg: "color-mix(in srgb, var(--danger) 8%, var(--bg-surface))",
            border: "color-mix(in srgb, var(--danger) 26%, var(--border))",
            title: "var(--danger)",
          };

  return (
    <div
      className="rounded-2xl border px-3.5 pt-3 pb-2.5 flex items-end gap-3 sm:gap-4 animate-fade-in"
      style={{ backgroundColor: tone.bg, borderColor: tone.border }}
    >
      <div className="relative w-16 sm:w-[74px] shrink-0 self-end -mb-2.5 overflow-visible">
        {outcome === "correct" && (
          <>
            <Sparkle className="nt-sparkle absolute -top-1 -left-1 w-3.5 h-3.5 pointer-events-none" />
            <Sparkle className="nt-sparkle-delay absolute top-1 -right-1 w-3 h-3 pointer-events-none" />
          </>
        )}
        <NongTerm pose={pose} motion={motion} className="w-full nt-fade" />
      </div>
      <div className="min-w-0 flex-1 space-y-1 pb-1">
        <div role="status" className="font-semibold flex flex-wrap items-center gap-2" style={{ color: tone.title }}>
          {headline}
        </div>
        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {pickLine(outcome, lang, seed)}
        </p>
        {children}
      </div>
    </div>
  );
}

export function QuizExplanationMascot({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const { lang } = useT();
  return (
    <div
      className={`rounded-2xl border px-3.5 pt-3 pb-3 sm:px-4 sm:py-3.5 flex items-end gap-3 sm:gap-4 animate-fade-in ${className}`}
      style={{
        backgroundColor: "color-mix(in srgb, var(--accent-light) 55%, var(--bg-surface))",
        borderColor: "color-mix(in srgb, var(--accent) 26%, var(--border))",
      }}
    >
      <div className="w-[70px] sm:w-[86px] shrink-0 self-end -mb-3 sm:-mb-3.5">
        <NongTerm pose="point" motion="explain" className="w-full nt-fade" />
      </div>
      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <p className="text-xs font-semibold tracking-wide" style={{ color: "var(--accent-text)" }}>
          {lang === "th" ? "น้องเทอมอธิบาย" : "Nong Termie explains"}
        </p>
        {children}
      </div>
    </div>
  );
}

export function QuizResultMascot({ score, total }: { score: number; total: number }) {
  const { lang } = useT();
  const ratio = total > 0 ? score / total : 0;
  const pose: NongTermPose = ratio >= 0.8 ? "excited" : ratio >= 0.5 ? "wink" : "determined";
  const motion: NongTermMotion = ratio >= 0.5 ? "celebrate" : "determined";
  const pool =
    ratio >= 0.8
      ? (lang === "th"
        ? [
            "สุดยอดเลย! ความแม่นยำระดับนี้พร้อมลงสนามสอบแล้วนะ",
            "ทำได้ยอดเยี่ยมมาก! ความทุ่มเทของเธอเห็นผลชัดเจนสุดๆ",
            "เฉียบขาดมาก! รักษามาตรฐานนี้ไว้แล้วไปคว้าเกรดสวยๆ กัน",
          ]
        : [
            "Outstanding work! That level of clarity is truly exam-ready.",
            "Brilliant finish — your focus and preparation really shone through!",
            "Top-tier mastery! Keep this momentum rolling into exam day.",
          ])
      : ratio >= 0.5
        ? (lang === "th"
          ? [
              "พื้นฐานแข็งแรงมากเลย! เก็บรายละเอียดข้อที่เหลืออีกนิดก็เป๊ะทั้งชุดแล้ว",
              "มาได้สวยมาก! ทบทวนจุดสำคัญอีกนิดเดียวจะยิ่งคมกริบเลย",
              "พัฒนาการดีมากเลย! ลองไล่ดูคำอธิบายแล้วมารอบหน้ากวาดคะแนนให้เรียบกัน",
            ]
          : [
              "Strong foundation! Sharpen the few remaining spots and you'll own this whole set.",
              "Solid command of the material — a quick pass over the explanations will make it airtight.",
              "Great momentum! Lock in the tricky details below and come back even sharper.",
            ])
        : (lang === "th"
          ? [
              "เยี่ยมมากที่ลุยจบครบชุด! ตอนนี้เห็นจุดที่ต้องลับคมชัดแล้ว มาดูคำอธิบายแล้วลุยรอบต่อไปกัน",
              "ได้แผนที่จุดสำคัญครบแล้ว! เก็บหลักคิดจากคำอธิบายแล้วมารอบหน้าดูความต่างกันเลย",
              "ทุกก้าวของการฝึกคือการสร้างความแกร่ง — ลองทบทวนเฉลยแล้วมาโชว์ฟอร์มรอบต่อไปกัน!",
              "การก้าวข้ามอุปสรรคคือวิธีที่ทำให้เราแข็งแกร่งขึ้นจริง! เก็บจุดสำคัญจากรอบนี้แล้วกลับมาลุยใหม่ สู้ๆ!",
              "ทุกด่านที่ท้าทายคือสนามฝึกให้เราแกร่งขึ้น — น้องเทอมเชื่อมั่นในตัวเธอนะ มาทบทวนแล้วลุยต่อกัน สู้ๆ!",
            ]
          : [
              "Awesome dedication finishing the whole set! Now you have a clear map of what to sharpen next.",
              "Every master starts by mapping the tough spots — unpack the explanations and watch your next run soar!",
              "Great training rep! Study the key insights below and come back ready to crush the rematch.",
              "Overcoming obstacles is the way — that's how you get stronger! Review the key takeaways and come back firing — susu!",
              "Every tough round builds real strength. Unpack the tricky spots below and keep climbing — susu!",
            ]);
  const message = pool[(score + total) % pool.length];

  return (
    <div className="flex items-end gap-3 sm:gap-4">
      <div className="relative w-16 sm:w-20 shrink-0">
        {ratio >= 0.8 && (
          <>
            <Sparkle className="nt-sparkle absolute -top-1 -left-1 w-3.5 h-3.5 pointer-events-none" />
            <Sparkle className="nt-sparkle-delay absolute top-1 -right-1 w-3 h-3 pointer-events-none" />
          </>
        )}
        <NongTerm pose={pose} motion={motion} className="w-full nt-fade" />
      </div>
      <p className="text-sm font-medium pb-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
        {message}
      </p>
    </div>
  );
}
