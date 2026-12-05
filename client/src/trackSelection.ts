type TrackProgramme = { tracks?: { id: string }[]; entry_from?: number | null; entry_to?: number | null };
/** An older student's actual entry year must never force a recent curriculum choice. */
export function requiresProgrammeTrack(programme: TrackProgramme | undefined, year: number | null): boolean {
  return !!programme && year !== null && (!programme.entry_from || year >= programme.entry_from) && (!programme.entry_to || year <= programme.entry_to) && (programme.tracks?.length ?? 0) > 1;
}
export function validProgrammeTrack(programme: TrackProgramme | undefined, year: number | null, track: string): boolean {
  return !requiresProgrammeTrack(programme,year) || !!programme?.tracks?.some(option=>option.id===track);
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
