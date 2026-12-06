type TrackProgramme = { tracks?: { id: string }[]; entry_from?: number | null; entry_to?: number | null; entry_from_term?: string; entry_to_term?: string; cohort_variants?: TrackProgramme[] };
const termOrder = (term:string) => term==='S'?3:term==='2'?2:1;
export function programmeCohortMatches(programme: TrackProgramme | undefined, year:number|null, term='1'):boolean {
  return !!programme && year!==null && (!programme.entry_from||year>=programme.entry_from) && (!programme.entry_to||year<=programme.entry_to)
    && (year!==programme.entry_from||termOrder(term)>=termOrder(programme.entry_from_term??'1'))
    && (year!==programme.entry_to||termOrder(term)<=termOrder(programme.entry_to_term??'S'));
}
export function programmeForYear<T extends TrackProgramme>(programme: T | undefined, year: number | null, term='1'): T | undefined {
  const variant=programme?.cohort_variants?.find(v=>programmeCohortMatches(v,year,term));
  return variant?{...programme,...variant,entry_from_term:variant.entry_from_term,entry_to_term:variant.entry_to_term,cohort_variants:undefined} as T:programme;
}
/** An older student's actual entry year must never force a recent curriculum choice. */
export function requiresProgrammeTrack(programme: TrackProgramme | undefined, year: number | null, term='1'): boolean {
  programme=programmeForYear(programme,year,term);
  return programmeCohortMatches(programme,year,term) && (programme?.tracks?.length ?? 0) > 1;
}
export function validProgrammeTrack(programme: TrackProgramme | undefined, year: number | null, track: string, term='1'): boolean {
  programme=programmeForYear(programme,year,term);
  return !requiresProgrammeTrack(programme,year,term) || !!programme?.tracks?.some(option=>option.id===track);
}
/** Navigation carries only a focus request, never a student's programme choices. */
export const TRACK_FOCUS_EVENT = 'studyos:focus-track';
let requested = false;
export function openTrackSelection() {
  requested = true;
  window.dispatchEvent(new CustomEvent('studyos:navigate', { detail: 'trail' }));
  window.dispatchEvent(new Event(TRACK_FOCUS_EVENT));
}
export function consumeTrackFocus(): boolean {
  if (!requested) return false;
  requested = false;
  return true;
}
