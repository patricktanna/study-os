import { Router, type RequestHandler } from 'express';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac } from 'node:crypto';
import type { DB } from './db.js';
import { POLICY_VERSION } from '../../client/src/legal/policy.js';

const UNKNOWN = 'Unattributed';
type Dimensions = { major: string; course: string; feature: string };
export const statsContext = new AsyncLocalStorage<Dimensions>();
export const statsEnabled = () => process.env.STATS_COLLECTION === 'on'
  && !!process.env.STATS_PRIVACY_VERSION && process.env.STATS_PRIVACY_VERSION === POLICY_VERSION
  && POLICY_VERSION > '2026-12-07';
export function recordAiDimensions(db: DB, usageId: number) {
  const context = statsContext.getStore();
  if (!statsEnabled() || !context) return;
  try { db.prepare('INSERT INTO ai_stat_dimensions VALUES (?,?,?,?)').run(usageId,context.major,context.course,context.feature); }
  catch { /* Metrics must never fail a student's AI request. */ }
}
export function featureOf(path: string) {
  const part = path.replace(/^\/api\//,'').split('/')[0];
  if (['notes','lecture-notes','lecture-annotations','sketches'].includes(part)) return 'Notes';
  if (['lectures','on-demand','official-study-notes'].includes(part)) return 'Lectures';
  if (['quiz','lecture-quizzes','flashcards'].includes(part)) return 'Quizzes';
  if (['mock','course-mocks'].includes(part)) return 'Mock exams';
  if (['trail','curriculum'].includes(part)) return 'Degree planner';
  if (['term-courses','schedule','exams','etesting','my-exams'].includes(part)) return 'Courses & exams';
  if (['study-plan','study-sessions','analytics','today','reminders'].includes(part)) return 'Study planning';
  if (['auth','profile','onboarding','privacy','ai','account'].includes(part)) return 'Account & settings';
  return path.startsWith('/api/') ? 'Other API' : 'Website';
}
export function pruneSiteStats(db:DB,now=Date.now()) {
  const before=new Date(now-90*86400000).toISOString();
  db.prepare('DELETE FROM site_stat_buckets WHERE hour<?').run(before);
}
export function statsMiddleware(db: DB, secret: string, enabled = statsEnabled): RequestHandler {
  let lastPrune = 0;
  return (req,res,next) => {
    if (!enabled() || req.path.startsWith('/stats') || req.path.startsWith('/api/owner-stats')
      || ['/api/health','/api/auth/config','/api/up'].includes(req.path)
      || (!req.path.startsWith('/api/') && req.path !== '/') || req.path.startsWith('/api/uploads')) return next();
    const started = Date.now();
    const hour = new Date(started).toISOString().slice(0,13)+':00:00.000Z';
    let major = UNKNOWN, course = UNKNOWN;
    try {
      if (req.user) major = (db.prepare('SELECT program_id FROM user_profiles WHERE user_id=?').get(req.user.id) as {program_id:string}|undefined)?.program_id || UNKNOWN;
      const candidate = req.body?.course_code ?? req.body?.courseCode ?? req.query.course_code ?? req.query.course ?? req.query.code ?? req.path.match(/\b[A-Z]{3}\d{4}\b/)?.[0];
      if (typeof candidate === 'string' && /^[A-Z]{3}\d{4}$/.test(candidate) && db.prepare('SELECT 1 FROM courses WHERE code=?').get(candidate)) course=candidate;
      if(course===UNKNOWN && req.user){
        const noteId=req.path.match(/^\/api\/notes\/([^/]+)/)?.[1] ?? req.body?.note_id ?? req.body?.noteId;
        if(typeof noteId==='string'||typeof noteId==='number')course=(db.prepare('SELECT course_code FROM notes WHERE id=? AND user_id=?').get(noteId,req.user.id) as {course_code:string}|undefined)?.course_code||UNKNOWN;
        const lectureId=req.path.match(/^\/api\/lectures\/(\d+)/)?.[1];
        if(course===UNKNOWN&&lectureId)course=(db.prepare('SELECT course_code FROM course_lectures WHERE id=?').get(lectureId) as {course_code:string}|undefined)?.course_code||UNKNOWN;
      }
    } catch { /* Unknown dimensions are explicit; never copy request content into metrics. */ }
    // Only an aggregate cardinality sketch is stored: no account IDs, hashes or cookies.
    const visitor = req.user?.id ? createHmac('sha256',secret).update('site-stats:'+req.user.id).digest() : null;
    res.once('finish',()=>{
      try {
        db.transaction(()=>{
          const feature=featureOf(req.path);
          const prior=db.prepare('SELECT visitor_sketch FROM site_stat_buckets WHERE hour=? AND major=? AND course=? AND feature=?').get(hour,major,course,feature) as {visitor_sketch:string}|undefined;
          const sketch=decodeSketch(prior?.visitor_sketch);
          if(visitor)addVisitor(sketch,visitor);
          db.prepare(`INSERT INTO site_stat_buckets VALUES (?,?,?,?,1,?,?,?,?) ON CONFLICT(hour,major,course,feature) DO UPDATE SET
            requests=requests+1,errors=errors+excluded.errors,client_errors=client_errors+excluded.client_errors,duration_ms=duration_ms+excluded.duration_ms,visitor_sketch=excluded.visitor_sketch`)
            .run(hour,major,course,feature,res.statusCode>=500?1:0,res.statusCode>=400&&res.statusCode<500?1:0,Date.now()-started,Buffer.from(sketch).toString('base64'));
          if(Date.now()-lastPrune>3600000){
            const before=new Date(Date.now()-90*86400000).toISOString();
            db.prepare('DELETE FROM site_stat_buckets WHERE hour<?').run(before);
            lastPrune=Date.now();
          }
          db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('stats_collection_started',?)").run(new Date().toISOString());
        })();
      } catch { /* Observability is best effort, never a request failure. */ }
    });
    statsContext.run({major,course,feature:featureOf(req.path)},next);
  };
}

export function decodeSketch(encoded?:string){const bytes=encoded?Buffer.from(encoded,'base64'):null;return bytes?.length===1024?new Uint8Array(bytes):new Uint8Array(1024);}
export function addVisitor(sketch:Uint8Array,digest:Buffer){
  const index=digest.readUInt16BE(0)>>>6;let rank=1;
  for(let bit=10;bit<digest.length*8;bit++){if(digest[Math.floor(bit/8)]&(1<<(7-bit%8)))break;rank++;}
  sketch[index]=Math.max(sketch[index],rank);
}
export function mergeSketch(target:Uint8Array,source:Uint8Array){for(let i=0;i<1024;i++)target[i]=Math.max(target[i],source[i]);}
export function estimateVisitors(sketch:Uint8Array){
  const m=1024;let zeros=0,sum=0;for(const rank of sketch){if(!rank)zeros++;sum+=2**(-rank);}
  const raw=(.7213/(1+1.079/m))*m*m/sum;
  return Math.round(raw<=2.5*m&&zeros?m*Math.log(m/zeros):raw);
}
export type Cadence='hourly'|'daily'|'weekly'|'monthly';
export function periodOf(utc: string, cadence: Cadence) {
  const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(utc)?utc.replace(' ','T')+'Z':utc;
  const date = new Date(new Date(normalized).getTime()+7*3600000);
  if(cadence==='weekly') date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  if(cadence==='monthly') return date.toISOString().slice(0,7)+'-01';
  return date.toISOString().slice(0,cadence==='hourly'?13:10)+(cadence==='hourly'?':00':'');
}
// Current published USD rates: a range because old records omit cache/peak billing information.
export function costRange(model:string,input:number,output:number):[number,number]|null {
  const rates = ['deepseek-flash','deepseek-v4-flash','deepseek-v4-flash-vision-exp'].includes(model)
    ? [.003,.30,.60,1.20] : model==='deepseek-v4-pro' ? [.022,1.32,1.98,3.96] : null;
  return rates ? [(input*rates[0]+output*rates[2])/1e6,(input*rates[1]+output*rates[3])/1e6] : null;
}
type Metric={visitors:number|null;requests:number;errors:number;clientErrors:number;latencyMs:number|null;aiCalls:number;inputTokens:number;outputTokens:number;costLow:number;costHigh:number;unpricedCalls:number;errorRate:number|null};
function blank():Metric {return {visitors:null,requests:0,errors:0,clientErrors:0,latencyMs:null,aiCalls:0,inputTokens:0,outputTokens:0,costLow:0,costHigh:0,unpricedCalls:0,errorRate:null};}
export function statsReport(db:DB, start:string,end:string,cadence:Cadence,filters:Partial<Dimensions>={}) {
  const from = new Date(start+'T00:00:00+07:00').toISOString();
  const to = new Date(new Date(end+'T00:00:00+07:00').getTime()+86400000).toISOString();
  const match=(d:Dimensions)=>Object.entries(filters).every(([k,v])=>!v||d[k as keyof Dimensions]===v);
  const usage=db.prepare(`SELECT a.*,COALESCE(d.major,'Unattributed') major,COALESCE(d.course,'Unattributed') course,
    COALESCE(d.feature,a.purpose,'Unattributed') feature FROM ai_usage a LEFT JOIN ai_stat_dimensions d ON d.usage_id=a.id
    WHERE julianday(a.created_at)>=julianday(?) AND julianday(a.created_at)<julianday(?)`).all(from,to) as (Dimensions&{created_at:string;model:string;input_tokens:number;output_tokens:number})[];
  const buckets=db.prepare('SELECT * FROM site_stat_buckets WHERE hour>=? AND hour<?').all(from,to) as (Dimensions&{hour:string;requests:number;errors:number;client_errors:number;duration_ms:number;visitor_sketch:string})[];
  const options = Object.fromEntries((['major','course','feature'] as const).map(k=>[k,[...new Set([...usage,...buckets].map(x=>x[k]))].sort()]));
  const total=blank(); const series=new Map<string,Metric>(); const groups={major:new Map<string,Metric>(),course:new Map<string,Metric>(),feature:new Map<string,Metric>()};
  // Include empty periods so gaps never look like uninterrupted traffic.
  for(let at=new Date(from).getTime();at<new Date(to).getTime();at+=3600000)series.set(periodOf(new Date(at).toISOString(),cadence),blank());
  const targets=(d:Dimensions,at:string)=>[total,series.get(periodOf(at,cadence))!,...(['major','course','feature'] as const).map(k=>{
    if(!groups[k].has(d[k]))groups[k].set(d[k],blank());return groups[k].get(d[k])!;
  })];
  const sketches=new Map<Metric,Uint8Array>();const durations=new Map<Metric,number>();
  for(const b of buckets.filter(match))for(const m of targets(b,b.hour)){
    m.requests+=b.requests;m.errors+=b.errors;m.clientErrors+=b.client_errors;durations.set(m,(durations.get(m)||0)+b.duration_ms);
    if(!sketches.has(m))sketches.set(m,new Uint8Array(1024));mergeSketch(sketches.get(m)!,decodeSketch(b.visitor_sketch));
  }
  for(const a of usage.filter(match))for(const m of targets(a,a.created_at)){m.aiCalls++;m.inputTokens+=a.input_tokens;m.outputTokens+=a.output_tokens;const cost=costRange(a.model,a.input_tokens,a.output_tokens);if(cost){m.costLow+=cost[0];m.costHigh+=cost[1];}else m.unpricedCalls++;}
  const begun=(db.prepare("SELECT value FROM settings WHERE key='stats_collection_started'").get() as {value:string}|undefined)?.value??null;
  for(const m of [total,...series.values(),...Object.values(groups).flatMap(g=>[...g.values()])]){m.visitors=begun?estimateVisitors(sketches.get(m)??new Uint8Array(1024)):null;m.errorRate=m.requests?m.errors/m.requests:null;m.latencyMs=m.requests?(durations.get(m)||0)/m.requests:null;}
  if(begun)for(const [period,metrics] of series)if(period<periodOf(begun,cadence))metrics.visitors=null;
  const signins=db.prepare(`SELECT COUNT(*) count FROM users WHERE julianday(last_login_at)>=julianday(?) AND julianday(last_login_at)<julianday(?)`).get(from,to) as {count:number};
  return {start,end,cadence,timezone:'Asia/Bangkok',collectionEnabled:statsEnabled(),collectionStarted:begun,total,
    series:[...series].map(([period,metrics])=>({period,...metrics})),breakdowns:Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,[...g].map(([name,metrics])=>({name,...metrics})).sort((a,b)=>b.requests+b.aiCalls-a.requests-a.aiCalls)])),options,
    labels:{major:Object.fromEntries((db.prepare('SELECT id,name_en FROM programs').all() as {id:string;name_en:string}[]).map(p=>[p.id,p.name_en||p.id])),course:Object.fromEntries((db.prepare('SELECT code,name_en FROM courses').all() as {code:string;name_en:string}[]).map(c=>[c.code,c.code+(c.name_en?' · '+c.name_en:'')]))},accountsLastSignedIn:signins.count,pricing:{checked:'2026-12-07',url:'https://api-docs.deepseek.com/quick_start/pricing/',currency:'USD'},generatedAt:new Date().toISOString()};
}
export function createSiteStatsRouter(db:DB, ownerEmails=process.env.STATS_OWNER_EMAILS??'') {
  const owners=new Set(ownerEmails.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));const router=Router();
  router.get('/owner-stats',(req,res)=>{
    res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'});
    if(!req.user)return res.status(401).json({error:'Sign in to view this dashboard.'});
    const account=db.prepare('SELECT email FROM users WHERE id=?').get(req.user.id) as {email:string}|undefined;
    if(!account||!owners.has(account.email.toLowerCase()))return res.status(403).json({error:'This dashboard is restricted to its owners.'});
    if(Object.keys(req.query).some(k=>!['start','end','cadence','major','course','feature'].includes(k)))return res.status(400).json({error:'Invalid filter'});
    const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
    const start=req.query.start??today,end=req.query.end??today,cadence=req.query.cadence??'daily';
    const validDate=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
    if(!validDate(start)||!validDate(end)||start>end||end>today||Date.parse(end)-Date.parse(start)>89*86400000||!['hourly','daily','weekly','monthly'].includes(String(cadence)))return res.status(400).json({error:'Choose a valid date range of up to 90 days, ending no later than today.'});
    const filters:Partial<Dimensions>={};for(const key of ['major','course','feature'] as const){const value=req.query[key];if(value!==undefined&&(typeof value!=='string'||value.length>160))return res.status(400).json({error:'Invalid filter'});if(value)filters[key]=value as string;}
    return res.json(statsReport(db,start,end,cadence as Cadence,filters));
  });return router;
}
