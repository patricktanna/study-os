import { afterEach, describe, expect, it, vi } from 'vitest';
type Group={id:string;name_th:string;name_en:string;maxCourses:number;limitCredits:number|null;codes:string[];passedCodes:string[]};
const {choiceQuotaWarnings}=await import(new URL('../../client/src/choiceQuotas.ts',import.meta.url).href) as {choiceQuotaWarnings:(groups:Group[],selected:Set<string>)=>(Group&{selectedCodes:string[];alreadyPassedCodes:string[];excessCourses:number})[]};
const group:Group={id:'GE_HUM',name_th:'กลุ่มมนุษยศาสตร์',name_en:'Humanities choice group',maxCourses:1,limitCredits:3,codes:['RAM1101','RAM1102','RAM1103'],passedCodes:[]};
const courses=group.codes.map((code,index)=>({code,name_th:`วิชาที่ ${index+1}`,name_en:`Course ${index+1}`}));
afterEach(()=>vi.unstubAllGlobals());

describe('degree choice quota warnings do not prevent actual registration',()=>{
  it('updates immediately as alternatives are checked and unchecked without mutating the draft',()=>{
    const selected=new Set(['RAM1101']);expect(choiceQuotaWarnings([group],selected)).toEqual([]);
    selected.add('RAM1102');selected.add('RAM1103');
    expect(choiceQuotaWarnings([group],selected)).toMatchObject([{selectedCodes:[...selected],excessCourses:2}]);
    expect([...selected]).toEqual(['RAM1101','RAM1102','RAM1103']);
    selected.delete('RAM1102');expect(choiceQuotaWarnings([group],selected)[0].excessCourses).toBe(1);
    selected.delete('RAM1103');expect(choiceQuotaWarnings([group],selected)).toEqual([]);
  });
  it('includes passed alternatives even when they are not among this term’s choices, without double counting a code',()=>{
    const passed={...group,passedCodes:['RAM1101','RAM1101']};
    const warning=choiceQuotaWarnings([passed],new Set(['RAM1102']));
    expect(warning).toMatchObject([{alreadyPassedCodes:['RAM1101'],selectedCodes:['RAM1102'],excessCourses:1}]);
    expect(choiceQuotaWarnings([passed],new Set(['RAM1101']))).toEqual([]);
    expect(choiceQuotaWarnings([passed],new Set(['RAM1101','RAM1102']))[0].excessCourses).toBe(1);
  });
  it('does not warn about history alone or unrelated courses and does not invent variable-credit limits',()=>{
    expect(choiceQuotaWarnings([{...group,passedCodes:group.codes}],new Set(['ACC1101']))).toEqual([]);
    const warning=choiceQuotaWarnings([{...group,maxCourses:2,limitCredits:null}],new Set(group.codes));
    expect(warning).toMatchObject([{maxCourses:2,limitCredits:null,excessCourses:1}]);
    expect(choiceQuotaWarnings([],new Set(group.codes))).toEqual([]);
  });
  it.each(['th','en'])('renders course names, the source count and passed occupancy in %s without a save prohibition',async lang=>{
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {ChoiceQuotaWarnings}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=>lang});
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(ChoiceQuotaWarnings,{groups:[{...group,passedCodes:['RAM1101']}],selected:new Set(['RAM1102']),courses})));
    expect(html).toContain('RAM1101');expect(html).toContain('RAM1102');
    expect(html).toContain(lang==='th'?'วิชาที่ 2':'Course 2');expect(html).toContain(lang==='th'?'กลุ่มนี้นับได้เพียง 1 วิชา (3 หน่วยกิต)':'Only one course (3 credits) counts toward this group.');
    expect(html).toContain(lang==='th'?'ยังบันทึกวิชาที่ลงทะเบียนจริงได้':'You can still save the courses you actually registered for.');
    expect(html).not.toContain('disabled');expect(html).not.toContain('count toward your degree');
  });
  it('keeps versioned variable-credit warnings scoped to the named group',async()=>{
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {ChoiceQuotaWarnings}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=> 'en'});
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(ChoiceQuotaWarnings,{groups:[{...group,limitCredits:null}],selected:new Set(group.codes),courses})));
    expect(html).toContain('Only one course counts toward this group.');expect(html).not.toContain('3 credits');expect(html).not.toContain('graduation');
    const oneCredit=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(ChoiceQuotaWarnings,{groups:[{...group,limitCredits:1}],selected:new Set(group.codes),courses})));
    expect(oneCredit).toContain('Only one course (1 credit) counts toward this group.');
  });
  it('shows actual21, applied18 and excess3 distinctly and retains passed history wording',async()=>{
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {CreditAllocationNotice}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=> 'en'});
    const allocation={passed:{registered:0,applied:0,excess:0},current:{registered:21,applied:18,excess:3},excess:[{code:'RAM1102',credits:3,phase:'current',category:'GE',group:group.id,reason:'GROUP_QUOTA'}]};
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation,phase:'current',courses})));
    expect(html).toContain('21 credits registered · 18 count toward your degree · 3 above requirements');expect(html).toContain('RAM1102');expect(html).toContain('Course 2');
    const clean=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation,phase:'passed',courses})));expect(clean).toBe('');
    const passed={...allocation,passed:{registered:9,applied:3,excess:6},excess:allocation.excess.map(row=>({...row,phase:'passed'}))};
    const recorded=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation:passed,phase:'passed',courses})));
    expect(recorded).toContain('9 passed credits recorded · 3 count toward your degree · 6 above requirements');expect(recorded).toContain('Your passed-course history and grades are kept in full.');
  });
  it.each(['th','en'])('renders an unobtrusive InfoTip on CreditAllocationNotice explaining excess credits and duplicate-entry checks in %s',async lang=>{
    const {readFileSync}=await import('node:fs');
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {CreditAllocationNotice}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=>lang});
    const allocation={passed:{registered:0,applied:0,excess:0},current:{registered:21,applied:18,excess:3},excess:[{code:'RAM1102',credits:3,phase:'current',category:'CORE',group:null,reason:'CATEGORY_CAP'}]};
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation,phase:'current',courses})));
    const expectedLabel=lang==='th'?'ทำไมถึงขึ้นว่าเกินข้อกำหนด':'Why credits show as above requirements';
    expect(html).toContain(`aria-label="${expectedLabel}"`);
    const i18n=readFileSync(new URL('../../client/src/i18n.tsx',import.meta.url),'utf8');
    if (lang==='th') {
      expect(i18n).toContain('เส้นทางที่ผ่านมา');
      expect(i18n).toContain('เทียบโอนหน่วยกิต');
      expect(i18n).toContain('เรียงตามตัวอักษรรหัสวิชา');
      expect(i18n).toContain('วิชาที่ผ่านแล้ว');
      expect(i18n).toContain('trail.creditExcessInfoBody');
    } else {
      expect(i18n).toContain('Journey so far');
      expect(i18n).toContain('Credit transfers');
      expect(i18n).toContain('alphabetically by course code');
      expect(i18n).toContain('Courses already passed');
    }
  });
  it('supports contained mode inside a bounded scroll drawer without nested maxHeight',async()=>{
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {ChoiceQuotaWarnings}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=> 'th'});
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(ChoiceQuotaWarnings,{groups:[group],selected:new Set(['RAM1101','RAM1102']),courses,contained:true})));
    expect(html).toContain('data-choice-quota-warning');
    expect(html).not.toContain('30dvh');
    expect(html).toContain('RAM1101');
    expect(html).toContain('RAM1102');
  });
  it.each(['th','en'])('surfaces unallocated passed caption and InfoTip in CreditAllocationNotice when excess is absent in %s',async lang=>{
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {CreditAllocationNotice}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=>lang});
    const courseMeta={'POL2101':{name_th:'รัฐศาสตร์เบื้องต้น',name_en:'Intro to Pol Sci',credits:3}};
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{phase:'passed',courses,unallocatedPassed:['POL2101'],courseMeta})));
    expect(html).toContain('data-unallocated-passed-notice');
    expect(html).toContain(lang==='th'?'มี 1 วิชาที่ผ่านแล้ว (3 หน่วยกิต) ยังไม่ถูกนับเข้ายอดผ่านแล้วของหลักสูตร':'1 passed course (3 credits) is not counted in the degree passed total');
    expect(html).toContain(lang==='th'?'ดูรายชื่อวิชาด้านล่าง':'See course list below');
    const expectedLabel=lang==='th'?'ทำไมบางวิชาที่ผ่านแล้วถึงยังไม่ถูกนับเข้ายอดผ่านแล้ว':'Why some passed courses are not counted toward the degree total';
    expect(html).toContain(`aria-label="${expectedLabel}"`);
    const empty=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{phase:'passed',courses,unallocatedPassed:[],courseMeta})));
    expect(empty).toBe('');
  });
  it.each(['th','en'])('renders CurriculumProgress unallocatedPassed with pill badge, chevron cue, course title and credits in %s',async lang=>{
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {CurriculumProgress}=await import(new URL('../../client/src/components/CurriculumControls.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=>lang});
    const view={
      programme:{id:'pol-pa',name_th:'รัฐศาสตร์',name_en:'Political Science',campus:'central' as const,totalCredits:129,cohort:{entryFrom:2565},sources:[]},
      tracks:[],trackId:null,cohortSupported:true,selections:{},choices:[],approvals:[],approvalOptions:[],preferences:[],
      groups:[{id:'ge',name_th:'หมวดศึกษาทั่วไป',name_en:'General Education',category:'GE',kind:'pool' as const,required:30,earned:30,complete:true,missingCodes:[],codes:[],allowed:[]}],
      courseMeta:{'POL3101':{name_th:'การบริหารงานบุคคลภาครัฐ',name_en:'Public Personnel Administration',credits:3}},
      notes:[],
      unallocatedPassed:['POL3101'],
    };
    const html=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CurriculumProgress,{view})));
    expect(html).toContain('data-unallocated-passed');
    expect(html).toContain('id="curriculum-unallocated-passed"');
    expect(html).toContain(lang==='th'?'1 วิชา · 3 นก.':'1 course · 3 cr.');
    expect(html).toContain('POL3101');
    expect(html).toContain(lang==='th'?'การบริหารงานบุคคลภาครัฐ':'Public Personnel Administration');
    expect(html).toContain('M6 9l6 6 6-6');
  });
  it.each(['th','en'])('shows clear GROUP_QUOTA and CATEGORY_QUOTA reasons on excess rows in CreditAllocationNotice (%s)',async lang=>{
    const {readFileSync}=await import('node:fs');
    const i18n=readFileSync(new URL('../../client/src/i18n.tsx',import.meta.url),'utf8');
    for (const key of ['trail.creditExcessGroupQuota','trail.creditExcessGroupQuotaNamed','trail.creditExcessCategoryQuota','trail.creditExcessCategoryQuotaGeneric','trail.creditExcessFreeExcluded']) {
      const matches=[...i18n.matchAll(new RegExp(`"${key.replace('.','\\.')}":\\s*"([^"]+)"`,'g'))];
      expect(matches,key).toHaveLength(2);
      for (const [,text] of matches) expect(text).not.toContain('Termtrail');
    }
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {CreditAllocationNotice}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=>lang});
    const allocation={
      passed:{registered:33,applied:27,excess:6},
      current:{registered:9,applied:3,excess:6},
      excess:[
        {code:'RAM1203',credits:3,phase:'passed' as const,category:'GE',group:'GE_THINK',reason:'GROUP_QUOTA' as const},
        {code:'RAM1102',credits:3,phase:'passed' as const,category:'GE',group:'CUSTOM_GRP',reason:'GROUP_QUOTA' as const},
        {code:'MGT3101',credits:3,phase:'current' as const,category:'FREE',group:null,reason:'CATEGORY_QUOTA' as const},
        {code:'MGT1001',credits:3,phase:'current' as const,category:'FREE',group:null,reason:'FREE_EXCLUDED' as const},
      ],
    };
    const extraCourses=[...courses,{code:'RAM1203',name_th:'ศาสตร์การคิดเปลี่ยนโลก',name_en:'Thinking Science'},{code:'MGT3101',name_th:'การจัดการ',name_en:'Management'},{code:'MGT1001',name_th:'ความรู้เบื้องต้นเกี่ยวกับธุรกิจ',name_en:'Intro to Business'}];
    const passedHtml=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation,phase:'passed',courses:extraCourses})));
    expect(passedHtml).toContain(lang==='th'?'(กลุ่มเลือกย่อยครบแล้ว · การคิดและเหตุผล)':'(choice group full · Thinking &amp; reasoning)');
    expect(passedHtml).toContain(lang==='th'?'(กลุ่มเลือกย่อยครบแล้ว)':'(choice group full)');
    const currentHtml=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation,phase:'current',courses:extraCourses})));
    expect(currentHtml).toContain(lang==='th'?'(หมวดวิชาเลือกเสรีครบแล้ว)':'(Free electives quota full)');
    expect(currentHtml).toContain(lang==='th'?'(หลักสูตรไม่ให้นับเป็นวิชาเลือกเสรี)':'(not eligible as Free elective in this curriculum)');
  });

  it.each(['th','en'])('surfaces locked current-term PASSED course hint in CreditAllocationNotice when excess or unallocated credits occur (%s)',async lang=>{
    const {readFileSync}=await import('node:fs');
    const i18n=readFileSync(new URL('../../client/src/i18n.tsx',import.meta.url),'utf8');
    for (const key of ['trail.creditExcessLockedPassedNote','trail.unallocatedLockedPassedNote']) {
      const matches=[...i18n.matchAll(new RegExp(`"${key.replace('.','\\.')}":\\s*"([^"]+)"`,'g'))];
      expect(matches,key).toHaveLength(2);
      for (const [,text] of matches) expect(text).not.toContain('Termtrail');
    }
    const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
    const {LanguageProvider}=await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
    const {CreditAllocationNotice}=await import(new URL('../../client/src/components/CreditWarnings.tsx',import.meta.url).href);
    vi.stubGlobal('localStorage',{getItem:()=>lang});

    const excessAlloc={
      passed:{registered:72,applied:69,excess:3},
      current:{registered:0,applied:0,excess:0},
      excess:[{code:'RAM1132',credits:3,phase:'passed' as const,category:'GE',group:'GE_ENTRE',reason:'GROUP_QUOTA' as const}],
    };
    const extraCourses=[...courses,{code:'RAM1132',name_th:'ผู้ประกอบการ',name_en:'Entrepreneurship'}];
    const excessHtml=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation:excessAlloc,phase:'passed',courses:extraCourses,lockedPassedCodes:['RAM1131']})));
    expect(excessHtml).toContain('data-locked-passed-excess-note');
    expect(excessHtml).toContain('RAM1131');
    expect(excessHtml).toContain(lang==='th'?'ปริญญา → เกรด → ผลการเรียน':'Degree → Grades → Results');

    const unallocatedHtml=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{phase:'passed',courses:extraCourses,unallocatedPassed:['RAM1132'],courseMeta:{RAM1132:{name_th:'ผู้ประกอบการ',name_en:'Entrepreneurship',credits:3}},lockedPassedCodes:['RAM1131']})));
    expect(unallocatedHtml).toContain('data-locked-passed-excess-note');
    expect(unallocatedHtml).toContain('RAM1131');

    const currentHtml=renderToStaticMarkup(createElement(LanguageProvider,null,createElement(CreditAllocationNotice,{allocation:{...excessAlloc,current:{registered:6,applied:3,excess:3},excess:[{code:'RAM1102',credits:3,phase:'current' as const,category:'GE',group:'GE_HUM',reason:'GROUP_QUOTA' as const}]},phase:'current',courses:extraCourses,lockedPassedCodes:['RAM1131']})));
    expect(currentHtml).not.toContain('data-locked-passed-excess-note');
  });
});
