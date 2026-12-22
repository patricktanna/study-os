import { useT } from '../i18n.tsx';
import { choiceQuotaWarnings, type ChoiceQuotaGroup, type CreditAllocation } from '../choiceQuotas.ts';
import { CourseChip } from './CourseTitle.tsx';
import { curriculumCategory } from './CurriculumControls.tsx';
import { InfoTip } from './ui.tsx';

type NamedCourse = { code: string; name_th: string; name_en: string | null };
type UnallocatedCourseMeta = Record<string, { name_th: string; name_en: string | null; credits: number }>;
const warningStyle = { borderColor: 'color-mix(in srgb, var(--amber-text) 45%, transparent)', backgroundColor: 'color-mix(in srgb, var(--amber-text) 7%, var(--bg-surface))', color: 'var(--text-primary)' };

const EXCESS_GROUP_LABELS: Record<string, [string, string]> = {
  GE_THAI: ['ภาษาไทย', 'Thai language'],
  GE_ENGLISH: ['ภาษาอังกฤษ', 'English language'],
  GE_FOREIGN: ['ภาษาต่างประเทศ', 'Foreign language'],
  GE_TECH: ['เทคโนโลยีดิจิทัล', 'Digital & information literacy'],
  GE_ADAPT: ['การพัฒนาบุคลิกภาพ', 'Adaptation & personality'],
  GE_THINK: ['การคิดและเหตุผล', 'Thinking & reasoning'],
  GE_ENTRE: ['ผู้ประกอบการ', 'Entrepreneurship'],
  GE_CITIZEN_REQ: ['คุณธรรมคู่ความรู้', 'Morality & knowledge'],
  GE_CITIZEN: ['พลเมืองและการพัฒนาที่ยั่งยืน', 'Citizenship & sustainability'],
  GE_ARTS: ['ศิลปะและวัฒนธรรม', 'Arts & culture'],
  MAJOR_ELEC: ['วิชาเอกเลือก', 'Major electives'],
};

function excessReasonLabel(
  row: CreditAllocation['excess'][number],
  lang: 'th' | 'en',
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  if (row.reason === 'FREE_EXCLUDED') {
    return t('trail.creditExcessFreeExcluded');
  }
  if (row.reason === 'GROUP_QUOTA') {
    const groupLabel = row.group ? EXCESS_GROUP_LABELS[row.group]?.[lang === 'en' ? 1 : 0] : undefined;
    return groupLabel
      ? t('trail.creditExcessGroupQuotaNamed', { group: groupLabel })
      : t('trail.creditExcessGroupQuota');
  }
  return row.category
    ? t('trail.creditExcessCategoryQuota', { category: curriculumCategory(row.category, lang) })
    : t('trail.creditExcessCategoryQuotaGeneric');
}

export function ChoiceQuotaWarnings({ groups, selected, courses, contained }: { groups: ChoiceQuotaGroup[]; selected: ReadonlySet<string>; courses: NamedCourse[]; contained?: boolean }) {
  const { t, lang } = useT();
  const warnings = choiceQuotaWarnings(groups, selected);
  if (!warnings.length) return null;
  const names = new Map(courses.map(course => [course.code, lang === 'en' && course.name_en ? course.name_en : (course.name_th || course.name_en)]));
  const courseList = (codes: string[]) => codes.map(code => `${code}${names.has(code) ? ` ${names.get(code)}` : ''}`).join(' · ');
  return <div data-choice-quota-warning role="status" aria-live="polite" className={`${contained ? '' : 'mb-3 overflow-y-auto '}rounded-xl border p-3 space-y-2`} style={contained ? warningStyle : { ...warningStyle, maxHeight: 'min(15rem, 30dvh)' }}>
    <p className="text-sm font-semibold" style={{ color: 'var(--amber-text)' }}>{t('tc.choiceQuotaTitle')}</p>
    {warnings.map(group => <div key={group.id} data-choice-group={group.id} className="text-xs space-y-1">
      <p className="font-semibold">{lang === 'en' && group.name_en ? group.name_en : (group.name_th || group.name_en)}</p>
      <p>{t(group.maxCourses === 1 ? group.limitCredits == null ? 'tc.choiceQuotaOne' : group.limitCredits === 1 ? 'tc.choiceQuotaOneCredit' : 'tc.choiceQuotaOneCredits' : group.limitCredits == null ? 'tc.choiceQuotaCount' : 'tc.choiceQuotaCredits', { n: group.maxCourses, credits: group.limitCredits ?? 0 })}</p>
      {group.alreadyPassedCodes.length > 0 && <p>{t('tc.choiceQuotaPassed', { courses: courseList(group.alreadyPassedCodes) })}</p>}
      <p>{t('tc.choiceQuotaSelected', { courses: courseList(group.selectedCodes) })}</p>
    </div>)}
    <p className="text-xs">{t('tc.choiceQuotaSaveAllowed')}</p>
  </div>;
}

const formatLockedPassedCourses = (codes: string[]) =>
  codes.length <= 5 ? codes.join(', ') : `${codes.slice(0, 5).join(', ')} (+${codes.length - 5})`;

export function CreditAllocationNotice({
  allocation,
  phase,
  courses,
  unallocatedPassed,
  courseMeta,
  lockedPassedCodes,
}: {
  allocation?: CreditAllocation;
  phase: 'passed' | 'current';
  courses: NamedCourse[];
  unallocatedPassed?: string[];
  courseMeta?: UnallocatedCourseMeta;
  lockedPassedCodes?: string[];
}) {
  const { t, lang } = useT();
  const hasLockedPassed = phase === 'passed' && !!lockedPassedCodes && lockedPassedCodes.length > 0;
  if (!allocation || allocation[phase].excess <= 0) {
    if (phase === 'passed' && unallocatedPassed && unallocatedPassed.length > 0) {
      const unallocatedCredits = unallocatedPassed.reduce((sum, code) => sum + (courseMeta?.[code]?.credits ?? 0), 0);
      const summaryKey = unallocatedCredits > 0
        ? (unallocatedPassed.length === 1 ? 'trail.unallocatedPassedSummaryOne' : 'trail.unallocatedPassedSummary')
        : (unallocatedPassed.length === 1 ? 'trail.unallocatedPassedSummaryOneNoCredits' : 'trail.unallocatedPassedSummaryNoCredits');
      return <div data-unallocated-passed-notice className="mt-3 rounded-xl border px-3 py-2.5 text-xs space-y-1" style={warningStyle}>
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold" style={{ color: 'var(--amber-text)' }}>
            {t(summaryKey, { count: unallocatedPassed.length, credits: unallocatedCredits })}
          </p>
          <InfoTip label={t('trail.unallocatedPassedInfoAria')} align="right">
            {t('trail.unallocatedPassedInfoBody')}
          </InfoTip>
        </div>
        {hasLockedPassed && (
          <p data-locked-passed-excess-note style={{ color: 'var(--text-secondary)' }}>
            {t('trail.unallocatedLockedPassedNote', { courses: formatLockedPassedCourses(lockedPassedCodes) })}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            const target = document.getElementById('curriculum-unallocated-passed') as HTMLDetailsElement | null;
            if (target) {
              target.open = true;
              target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }}
          className="font-medium underline underline-offset-2"
          style={{ color: 'var(--accent-text)' }}
        >
          {t('trail.unallocatedPassedLink')}
        </button>
      </div>;
    }
    return null;
  }
  const credits = allocation[phase];
  const excess = allocation.excess.filter(row => row.phase === phase && row.credits > 0);
  const names = new Map(courses.map(course => [course.code, lang === 'en' && course.name_en ? course.name_en : (course.name_th || course.name_en)]));
  return <div data-credit-excess={phase} className="mt-3 rounded-xl border p-3 text-sm space-y-2" style={warningStyle}>
    <div className="flex items-start justify-between gap-2">
      <p className="font-semibold" style={{ color: 'var(--amber-text)' }}>{t(phase === 'current' ? 'trail.currentCreditExcess' : 'trail.passedCreditExcess', { registered: Math.max(0, credits.registered), applied: Math.max(0, credits.applied), excess: Math.max(0, credits.excess) })}</p>
      <InfoTip label={t('trail.creditExcessInfoAria')} align="right">
        {t('trail.creditExcessInfoBody')}
      </InfoTip>
    </div>
    <p className="text-xs">{t(phase === 'current' ? 'trail.currentCreditExcessHint' : 'trail.passedCreditExcessHint')}</p>
    {hasLockedPassed && (
      <p data-locked-passed-excess-note className="text-xs" style={{ color: 'var(--text-secondary)' }}>
        {t('trail.creditExcessLockedPassedNote', { courses: formatLockedPassedCourses(lockedPassedCodes) })}
      </p>
    )}
    {excess.length > 0 && <details className="text-xs">
      <summary className="cursor-pointer min-h-8 py-1 font-medium">{t('trail.creditExcessDetails')}</summary>
      <ul className="mt-1 space-y-1.5">
        {excess.map((row, index) => <li key={`${row.code ?? row.category}-${index}`} className="flex flex-wrap gap-x-1.5 gap-y-0.5 items-baseline">
          {row.code && <CourseChip code={row.code} />}
          {row.code && names.get(row.code) && <span>{names.get(row.code)}</span>}
          <span>{t('trail.creditExcessAmount', { n: row.credits })}</span>
          <span style={{ color: 'var(--text-secondary)' }}>{excessReasonLabel(row, lang, t)}</span>
        </li>)}
      </ul>
    </details>}
  </div>;
}
