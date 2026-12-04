import { nextTerm, parseTerm, termIndex, CREDIT_LIMITS } from '../trail.js';
import type { CourseDefinition, CourseRule, CurriculumProgram, CurriculumTrack, MinorDefinition, RuleExpression, Requirement } from './types.js';
import { allocate, creditsOf, resolveRequirements, ruleAppliesToRequirements, type Choices, type Resolved } from './requirements.js';

export type CurriculumInput = {
  programme: CurriculumProgram; track: CurriculumTrack; courses: CourseDefinition[]; minors: MinorDefinition[];
  selections: Choices; approvals: string[]; preferences: string[];
  passed: string[]; current: string[]; registered: string[];
  currentTerm: string; firstTerm: string; targetTerm: string; summers: boolean; maxPerTerm: number;
  published?: { term: string; offered: string[]; exams: Record<string, string> };
  history: Record<string, string[]>;
  regionalCodes?: string[];
};
export type Eligibility = { eligible: boolean; reasons: string[]; conditions: string[] };
export type RuleContext = {
  passed: Set<string>; concurrent: Set<string>; registered: Set<string>; approvals: Set<string>;
  courses: Map<string, CourseDefinition>; resolved: Resolved; future: boolean;
};
function withoutCourses(resolved: Resolved, except: string[], courses: Map<string, CourseDefinition>): Resolved {
  return { ...resolved, leaves: resolved.leaves.map(r => r.kind !== 'required' ? r : { ...r, credits: Math.max(0, r.credits - creditsOf((r.codes ?? []).filter(c => except.includes(c)), courses)), codes: r.codes?.filter(c => !except.includes(c)) }) };
}
function expression(e: RuleExpression, c: RuleContext, simultaneous = false): Eligibility {
  const result = (eligible: boolean, reason = ''): Eligibility => ({ eligible, reasons: eligible ? [] : [reason], conditions: [] });
  if ('concurrent' in e) return expression(e.concurrent, c, true);
  if ('course' in e) return result(c.passed.has(e.course) || (simultaneous && c.concurrent.has(e.course)), e.course);
  if ('earnedCredits' in e) return result(creditsOf(c.passed, c.courses) >= e.earnedCredits, `ต้องผ่านอย่างน้อย ${e.earnedCredits} หน่วยกิต`);
  if ('registeredCredits' in e) {
    const r = e.registeredCredits;
    const cs = [...c.registered].filter(code => (!r.codes || r.codes.includes(code)) && (!r.prefixes || r.prefixes.some(p => code.startsWith(p))));
    return result(creditsOf(cs, c.courses) >= r.credits, `ต้องมีประวัติลงทะเบียน ${r.credits} หน่วยกิต${r.prefixes ? ' (' + r.prefixes.join(', ') + ')' : ''}`);
  }
  if ('approval' in e) {
    if (c.approvals.has(e.approval.id)) return result(true);
    return { eligible: c.future, reasons: c.future ? [] : [e.approval.name_th], conditions: [e.approval.name_th] };
  }
  if ('curriculumCompleteExcept' in e) return result(allocate(withoutCourses(c.resolved, e.curriculumCompleteExcept, c.courses), c.passed, c.courses).complete, 'ต้องผ่านวิชาอื่นตามหลักสูตรก่อนฝึกปฏิบัติ');
  const rs = 'all' in e ? e.all.map(x => expression(x, c, simultaneous)) : 'any' in e ? e.any.map(x => expression(x, c, simultaneous)) : e.atLeast.of.map(x => expression(x, c, simultaneous));
  const count = 'all' in e ? rs.length : 'any' in e ? 1 : e.atLeast.count;
  const pass = rs.filter(x => x.eligible).sort((a,b) => a.conditions.length - b.conditions.length);
  return { eligible: pass.length >= count, reasons: pass.length >= count ? [] : rs.flatMap(x => x.reasons), conditions: pass.length >= count ? pass.slice(0,count).flatMap(x => x.conditions) : [] };
}
export function checkEligibility(code: string, rules: CourseRule[], context: RuleContext, term: string): Eligibility {
  const results: Eligibility[] = [];
  for (const r of rules.filter(r => r.code === code && ruleAppliesToRequirements(r, context.resolved))) {
    if (r.blockedReason) results.push({ eligible: false, reasons: [r.blockedReason.th], conditions: [] });
    if (r.prerequisite) results.push(expression(r.prerequisite, context));
    if (r.corequisite) results.push(expression(r.corequisite, context, true));
    if (r.consent) results.push(expression({ approval: r.consent }, context));
    if (r.subjectCredits) {
      const s = r.subjectCredits;
      const codes = [...context.passed].filter(c => (!s.codes || s.codes.includes(c)) && (!s.prefixes || s.prefixes.some(p => c.startsWith(p))));
      const enough = creditsOf(codes, context.courses) >= s.credits;
      results.push({ eligible: enough, reasons: enough ? [] : [`ต้องผ่านวิชาในกลุ่มที่กำหนด ${s.credits} หน่วยกิต`], conditions: [] });
    }
    if (r.offeredTerms && !r.offeredTerms.includes(parseTerm(term).kind)) results.push({ eligible: false, reasons: ['ไม่ใช่ภาคเรียนที่หลักสูตรกำหนด'], conditions: [] });
    if (r.finalTermOnly) {
      const done = new Set([...context.passed, ...context.concurrent, code]);
      const complete = allocate(context.resolved, done, context.courses).complete;
      results.push({ eligible: complete, reasons: complete ? [] : ['เรียนได้ในภาคสุดท้ายตามเงื่อนไขหลักสูตร'], conditions: [] });
    }
  }
  return { eligible: results.every(r => r.eligible), reasons: [...new Set(results.flatMap(r => r.reasons))], conditions: [...new Set(results.flatMap(r => r.conditions))] };
}
function referenced(e?: RuleExpression): string[] {
  if (!e) return [];
  if ('concurrent' in e) return referenced(e.concurrent);
  if ('course' in e) return [e.course];
  if ('all' in e) return e.all.flatMap(referenced);
  if ('any' in e) return e.any.flatMap(referenced);
  if ('atLeast' in e) return e.atLeast.of.flatMap(referenced);
  return [];
}
export type CurriculumItem = { type: 'course'|'choice'|'free'; code: string | null; credits: number; category: string; label?: string; alternatives?: string[]; offered: number | null; of: number; confirmed?: boolean; conditions?: string[]; requirementId?: string; extra?: boolean };
export function buildCurriculumTrail(input: CurriculumInput) {
  const courses = new Map(input.courses.map(c => [c.code,c]));
  const regional = input.regionalCodes ? new Set(input.regionalCodes) : undefined;
  const resolved = resolveRequirements(input.programme, input.track, input.selections, input.minors, courses);
  const passed = new Set(input.passed), current = new Set(input.current.filter(c => !passed.has(c)));
  const actual = allocate(resolved, passed, courses, regional);
  const expected = allocate(resolved, new Set([...passed,...current]), courses, regional);
  const approvals = new Set(input.approvals);
  const preference = new Set(input.preferences);
  const plan = input.track.plan;
  // Resolve parent plan slots through the student's active option, including scoped minor leaves.
  const descendants = new Map<string, Set<string>>();
  const collect = (r: Requirement): Set<string> => {
    const children = r.kind === 'all' ? r.children ?? [] : r.kind === 'select' ? r.options?.find(o => o.id === input.selections[r.id])?.requirements ?? [] : [];
    const ids = new Set([r.id, ...children.flatMap(c => [...collect(c)])]);
    descendants.set(r.id, ids); return ids;
  };
  input.track.requirements.forEach(collect);
  const inGroup = (parent: string, leaf: string) => [...(descendants.get(parent) ?? [parent])].some(id => leaf === id || leaf.startsWith(id + '/'));
  const rankOf = (code: string, id?: string) => {
    const p = plan.find(p => p.code === code) ?? plan.find(p => p.requirementId && id && inGroup(p.requirementId,id));
    return p ? p.year*3 + (p.semester === 'S' ? 2 : Number(p.semester)-1) : 99;
  };
  const summerOnly = new Set(plan.filter(p => p.semester === 'S' && p.code).map(p => p.code!));
  const summerPools = plan.filter(p => p.semester === 'S' && p.requirementId).reduce<Record<string,number>>((a,p)=>{a[p.requirementId!]=(a[p.requirementId!]??0)+(p.credits??0);return a;},{});
  const dependencyCodes = new Set<string>();
  const mandatory = resolved.leaves.filter(r=>r.kind==='required').flatMap(r=>r.codes??[]);
  const knownInRequirements = new Set(expected.groups.flatMap(g=>g.allowed));
  const expressionCourses = (e?:RuleExpression):string[] => {
    if(!e)return [];
    if('concurrent'in e)return expressionCourses(e.concurrent);
    if('course'in e)return courses.has(e.course)?[e.course]:[];
    if('all'in e)return e.all.flatMap(expressionCourses);
    if('any'in e || 'atLeast'in e){
      const variants=('any'in e?e.any:e.atLeast.of).map(x=>({codes:expressionCourses(x),satisfied:expression(x,{passed:new Set([...passed,...current]),concurrent:new Set(),registered:new Set(input.registered),approvals,courses,resolved,future:false}).eligible}));
      const score=(cs:string[])=>cs.length===0?100000:cs.reduce((n,c)=>n+(passed.has(c)||current.has(c)?0:resolved.rules.some(r=>r.code===c&&r.blockedReason)?10000:knownInRequirements.has(c)?1:10)+(courses.get(c)?.credits??100),0);
      variants.sort((a,b)=>(a.satisfied? -1:score(a.codes))-(b.satisfied? -1:score(b.codes)));
      return variants.slice(0,'any'in e?1:e.atLeast.count).flatMap(v=>v.satisfied?[]:v.codes);
    }
    return [];
  };
  const visitDependency=(code:string,seen=new Set<string>(),bucket=dependencyCodes)=>{
    if(seen.has(code)||passed.has(code)||current.has(code))return;
    seen.add(code);
    for(const rule of resolved.rules.filter(r=>r.code===code))for(const c of [...expressionCourses(rule.prerequisite),...expressionCourses(rule.corequisite)]){
      bucket.add(c);visitDependency(c,seen,bucket);
    }
  };
  [...mandatory,...input.preferences.filter(c=>knownInRequirements.has(c))].forEach(c=>visitDependency(c));
  // Some compulsory choice pools need the same preparatory course whichever option is chosen
  // (Economics theory: ECO2121 or ECO2122 both require ECO1123). Reserve that preparation early
  // so it can count in a legal free-elective slot, without expanding every optional/free course.
  for (const group of expected.groups.filter(g=>!g.complete&&g.category!=='FREE'&&resolved.leaves.find(r=>r.id===g.id)?.kind==='pool')) {
    let shared: Set<string> | undefined;
    for (const code of group.allowed) {
      const dependencies=new Set<string>();visitDependency(code,new Set(),dependencies);
      shared=shared===undefined?dependencies:new Set([...shared].filter(c=>dependencies.has(c)));
      if(!shared.size)break;
    }
    for(const code of shared??[]){dependencyCodes.add(code);visitDependency(code);}
  }
  const historyTerms = [...new Set(Object.values(input.history).flat())];
  const recorded = { '1':0, '2':0, S:0 };
  for (const t of historyTerms) recorded[parseTerm(t).kind]++;
  const terms: { term: string; kind: '1'|'2'|'S'; max: number; credits: number; items: CurriculumItem[] }[] = [];
  const done = new Set([...passed, ...(input.firstTerm === input.currentTerm ? [] : current)]);
  const registered = new Set([...input.registered, ...done]);
  const conditional = new Set<string>();
  const max = Math.max(1,Math.min(input.maxPerTerm,CREDIT_LIMITS.regular));
  let term = input.firstTerm;
  const supplementary = new Set<string>();
  for (let n=0;n<48;n++,term=nextTerm(term,input.summers)) {
    let status = allocate(resolved,done,courses,regional);
    if (status.complete) break;
    const kind = parseTerm(term).kind, cap = kind === 'S' ? Math.min(max,CREDIT_LIMITS.summer) : max;
    const published = input.published?.term === term ? input.published : undefined;
    const offered = published ? new Set(published.offered) : null;
    const existing = term === input.currentTerm ? current : new Set<string>();
    const chosen = new Set(existing), usedExams = new Set([...existing].flatMap(c => published?.exams[c] ? [published.exams[c]] : []));
    const initialLoad = creditsOf(existing,courses);
    const items: CurriculumItem[] = []; let load = initialLoad;
    const context = (): RuleContext => ({ passed: done, concurrent: chosen, registered: new Set([...registered,...chosen]), approvals, courses, resolved, future: term !== input.currentTerm });
    const fitsOffering = (code: string) => {
      if (offered) return offered.has(code);
      if (summerOnly.has(code)) return kind === 'S';
      const history = input.history[code] ?? [];
      // A source-mandated summer placement can be planned conditionally even without a future list.
      if (kind === 'S') return Object.keys(summerPools).some(parent => status.groups.some(g => inGroup(parent,g.id) && g.allowed.includes(code))) || history.some(t => parseTerm(t).kind === kind) || resolved.rules.some(r => r.code === code && r.offeredTerms?.includes('S'));
      // Absence from one old list does not prove a course cannot run in another regular term.
      // Explicit term-only rules below remain binding; future offerings are labelled unconfirmed.
      return true;
    };
    const examFits = (code: string, local: Set<string>) => !published?.exams[code] || (!usedExams.has(published.exams[code]) && !local.has(published.exams[code]));
    function coreqBundle(code: string, seen = new Set<string>()): string[] {
      if (done.has(code) || chosen.has(code) || seen.has(code)) return [];
      seen.add(code); const bundle = [code];
      for (const r of resolved.rules.filter(r => r.code === code && r.corequisite)) {
        const add = (e: RuleExpression): string[] => {
          if (expression(e,{...context(),concurrent:new Set([...chosen,...seen])},true).eligible) return [];
          if ('concurrent' in e) return add(e.concurrent);
          if ('course' in e) return coreqBundle(e.course,seen);
          if ('all' in e) return e.all.flatMap(add);
          if ('any' in e) {
            const possibility = e.any.find(x => referenced(x).every(c => courses.has(c) && fitsOffering(c)));
            return possibility ? add(possibility) : [];
          }
          if ('atLeast' in e) return e.atLeast.of.slice(0,e.atLeast.count).flatMap(add);
          return [];
        };
        bundle.push(...add(r.corequisite!));
      }
      return [...new Set(bundle)];
    }
    // Re-evaluate after each selection so a course cannot fill two pools or overfill a capped group.
    for (let loop=0;loop<150;loop++) {
      status = allocate(resolved,new Set([...done,...chosen]),courses,regional);
      const candidates = status.groups.filter(g => !g.complete).flatMap(g => {
        const source = resolved.leaves.find(r => r.id === g.id);
        const allowed = g.missingCodes.length ? g.missingCodes : g.allowed;
        return allowed.filter(code => !done.has(code) && !chosen.has(code)).filter(code => {
          if (source?.kind !== 'required' && courses.get(code)?.credits === 0 && g.remainingCourses === 0) return false;
          if (!source || source.maxCourses !== undefined && g.codes.length >= source.maxCourses) return false;
          return source.maxCredits === undefined || g.allocatedCredits + courses.get(code)!.credits <= source.maxCredits;
        }).map(code => ({code,group:g}));
      });
      for(const code of dependencyCodes){
        if(done.has(code)||chosen.has(code)||candidates.some(c=>c.code===code)||!courses.has(code))continue;
        const existing=status.groups.find(g=>!g.complete&&g.allowed.includes(code));
        candidates.push({code,group:existing??{id:'preparatory',name_th:'วิชาเพิ่มเติมเพื่อให้ครบเงื่อนไข',name_en:'Prerequisite course',category:'FREE',required:0,earned:0,allocatedCredits:0,codes:[],missingCodes:[code],complete:false,remainingCourses:0,allowed:[code]}});
      }
      candidates.sort((a,b) => Number(dependencyCodes.has(b.code))-Number(dependencyCodes.has(a.code)) || Number(preference.has(b.code))-Number(preference.has(a.code)) || rankOf(a.code,a.group.id)-rankOf(b.code,b.group.id) || a.group.allowed.length-b.group.allowed.length || a.code.localeCompare(b.code));
      let placed = false;
      for (const candidate of candidates) {
        const {code,group} = candidate;
        if(kind!=='S'&&Object.entries(summerPools).some(([id,quota])=>{
          if(!inGroup(id,group.id))return false;
          const belongs=(key:string)=>inGroup(id,key);
          const initial=expected.groups.filter(g=>belongs(g.id)).reduce((n,g)=>n+Math.max(0,g.required-g.earned),0);
          const summerDone=terms.filter(t=>t.kind==='S').flatMap(t=>t.items).filter(i=>i.requirementId&&belongs(i.requirementId)).reduce((n,i)=>n+i.credits,0);
          const reserved=Math.max(0,Math.min(quota,initial)-summerDone);
          const remaining=status.groups.filter(g=>belongs(g.id)).reduce((n,g)=>n+Math.max(0,g.required-g.earned),0);
          return remaining-(courses.get(code)?.credits??0)<reserved;
        }))continue;
        const bundle = coreqBundle(code);
        if (!bundle.length || bundle.some(c => !courses.has(c) || !fitsOffering(c) || regional && !regional.has(c))) continue;
        const bundleCredits = creditsOf(bundle,courses);
        if (load+bundleCredits > cap) continue;
        const localExams = new Set<string>(); let noClash = true;
        for (const c of bundle) { if (!examFits(c,localExams)) noClash = false; if (published?.exams[c]) localExams.add(published.exams[c]); }
        if (!noClash) continue;
        const ctx = {...context(),concurrent:new Set([...chosen,...bundle]),registered:new Set([...registered,...chosen,...bundle])};
        const checks = bundle.map(c => checkEligibility(c,resolved.rules,ctx,term));
        if (checks.some(c => !c.eligible)) continue;
        for (let j=0;j<bundle.length;j++) {
          const c=bundle[j], course=courses.get(c)!;
          const progressGroup = status.groups.find(g => !g.complete && g.allowed.includes(c));
          const extra = !progressGroup;
          if (extra) supplementary.add(c);
          chosen.add(c);load+=course.credits;
          if(published?.exams[c])usedExams.add(published.exams[c]);
          checks[j].conditions.forEach(x => conditional.add(x));
          const hist=input.history[c]??[];
          items.push({type:progressGroup && resolved.leaves.find(r=>r.id===progressGroup.id)?.kind==='required'?'course':'choice',code:c,credits:course.credits,category:progressGroup?.category??'FREE',label:progressGroup?.name_th??'วิชาเพิ่มเติมเพื่อให้ครบเงื่อนไข',requirementId:progressGroup?.id,extra,conditions:checks[j].conditions,alternatives:c===code?group.allowed.filter(x=>x!==code&&!done.has(x)&&!chosen.has(x)).slice(0,100):[],offered:hist.length?hist.filter(t=>parseTerm(t).kind===kind).length:null,of:recorded[kind],confirmed:!!offered});
        }
        placed=true;break;
      }
      if(!placed)break;
    }
    if(items.length)terms.push({term,kind,max:cap,credits:load-initialLoad,items});
    for(const c of chosen){done.add(c);registered.add(c);}
  }
  let after = allocate(resolved,done,courses,regional);
  // A small elective can fill a spare credit in an early term, then become redundant
  // when a later whole course completes the same pool. Remove only automatic
  // suggestions whose absence leaves every later registration valid as planned.
  const protectedCourses = new Set([...passed,...current,...input.registered,...preference]);
  const canRemove = (code: string): boolean => {
    const completed = new Set([...passed,...(input.firstTerm === input.currentTerm ? [] : current)]);
    const registrations = new Set([...input.registered,...completed]);
    for (const planned of terms) {
      if (termIndex(planned.term) > termIndex(input.currentTerm)) {
        for (const c of current) { completed.add(c); registrations.add(c); }
      }
      const concurrent = new Set([
        ...(planned.term === input.currentTerm ? current : []),
        ...planned.items.flatMap(item => item.code && item.code !== code ? [item.code] : []),
      ]);
      const ctx: RuleContext = { passed:completed, concurrent, registered:new Set([...registrations,...concurrent]), approvals,courses,resolved,future:planned.term !== input.currentTerm };
      // Existing registrations are not repeated in items, but may depend on an
      // automatic co-requisite suggested for this same term.
      if (planned.term === input.currentTerm) {
        for (const existing of current) if (!checkEligibility(existing,resolved.rules,ctx,planned.term).eligible) return false;
      }
      for (const item of planned.items) {
        if (!item.code || item.code === code) continue;
        const eligibility = checkEligibility(item.code,resolved.rules,ctx,planned.term);
        if (!eligibility.eligible || eligibility.conditions.some(condition => !item.conditions?.includes(condition))) return false;
      }
      for (const c of concurrent) { completed.add(c); registrations.add(c); }
    }
    return true;
  };
  for (const code of after.unallocated) {
    if (protectedCourses.has(code) || !terms.some(t => t.items.some(i => i.code === code)) || !canRemove(code)) continue;
    const reduced = new Set(done); reduced.delete(code);
    const allocation = allocate(resolved,reduced,courses,regional);
    if (allocation.groups.some(g => {
      const before = after.groups.find(previous => previous.id === g.id)!;
      return g.earned < before.earned || g.remainingCourses > before.remainingCourses || before.complete && !g.complete;
    })) continue;
    for (const planned of terms) {
      planned.items = planned.items.filter(item => item.code !== code);
      planned.credits = planned.items.reduce((total,item) => total + item.credits,0);
    }
    done.delete(code); registered.delete(code); after = allocation;
  }
  for (let i=terms.length-1;i>=0;i--) if (!terms[i].items.length) terms.splice(i,1);
  // Pool allocations may change as the plan grows; show the final role of each
  // retained course, including necessary preparation outside the degree total.
  supplementary.clear(); conditional.clear();
  const assignedGroups = new Map(after.groups.flatMap(group => group.codes.map(code => [code,group] as const)));
  for (const item of terms.flatMap(t => t.items)) {
    if (!item.code) continue;
    const group = assignedGroups.get(item.code);
    item.extra = !group;
    item.requirementId = group?.id;
    item.category = group?.category ?? 'FREE';
    item.label = group?.name_th ?? 'วิชาเพิ่มเติม';
    item.type = group && resolved.leaves.find(r => r.id === group.id)?.kind === 'required' ? 'course' : 'choice';
    if (!group) supplementary.add(item.code);
    item.conditions?.forEach(condition => conditional.add(condition));
  }
  const finishTerm = after.complete ? (terms.at(-1)?.term ?? input.currentTerm) : null;
  const finalContext:RuleContext={passed:done,concurrent:new Set(),registered,approvals,courses,resolved,future:true};
  const unplaced=after.groups.filter(g=>!g.complete).map(g=>({code:g.missingCodes.length===1?g.missingCodes[0]:null,category:g.category,requirementId:g.id,label:g.name_th,reason:resolved.pending.some(r=>r.id===g.id)?'CHOOSE_REQUIREMENT':'ELIGIBILITY_OR_OFFERING',details:[...new Set(g.missingCodes.flatMap(c=>checkEligibility(c,resolved.rules,finalContext,term).reasons))]}));
  return {
    achievable: !!finishTerm && termIndex(finishTerm)<=termIndex(input.targetTerm),finishTerm,earliestTerm:finishTerm,target:input.targetTerm,
    credits:{total:actual.groups.reduce((n,g)=>n+g.required,0),done:actual.credits,thisTerm:Math.max(0,expected.credits-actual.credits),left:expected.remaining},
    pace:max,terms,unplaced,recorded,
    conditional:[...conditional],extraCourses:[...supplementary],groups:actual.groups,choices:resolved.choices,
    unallocatedPassed:actual.unallocated,requirementsComplete:actual.complete,
    mandatorySummer: summerOnly.size>0||Object.keys(summerPools).length>0,
  };
}
