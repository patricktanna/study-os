import { randomInt } from "node:crypto";

/** Shuffle once before saving. Correctness is stored as answer text, never as its position. */
export function shuffleQuizChoices<T extends { type: "short" | "mcq"; choices: string[] }>(
  question: T, randomBelow: (max: number) => number = randomInt,
): T {
  if (question.type !== "mcq") return question;
  const choices = [...question.choices];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { ...question, choices };
}
