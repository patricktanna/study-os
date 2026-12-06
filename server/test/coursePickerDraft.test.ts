import { describe, expect, it } from 'vitest';
const helper=await import(new URL('../../client/src/coursePickerDraft.ts',import.meta.url).href) as {
  courseMatchesQuery:(course:{code:string;name_th:string;name_en?:string|null},query:string)=>boolean;
  reconcileCourseDraft:(picked:ReadonlySet<string>,available:ReadonlySet<string>)=>Set<string>;
  isBackdropClick:(event:{target:unknown;currentTarget:unknown})=>boolean;
};
describe('current-course editor with past-course history',()=>{
  it('finds handbook-style codes without changing Thai or English phrase searches',()=>{
    const course={code:'LAW1106',name_th:'ประวัติศาสตร์กฎหมายไทยและระบบกฎหมายหลัก',name_en:'Thai Legal History'};
    for(const query of ['law 1106',' LAW\t1106 ','ประวัติศาสตร์','legal history',''])expect(helper.courseMatchesQuery(course,query)).toBe(true);
    expect(helper.courseMatchesQuery(course,'LAW1103')).toBe(false);
  });
  it('retains unsaved additions and removals after history closes; drops newly passed courses',()=>{
    const draft=new Set(['LAW1106','LAW1103']);
    expect([...helper.reconcileCourseDraft(draft,new Set(['LAW1106','LAW1103','LAW1102']))]).toEqual(['LAW1106','LAW1103']);
    expect([...helper.reconcileCourseDraft(draft,new Set(['LAW1106','LAW1102']))]).toEqual(['LAW1106']);
    expect([...draft]).toEqual(['LAW1106','LAW1103']);
  });
  it('does not close the parent editor when a nested history/preview portal bubbles a click',()=>{
    const backdrop={},cancelButton={},nestedBackdrop={};
    expect(helper.isBackdropClick({target:cancelButton,currentTarget:backdrop})).toBe(false);
    expect(helper.isBackdropClick({target:nestedBackdrop,currentTarget:backdrop})).toBe(false);
    expect(helper.isBackdropClick({target:backdrop,currentTarget:backdrop})).toBe(true);
  });
});
