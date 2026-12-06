/**
 * Automatic planning policy, not a university registration prerequisite.
 * RU's published plans identify advanced work but do not establish one universal
 * numerical definition of Senior Standing. Keep that distinction explicit.
 */
export type LateStageSignal = 'source_plan_year4' | 'source_senior_standing' | 'advanced_capstone' | 'advanced_49xx' | 'source_industrial_training';
export type StageCourse = { code: string; name_th?: string | null; name_en?: string | null; planYear?: number | null; seniorStanding?: boolean };

export function lateStageSignals(course: StageCourse): LateStageSignal[] {
  const reasons: LateStageSignal[] = [];
  if (course.planYear !== undefined && course.planYear !== null && course.planYear >= 4) reasons.push('source_plan_year4');
  if (course.seniorStanding) reasons.push('source_senior_standing');
  // Industrial placements may use a 3xxx code (e.g. the science handbook's
  // summer after Junior Year). Do not confuse these with early teaching practice.
  if ((course.planYear ?? 0) >= 3 && /\bindustrial training\b|ฝึกงานในอุตสาหกรรม/i.test(`${course.name_en ?? ''} ${course.name_th ?? ''}`)) reasons.push('source_industrial_training');
  // A code is a scheduling clue, never evidence of an official prerequisite.
  if (/^[A-Z]{3}49\d{2}$/.test(course.code)) reasons.push('advanced_49xx');
  const capstone = [course.name_en??'',course.name_th??''].some(name=>/\b(seminar|internship|practicum|capstone|senior project|research project|special problem|independent study|cooperative education)\b|\bproject\s*(?:[1-9iv]+)?\s*$|สัมมนา|โครงงาน|ฝึกงาน|ฝึกประสบการณ์|สหกิจ|ปัญหาพิเศษ|ศึกษาอิสระ/i.test(name));
  if (/^[A-Z]{3}4\d{3}$/.test(course.code) && capstone) reasons.push('advanced_capstone');
  return reasons;
}

export function academicYear(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isInteger(value) || value < 0) return null;
  return value < 100 ? value + 2500 : value < 2100 ? value + 543 : value;
}

export function finalYearStanding(input: { entryYear: number | null | undefined; termYear: number; earnedCredits: number; requiredCredits: number }) {
  const entryYear = academicYear(input.entryYear), termYear = academicYear(input.termYear);
  const studyYear = entryYear !== null && termYear !== null ? termYear - entryYear + 1 : null;
  const minimumEarnedCredits = Math.ceil(Math.max(0,input.requiredCredits) * .75);
  const byCredits = minimumEarnedCredits > 0 && input.earnedCredits >= minimumEarnedCredits;
  return { eligible: studyYear !== null && studyYear >= 4 || byCredits, studyYear, minimumEarnedCredits, byCredits };
}

export function finalYearPlanningReason(minimumEarnedCredits: number) {
  return `แผนจะแนะนำวิชาช่วงท้ายเมื่อถึงปีการศึกษาที่ 4 หรือผ่านแล้วอย่างน้อย ${minimumEarnedCredits} หน่วยกิตของหลักสูตร (แนวทางจัดแผน ไม่ใช่เงื่อนไขลงทะเบียนของมหาวิทยาลัย)`;
}

export function finalYearPlanningPolicy(entryYear:number|null|undefined,requiredCredits:number) {
  const minimumEarnedCredits=Math.ceil(Math.max(0,requiredCredits)*.75);
  return {kind:'final_year' as const,entryYear:academicYear(entryYear),minimumEarnedCredits,note:{
    th:finalYearPlanningReason(minimumEarnedCredits),
    en:`The plan places advanced courses from academic year 4 or after at least ${minimumEarnedCredits} degree credits are earned. This is planning guidance; university registration requirements still apply.`,
  }};
}
