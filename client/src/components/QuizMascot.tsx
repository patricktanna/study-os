/**
 * Cute, encouraging Nong Termie reactions for quizzes:
 * - QuizAnswerReaction: celebrates right answers (excited / wink + gold sparkles) and gently cheers
 *   on wrong or partial answers (worried / wink + encouraging message).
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
    ],
    en: [
      "Sharp thinking — that kind of clarity shows!",
      "Nailed it! That mastery is paying off.",
      "Spot on — keep building on that precision.",
    ],
  },
  partial: {
    th: [
      "มาถูกทางและจับแก่นได้แล้ว เติมรายละเอียดอีกนิดเดียวก็สมบูรณ์แบบเลย",
      "พื้นฐานแน่นแล้ว เพิ่มมุมมองอีกนิดเดียวก็เต็มร้อย",
    ],
    en: [
      "Strong foundation — one more detail and you've mastered this completely.",
      "You've got the core insight; sharpen the last piece and it's airtight.",
    ],
  },
  incorrect: {
    th: [
      "ข้อนี้เก็บรายละเอียดเพิ่มอีกนิดเดียว ก็แม่นขึ้นอีกระดับแล้ว — ไปดูคำอธิบายกัน",
      "จุดนี้แหละที่จะทำให้เธอแกร่งขึ้นกว่าเดิม มาเก็บหลักคิดของข้อนี้ไว้ให้แม่นเลย",
      "ฝึกตรงนี้คือการลับคมก่อนลงสนามจริง มาดูเหตุผลแล้วลุยข้อต่อไปกัน",
    ],
    en: [
      "Every sharp edge gets honed on the tough ones — let's lock this concept in.",
      "This is how mastery is built. Check the reasoning and carry it into the next one.",
      "Great concept to sharpen now — once this clicks, it's yours for good.",
    ],
  },
};

function pickLine(outcome: QuizOutcome, lang: "th" | "en", seed: number): string {
  const list = CHEERS[outcome][lang];
  return list[Math.abs(seed) % list.length];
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
  const pose: NongTermPose = ratio >= 0.8 ? "excited" : ratio >= 0.5 ? "wink" : "wave";
  const motion: NongTermMotion = ratio >= 0.5 ? "celebrate" : "idle";
  const message =
    ratio >= 0.8
      ? (lang === "th" ? "สุดยอดเลย! พร้อมลงสนามสอบแล้วนะ" : "Amazing score! You're getting exam-ready!")
      : ratio >= 0.5
        ? (lang === "th" ? "ทำได้ดีมากเลย! ทบทวนข้อที่พลาดอีกนิดก็เป๊ะแล้ว" : "Nice progress! Review the missed ones and you'll crush it.")
        : (lang === "th" ? "เก่งมากที่ลองทำจนจบ! ทบทวนคำอธิบายแล้วมาลองอีกรอบกันนะ" : "Great job finishing the set! Check the explanations and try again — you've got this!");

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
