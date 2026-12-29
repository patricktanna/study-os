import { finalYearStanding, lateStageSignals, type LateStageSignal } from '../planningStage.js';
import { allocate, allowedCodes, ruleAppliesToRequirements, type Resolved } from './requirements.js';
import type { CourseDefinition, CourseRule, CurriculumTrack, Requirement, RuleExpression } from './types.js';
import { hasEquivalentInSet } from '../courseEquivalencies.js';

export const isSeniorApproval = (approval: {id:string;name_en:string}) => approval.id==='senior-standing' || /senior standing/i.test(approval.name_en);
function approvalsIn(expression?:RuleExpression):{id:string;name_th:string;name_en:string}[] {
  if(!expression)return [];
  if('approval'in expression)return [expression.approval];
  if('concurrent'in expression)return approvalsIn(expression.concurrent);
  if('all'in expression)return expression.all.flatMap(approvalsIn);
  if('any'in expression)return expression.any.flatMap(approvalsIn);
  if('atLeast'in expression)return expression.atLeast.of.flatMap(approvalsIn);
  return [];
}
export type StagePolicy = {
  entryYear:number|null;
  requiredCredits:number;
  lateCourses:Map<string,LateStageSignal[]>;
  earlierRequired:Map<string,string[]>;
  confirmedOverrides:Set<string>;
};
export type StageContext = StagePolicy & {earnedCredits:number;standing:ReturnType<typeof finalYearStanding>;remainingEarlier:Map<string,string[]>};

/** Derived planning guidance, kept separate from the source's registration rules. */
export function createStagePolicy(input:{entryYear?:number|null;track:CurriculumTrack;selections:Record<string,string>;approvals:string[]},resolved:Resolved,courses:Map<string,CourseDefinition>):StagePolicy {
  const years=new Map<string,number>(),descendants=new Map<string,Set<string>>();
  const collect=(r:Requirement):Set<string>=>{
    const children=r.kind==='all'?r.children??[]:r.kind==='select'?r.options?.find(option=>option.id===input.selections[r.id])?.requirements??[]:[];
    const ids=new Set([r.id,...children.flatMap(child=>[...collect(child)])]);descendants.set(r.id,ids);return ids;
  };
  input.track.requirements.forEach(collect);
  const remember=(code:string,year:number)=>years.set(code,Math.min(years.get(code)??Infinity,year));
  const allowedCache = new Map<string, string[]>();
  const nonFreeLeaves = resolved.leaves.filter(leaf => leaf.category !== 'FREE' && leaf.category !== 'GE');
  for (const entry of input.track.plan) {
    if (entry.code) remember(entry.code, entry.year);
    if (entry.requirementId) {
      const ids = [...(descendants.get(entry.requirementId) ?? [entry.requirementId])];
      for (const leaf of nonFreeLeaves) {
        if (!ids.some(id => leaf.id === id || leaf.id.startsWith(id + '/'))) continue;
        let codes = allowedCache.get(leaf.id);
        if (!codes) { codes = allowedCodes(leaf, courses); allowedCache.set(leaf.id, codes); }
        for (const code of codes) remember(code, entry.year);
      }
    }
  }
  const applicable=resolved.rules.filter(rule=>ruleAppliesToRequirements(rule,resolved));
  const seniorCodes=new Set(applicable.filter(rule=>[...approvalsIn(rule.prerequisite),...approvalsIn(rule.corequisite),...(rule.consent?[rule.consent]:[])].some(isSeniorApproval)).map(rule=>rule.code));
  const maxPlanYear = Math.max(4, ...input.track.plan.map(entry => entry.year));
  const lateCourses=new Map<string,LateStageSignal[]>();
  for(const course of courses.values()){
    const planYear=years.get(course.code);
    if(maxPlanYear>4&&planYear!==undefined&&planYear<maxPlanYear)continue;
    const signals=lateStageSignals({...course,planYear,seniorStanding:seniorCodes.has(course.code)});
    if(signals.length)lateCourses.set(course.code,signals);
  }
  const approvals=new Set(input.approvals),confirmedOverrides=new Set<string>();
  for(const rule of applicable){
    const permissions=[...approvalsIn(rule.prerequisite),...approvalsIn(rule.corequisite),...(rule.consent?[rule.consent]:[])];
    // Only a real recorded course permission/status can override scheduling
    // guidance. Source PR/CR expressions still decide whether that permission is
    // sufficient (Senior Standing AND CI remains an AND, for example).
    if(permissions.some(permission=>approvals.has(permission.id)&&(isSeniorApproval(permission)||/^ci(?:-|$)/i.test(permission.id)||/^(?:instructor approval|consent of (?:the )?instructor)$/i.test(permission.name_en.trim()))))confirmedOverrides.add(rule.code);
  }
  const required=new Set(resolved.leaves.filter(r=>r.kind==='required').flatMap(r=>r.codes??[]));
  const earlierRequired=new Map<string,string[]>();
  for(const code of lateCourses.keys()){
    const year=years.get(code);
    if(year!==undefined)earlierRequired.set(code,[...required].filter(c=>c!==code&&years.has(c)&&years.get(c)!<year));
  }
  const empty=allocate(resolved,new Set(),courses);
  return {entryYear:input.entryYear??null,requiredCredits:empty.groups.reduce((sum,group)=>sum+group.required,0),lateCourses,earlierRequired,confirmedOverrides};
}

export function stageContext(policy:StagePolicy,passed:Set<string>,resolved:Resolved,courses:Map<string,CourseDefinition>,term:string,regional?:Set<string>,exemptions?:Record<string,number>):StageContext {
  const allocation=allocate(resolved,passed,courses,regional,exemptions);
  const earnedCredits=allocation.credits;
  const exemptedLeafIds=new Set(allocation.groups.filter(g=>g.complete&&(g.exemptCredits??0)>0).map(g=>g.id));
  const exemptedCodes=exemptedLeafIds.size>0
    ? new Set(resolved.leaves.filter(l=>exemptedLeafIds.has(l.id)&&l.kind==='required').flatMap(l=>l.codes??[]))
    : null;
  const remainingEarlier=new Map([...policy.earlierRequired].map(([code,earlier])=>[code,earlier.filter(c=>!hasEquivalentInSet(c,passed)&&!exemptedCodes?.has(c))]));
  return {...policy,earnedCredits,remainingEarlier,standing:finalYearStanding({entryYear:policy.entryYear,termYear:Number(term.split('/')[1]),earnedCredits,requiredCredits:policy.requiredCredits})};
}
