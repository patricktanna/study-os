import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../i18n.tsx';
import { changeTermLimit, mergeTermLimitDraft, termLimitsEqual, termLoadRows, type PlannedTermLoad, type TermLimits } from '../termLoads.ts';
import Icon from './Icon.tsx';

export default function TermLoadEditor({ saved, terms, currentTerm, currentRegistered, defaultRegular, summers, regularMin, regularMax, graduatingMax = 30, summerMax, graduatingSummerMax = 18, focusTerm, busy, onCancel, onSave }: {
  saved: TermLimits; terms: PlannedTermLoad[]; currentTerm: string; currentRegistered: number;
  defaultRegular: number; summers: boolean; regularMin: number; regularMax: number; graduatingMax?: number; summerMax: number; graduatingSummerMax?: number;
  focusTerm?: string; busy: boolean; onCancel: () => void; onSave: (draft: TermLimits) => Promise<boolean>;
}) {
  const { t, lang } = useT();
  const id = useId();
  const [draft, setDraft] = useState<TermLimits>(() => ({ ...saved }));
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDivElement>(null), overlay = useRef<HTMLDivElement>(null);
  const saving = useRef(false), busyRef = useRef(busy);
  const previousSaved = useRef(saved);
  busyRef.current = busy;
  useEffect(() => {
    const previous = previousSaved.current;
    if (!termLimitsEqual(previous, saved)) setDraft(local => mergeTermLimitDraft(previous, local, saved));
    previousSaved.current = saved;
  }, [saved]);
  // Keep the original rows when resetting a skipped/dropped term during this edit.
  const rows = useMemo(() => termLoadRows(terms, { ...saved, ...draft }, currentTerm, summers), [terms, saved, draft, currentTerm, summers]);
  const termName = (term: string) => {
    const [kind, yy] = term.split('/');
    return kind === 'S' ? t('trail.summerOf', { year: `25${yy}` }) : t('trail.termOf', { n: kind, year: `25${yy}` });
  };
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const background = [...document.body.children].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== overlay.current);
    const inertBefore = background.map(node => node.inert);
    background.forEach(node => { node.inert = true; }); document.body.style.overflow = 'hidden';
    const focused = dialog.current?.querySelector<HTMLSelectElement>(`select[data-term="${focusTerm ?? currentTerm}"]`);
    (focused && !focused.disabled ? focused : dialog.current)?.focus();
    focused?.scrollIntoView({ block: 'nearest' });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current && !saving.current) { event.preventDefault(); onCancel(); }
      if (event.key !== 'Tab') return;
      const elements = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? [])];
      const first = elements[0], last = elements.at(-1);
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow;
      background.forEach((node, index) => { node.inert = inertBefore[index]; }); previousFocus?.focus();
    };
  }, []);
  async function save() {
    if (busy || saving.current || termLimitsEqual(draft, saved)) return;
    saving.current = true; setFailed(false);
    try { if (await onSave({ ...draft })) onCancel(); else setFailed(true); }
    catch { setFailed(true); }
    finally { saving.current = false; }
  }
  const style = { backgroundColor: 'var(--bg-base)', borderColor: 'var(--border)', color: 'var(--text-primary)' };
  return createPortal(<div ref={overlay} className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget && !busy && !saving.current) onCancel(); }}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-hint`} tabIndex={-1} aria-busy={busy} className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl shadow-xl outline-none" style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}>
      <div className="p-4 border-b" style={{ borderColor: 'var(--border-light)' }}>
        <div className="flex items-center justify-between gap-2">
          <h2 id={`${id}-title`} className="font-semibold">{t('trail.termLoadTitle')}</h2>
          <button type="button" aria-label={t('nav.cancel')} disabled={busy} onClick={onCancel} className="min-w-11 min-h-11 rounded-xl flex items-center justify-center disabled:opacity-50"><Icon name="x" size={20} /></button>
        </div>
        <p id={`${id}-hint`} className="text-sm" style={{ color: 'var(--text-secondary)' }}>{t('trail.termLoadHint')}</p>
        <p className="text-xs mt-2" style={{ color: 'var(--text-tertiary)' }}>{t('trail.termLoadDefaults', { regular: defaultRegular, summer: summerMax })}</p>
        {(graduatingMax > regularMax || graduatingSummerMax > summerMax) && (
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            {lang === 'th'
              ? `กรณีภาคสุดท้ายที่กาขอจบ สามารถตั้งเพดานได้สูงสุด ${graduatingMax} นก. (ภาคปกติ) หรือ ${graduatingSummerMax} นก. (ภาคฤดูร้อน) · เลือกได้ 1 ภาค`
              : `Graduating term cap: up to ${graduatingMax} credits (regular) or ${graduatingSummerMax} credits (summer) · 1 term max.`}
          </p>
        )}
      </div>
      <div className="overflow-y-auto px-4">
        {rows.map(row => {
          const minRegistered = row.term === currentTerm ? currentRegistered : 0;
          const defaultLimit = row.summer ? summerMax : defaultRegular;
          const limit = draft[row.term];
          const choices = Array.from({ length: row.summer ? summerMax + 1 : regularMax - regularMin + 1 }, (_, i) => row.summer ? i : regularMin + i);
          const normalCap = row.summer ? summerMax : regularMax;
          const gradCap = row.summer ? graduatingSummerMax : graduatingMax;
          const locked = minRegistered > gradCap;
          const defaultDisabled = minRegistered > 0 && defaultLimit < minRegistered;
          const graduatingChoices = gradCap > normalCap
            ? Array.from({ length: gradCap - normalCap }, (_, i) => normalCap + 1 + i)
            : [];
          return <div key={row.term} className="py-3 border-b last:border-b-0" style={{ borderColor: 'var(--border-light)' }}>
            <label className="flex flex-wrap gap-2 items-center justify-between" htmlFor={`${id}-${row.term}`}>
              <span className="font-medium text-sm">{termName(row.term)}</span>
              <select id={`${id}-${row.term}`} data-term={row.term} value={limit ?? ''} disabled={busy || locked} onChange={event => { setDraft(changeTermLimit(draft, row.term, event.target.value, regularMax, summerMax)); setFailed(false); }} className="min-h-11 rounded-xl border px-3 text-sm max-w-full disabled:opacity-60" style={style}>
                <option value="" disabled={defaultDisabled}>{t('trail.termLoadDefault', { n: defaultLimit })}</option>
                {choices.map(n => <option key={n} value={n} disabled={n < minRegistered}>{n === 0 ? t('trail.termLoadSkip') : t('trail.credits', { n })}</option>)}
                {graduatingChoices.length > 0 && (
                  <optgroup label={lang === 'th'
                    ? (row.summer ? `ภาคฤดูร้อนที่กาขอจบ (สูงสุด ${gradCap} นก.)` : `ภาคที่คาดว่าจะจบ (กาขอจบการศึกษา)`)
                    : (row.summer ? `Graduating summer (max ${gradCap} cr.)` : `Graduating term (faculty approval)`)}>
                    {graduatingChoices.map(n => <option key={n} value={n} disabled={n < minRegistered}>{t('trail.credits', { n })} ({lang === 'th' ? 'ขอจบ' : 'graduating'})</option>)}
                  </optgroup>
                )}
              </select>
            </label>
            {limit !== undefined && limit > normalCap && (
              <p className="text-xs mt-1.5 rounded-lg px-2.5 py-1.5" style={{ color: 'var(--amber-text)', backgroundColor: 'var(--warning-bg, var(--bg-base))' }}>
                {row.summer
                  ? (lang === 'th'
                    ? `เกินเกณฑ์ปกติ ${summerMax} หน่วยกิต — สำหรับภาคฤดูร้อนที่กาขอจบการศึกษาเท่านั้น (หน่วยกิตคงเหลือทั้งหลักสูตรต้องไม่เกิน 30 นก. และลงได้สูงสุด ${graduatingSummerMax} นก.)`
                    : `Above the normal ${summerMax}-credit summer limit — for graduating summer terms only (remaining degree credits must be ≤ 30, max ${graduatingSummerMax} credits).`)
                  : (lang === 'th'
                    ? `เกินเกณฑ์ปกติ ${regularMax} หน่วยกิต — สำหรับภาคที่คาดว่าจะจบการศึกษาเท่านั้น ต้องยื่นคำร้องขออนุมัติจากคณะ (เพดานอาจต่างกันตามคณะ)`
                    : `Above the normal ${regularMax}-credit limit — graduating term only. Requires faculty approval (exact cap may vary by faculty).`)}
              </p>
            )}
            <div className="text-xs mt-1.5 flex flex-wrap gap-x-3 gap-y-1 items-center justify-between" style={{ color: 'var(--text-tertiary)' }}>
              <span>{minRegistered > 0 ? t('trail.termLoadRegistered') : row.summer && !summers ? t('trail.termLoadSummerOff') : row.planned ? t('trail.termLoadCurrentPlan', { courses: row.planned.items.length, credits: row.planned.credits }) : t('trail.termLoadNoCourses')}</span>
              {limit !== undefined && <button type="button" disabled={busy || defaultDisabled} onClick={() => { setDraft(changeTermLimit(draft, row.term, '', regularMax, summerMax)); setFailed(false); }} className="min-h-11 underline disabled:opacity-50" style={{ color: 'var(--accent-text)' }}>{t('trail.termLoadReset')}</button>}
            </div>
          </div>;
        })}
      </div>
      <div className="p-4 border-t" style={{ borderColor: 'var(--border-light)', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        {failed && <p role="alert" className="text-sm mb-3" style={{ color: 'var(--danger)' }}>{t('trail.termLoadFailed')}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" disabled={busy} onClick={onCancel} className="min-h-11 rounded-xl px-4 text-sm border disabled:opacity-50" style={style}>{t('nav.cancel')}</button>
          <button type="button" disabled={busy || termLimitsEqual(draft, saved)} onClick={save} className="min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50" style={{ backgroundColor: 'var(--accent)', color: '#fff' }}>{t(busy ? 'trail.replanning' : 'trail.termLoadSave')}</button>
        </div>
      </div>
    </div>
  </div>, document.body);
}
