import { afterEach, describe, expect, it, vi } from 'vitest';
const helpers=await import(new URL('../../client/src/trackSelection.ts',import.meta.url).href) as {
  requiresProgrammeTrack:(p:unknown,year:number|null)=>boolean;
  validProgrammeTrack:(p:unknown,year:number|null,track:string)=>boolean;
  openTrackSelection:()=>void;consumeTrackFocus:()=>boolean;
};
afterEach(()=>{vi.unstubAllGlobals();helpers.consumeTrackFocus();});
const programme={entry_from:2569,entry_to:2569,tracks:[{id:'plant'},{id:'pests'}]};
describe('programme track selection',()=>{
  it('requires an actual option only for a supported multi-track programme',()=>{
    expect(helpers.requiresProgrammeTrack(programme,2569)).toBe(true);
    expect(helpers.validProgrammeTrack(programme,2569,'')).toBe(false);
    expect(helpers.validProgrammeTrack(programme,2569,'another-programme')).toBe(false);
    expect(helpers.validProgrammeTrack(programme,2569,'pests')).toBe(true);
    expect(helpers.requiresProgrammeTrack({...programme,tracks:[{id:'standard'}]},2569)).toBe(false);
    expect(helpers.requiresProgrammeTrack({tracks:[]},2569)).toBe(false);
  });
  it('does not require a recent track for an unsupported older year or before a year is known',()=>{
    for(const year of [2565,2570,null]){
      expect(helpers.requiresProgrammeTrack(programme,year)).toBe(false);
      expect(helpers.validProgrammeTrack(programme,year,'')).toBe(true);
    }
  });
  it('keeps the focus request until Trail mounts and consumes it only once',()=>{
    const target=new EventTarget(),events:string[]=[];
    target.addEventListener('studyos:navigate',e=>events.push((e as CustomEvent).detail));
    vi.stubGlobal('window',target);
    helpers.openTrackSelection();expect(events).toEqual(['trail']);
    expect(helpers.consumeTrackFocus()).toBe(true);
    expect(helpers.consumeTrackFocus()).toBe(false);
  });
});
