import { describe,it,expect,beforeAll,afterAll,vi } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb,type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { addVisitor,estimateVisitors,mergeSketch,statsReport,periodOf,costRange,createSiteStatsRouter,createSiteSignalsRouter,statsMiddleware,apiErrorHandler,pruneSiteStats,statsEnabled,normalizeRoute,sanitizeErrorCode,sanitizeCourseSearchQuery,sanitizeCrashPayload,readSignInPlatformsFromLogs,queryCustomerSupportStats } from '../src/siteStats.js';
import { clearCloudflareStatsCache,fetchCloudflareEdgeStats } from '../src/cloudflareStats.js';
let db:DB,server:Server,url:string,owner:string,student:string;
beforeAll(async()=>{
 db=openDb(':memory:');seedDatabase(db,{reset:false});owner=findOrCreateUser(db,{email:'owner@test'});student=findOrCreateUser(db,{email:'student@test'});
 const app=express();app.use(express.json());app.use((req,_res,next)=>{const id=req.get('x-test-user');if(id)(req as any).user={id,email:'owner@test'};next();});app.use('/api',createSiteStatsRouter(db,'owner@test'));
 app.use(statsMiddleware(db,'test-secret',()=>true));app.get('/api/quiz/success',(_req,res)=>res.json({ok:true}));app.get('/api/quiz/error',(_req,res)=>res.status(500).json({error:'private error text'}));app.get('/api/quiz/invalid',(_req,res)=>res.status(400).json({error:'bad input'}));
 server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));url='http://127.0.0.1:'+(server.address() as AddressInfo).port;
});
afterAll(()=>{server.close();db.close();});
describe('owner dashboard security and date validation',()=>{
 it('defaults to disabled measurement under the initial notice',()=>expect(statsEnabled()).toBe(false));
 it('requires a session and matches the persisted email, not request fields',async()=>{
  expect((await fetch(url+'/api/owner-stats')).status).toBe(401);
  const denied=await fetch(url+'/api/owner-stats',{headers:{'x-test-user':student}});expect(denied.status).toBe(403);expect(await denied.text()).not.toContain('inputTokens');
  const allowed=await fetch(url+'/api/owner-stats',{headers:{'x-test-user':owner}});expect(allowed.status).toBe(200);expect(allowed.headers.get('cache-control')).toContain('no-store');
 });
 it('rejects malformed, reversed, future and excessive ranges and bad cadence',async()=>{
  for(const query of ['start=2026-02-30','start=2026-12-07&end=2026-12-06','end=2099-01-01','start=2020-01-01','cadence=evil','window=12h','major[x]=bad'])expect((await fetch(url+'/api/owner-stats?'+query,{headers:{'x-test-user':owner}})).status).toBe(400);
 });
 it('supports rolling 24-hour window on /api/owner-stats',async()=>{
  const r=await fetch(url+'/api/owner-stats?window=24h&cadence=hourly',{headers:{'x-test-user':owner}});
  expect(r.status).toBe(200);
  const body=await r.json() as {series:{period:string}[];cadence:string};
  expect(body.cadence).toBe('hourly');
  expect(body.series).toHaveLength(24);
 });
 it('exposes can_view_stats on /api/auth/me only for STATS_OWNER_EMAILS',async()=>{
  const { setupAuth } = await import('../src/auth.js');
  const prev=process.env.STATS_OWNER_EMAILS;
  process.env.STATS_OWNER_EMAILS='owner@test';
  const authApp=express();
  authApp.use((req,_res,next)=>{const em=req.get('x-email');if(em)(req as any).user={id:'u',email:em};next();});
  authApp.use('/api',setupAuth(db,{signupsClosed:false,invited:new Set()}));
  const srv=authApp.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));
  const base='http://127.0.0.1:'+(srv.address() as AddressInfo).port;
  try{
   const ownerMe=await (await fetch(base+'/api/auth/me',{headers:{'x-email':'OWNER@test'}})).json() as Record<string,unknown>;
   const studentMe=await (await fetch(base+'/api/auth/me',{headers:{'x-email':'student@test'}})).json() as Record<string,unknown>;
   expect(ownerMe.can_view_stats).toBe(true);
   expect('can_view_stats' in studentMe).toBe(false);
  }finally{
   srv.close();
   if(prev===undefined)delete process.env.STATS_OWNER_EMAILS;else process.env.STATS_OWNER_EMAILS=prev;
  }
 });
});
describe('aggregate visitors and operational errors',()=>{
 it('unions repeated visitors across hours without retaining identifiers',()=>{
  const a=new Uint8Array(1024),b=new Uint8Array(1024);const hash=(x:string)=>createHash('sha256').update(x).digest();
  for(let i=0;i<1000;i++)addVisitor(a,hash('visitor-'+i));
  for(let i=500;i<1500;i++)addVisitor(b,hash('visitor-'+i));
  mergeSketch(a,b);expect(estimateVisitors(a)).toBeGreaterThan(1400);expect(estimateVisitors(a)).toBeLessThan(1600);
  const one=new Uint8Array(1024);for(let i=0;i<100;i++)addVisitor(one,hash('one'));expect(estimateVisitors(one)).toBe(1);expect(estimateVisitors(new Uint8Array(1024))).toBe(0);
 });
 it('records 5xx separately from 4xx and stores no individual request details or cookies',async()=>{
  db.prepare('DELETE FROM site_stat_buckets').run();
  for(const path of ['success','error','invalid']){const r=await fetch(url+'/api/quiz/'+path+'?course_code=LAW1102',{headers:{'x-test-user':student}});expect(r.headers.get('set-cookie')).toBeNull();await r.text();}
  const rows=db.prepare('SELECT * FROM site_stat_buckets').all() as any[];expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({course:'LAW1102',feature:'Quizzes',requests:3,errors:1,client_errors:1});
  const serialized=JSON.stringify(rows);expect(serialized).not.toContain(student);expect(serialized).not.toContain('student@test');expect(serialized).not.toContain('private error text');expect(serialized).not.toContain('/api/quiz');
 });
 it('does not collect requests or cookies when disabled',async()=>{
  const app=express();app.use(statsMiddleware(db,'secret',()=>false));app.get('/',(_req,res)=>res.send('ok'));const s=app.listen(0,'127.0.0.1');await new Promise(r=>s.once('listening',r));
  try{const before=db.prepare('SELECT SUM(requests) n FROM site_stat_buckets').get();const r=await fetch('http://127.0.0.1:'+(s.address() as AddressInfo).port);expect(r.headers.get('set-cookie')).toBeNull();expect(db.prepare('SELECT SUM(requests) n FROM site_stat_buckets').get()).toEqual(before);}finally{s.close();}
 });
});
describe('Bangkok time series and dimensions',()=>{
 it('assigns UTC midnight boundaries, Mondays and month transitions correctly',()=>{
  expect(periodOf('2026-12-06T17:00:00Z','hourly')).toBe('2026-12-07T00:00');expect(periodOf('2026-12-06T16:59:59Z','daily')).toBe('2026-12-06');
  expect(periodOf('2026-12-06T16:59:59Z','weekly')).toBe('2026-11-30');expect(periodOf('2026-11-30T17:00:00Z','monthly')).toBe('2026-12-01');expect(periodOf('2026-12-06 17:00:00','daily')).toBe('2026-12-07');
 });
 it('keeps unknown historical attribution, inclusive dates, empty intervals and filtered totals honest',()=>{
  db.exec('DELETE FROM ai_usage; DELETE FROM site_stat_buckets;');
  const ai=db.prepare("INSERT INTO ai_usage(created_at,model,purpose,input_tokens,output_tokens) VALUES(?,'deepseek-flash','note_summary',1000000,1000000)");
  const first=ai.run('2026-12-06T17:00:00Z');ai.run('2026-12-07T16:59:59Z');ai.run('2026-12-07T17:00:00Z');
  db.prepare('INSERT INTO ai_stat_dimensions VALUES(?,?,?,?)').run(first.lastInsertRowid,'law','LAW1102','Notes');
  const report=statsReport(db,'2026-12-07','2026-12-07','hourly');expect(report.total.aiCalls).toBe(2);expect(report.series).toHaveLength(24);expect(report.total.costLow).toBeCloseTo(1.206);expect(report.total.costHigh).toBeCloseTo(3);
  const filtered=statsReport(db,'2026-12-07','2026-12-07','daily',{major:'law',course:'LAW1102',feature:'Notes'});expect(filtered.total.aiCalls).toBe(1);expect(filtered.breakdowns.course).toHaveLength(1);
  db.prepare("DELETE FROM settings WHERE key='stats_collection_started'").run();expect(statsReport(db,'2026-12-07','2026-12-07','daily').total.visitors).toBeNull();
 });
 it('uses a weighted error denominator and deduplicates across buckets',()=>{
  db.exec('DELETE FROM site_stat_buckets');const sketch=new Uint8Array(1024);addVisitor(sketch,createHash('sha256').update('same account').digest());const packed=Buffer.from(sketch).toString('base64');
  const put=db.prepare('INSERT INTO site_stat_buckets VALUES(?,?,?,?,?,?,?,?,?)');put.run('2026-12-07T00:00:00.000Z','law','LAW1102','Notes',10,1,0,1000,packed);put.run('2026-12-07T01:00:00.000Z','law','LAW1102','Quizzes',2,1,0,1000,packed);
  db.prepare("INSERT OR REPLACE INTO settings VALUES('stats_collection_started','2026-12-07T00:00:00Z')").run();
  const r=statsReport(db,'2026-12-07','2026-12-07','daily');expect(r.total.errorRate).toBeCloseTo(2/12);expect(r.total.visitors).toBe(1);expect(r.total.latencyMs).toBeCloseTo(2000/12);
 });
 it('does not invent prices for unknown models and purges old aggregates',()=>{
  expect(costRange('unknown',1000,1000)).toBeNull();expect(costRange('deepseek-v4-pro',1e6,1e6)).toEqual([2.002,5.28]);
  pruneSiteStats(db,Date.parse('2027-04-01T00:00:00Z'));
  expect(db.prepare('SELECT COUNT(*) n FROM site_stat_buckets').get()).toEqual({n:0});
  expect(db.prepare('SELECT COUNT(*) n FROM site_stat_errors').get()).toEqual({n:0});
  expect(db.prepare('SELECT COUNT(*) n FROM site_stat_gaps').get()).toEqual({n:0});
  expect(db.prepare('SELECT COUNT(*) n FROM site_stat_search_misses').get()).toEqual({n:0});
  expect(db.prepare('SELECT COUNT(*) n FROM site_stat_crashes').get()).toEqual({n:0});
 });
});

describe('sitewide error hotspots, missing-course gaps and zero-result course searches',()=>{
 it('sanitizes route templates, machine error codes and course search queries without leaking PII',()=>{
  expect(normalizeRoute({baseUrl:'',path:'/api/lectures/summaries/LAW1102/12',route:undefined})).toBe('/api/lectures/summaries/:code/:id');
  expect(normalizeRoute({baseUrl:'/api',path:'/study-notes/ACC1101',route:{path:'/study-notes/:code'}} as any)).toBe('/api/study-notes/:code');
  expect(sanitizeErrorCode({code:'track_required',error:'private text'},400)).toBe('TRACK_REQUIRED');
  expect(sanitizeErrorCode({error:'free text error only'},500)).toBe('HTTP_500');
  expect(sanitizeCourseSearchQuery('  acc 1101  ')).toBe('ACC1101');
  expect(sanitizeCourseSearchQuery('ant-3057')).toBe('ANT3057');
  expect(sanitizeCourseSearchQuery('กฎหมายอาญา')).toBe('กฎหมายอาญา');
  expect(sanitizeCourseSearchQuery('student@ru.ac.th')).toBeNull();
  expect(sanitizeCourseSearchQuery('6601234567')).toBeNull();
  expect(sanitizeCourseSearchQuery('https://evil.example')).toBeNull();
  expect(sanitizeCourseSearchQuery('a')).toBeNull();
  expect(sanitizeCrashPayload({kind:'react_boundary',platform:'ios',screen:'/lectures/LAW1102?foo=bar',errorName:'TypeError!',location:'at TermCourses (https://termtrail.com/assets/index.js:42:10?token=abc)',})).toEqual({
   kind:'react_boundary',platform:'ios',screen:'/lectures/:code',errorName:'TypeError',location:'at TermCourses /assets/index.js:42:10',
  });
  expect(sanitizeCrashPayload({kind:'bad',platform:'ios'})).toBeNull();
 });

 it('records error hotspots, missing course gaps, zero-result searches and sanitized 5xx logs',async()=>{
  const errSpy=vi.spyOn(console,'error').mockImplementation(()=>{});
  const testDb=openDb(':memory:');seedDatabase(testDb,{reset:false});
  const s1=findOrCreateUser(testDb,{email:'s1@test'}),s2=findOrCreateUser(testDb,{email:'s2@test'});
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{const id=req.get('x-test-user');if(id)(req as any).user={id,email:'ignored@test'};next();});
  app.use(statsMiddleware(testDb,'diag-secret',()=>true));
  app.use('/api',createSiteSignalsRouter(testDb,'diag-secret',()=>true));
  app.get('/api/boom',()=>{throw new Error('unexpected boom');});
  app.post('/api/aborted-upload',()=>{throw new Error('Unexpected end of form');});
  app.get('/api/lectures',(_req,res)=>res.json({
   courses:[{code:'ACC1101',mine:true,lectures:[{no:1,has_summary:false}]}],
   unrecorded:[{code:'ANT3057',name_th:'มานุษยวิทยา',name_en:null}],
  }));
  app.get('/api/retake-offerings',(_req,res)=>res.json({cycle:'1/69',campus:'central',offering:null}));
  app.get('/api/study-notes/:code',(_req,res)=>res.status(404).json({code:'NOT_FOUND'}));
  app.get('/api/trail',(_req,res)=>res.json({available:false,reason:'UNSUPPORTED_COHORT'}));
  app.use('/api',apiErrorHandler);
  const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));
  const base='http://127.0.0.1:'+(srv.address() as AddressInfo).port;
  try{
   const boom=await fetch(base+'/api/boom',{headers:{'x-test-user':s1}});
   expect(boom.status).toBe(500);
   expect(boom.headers.get('x-request-id')).toMatch(/^[0-9a-f]{8}$/);
   expect(((await boom.json()) as {code:string}).code).toBe('INTERNAL_ERROR');
   const apiErrLog=errSpy.mock.calls.map(c=>String(c[0])).find(line=>line.startsWith('[StudyOS][API_ERROR] '));
   expect(apiErrLog).toBeTruthy();
   expect(apiErrLog).toContain('"/api/boom"');
   expect(apiErrLog).not.toContain('s1@test');
   expect(apiErrLog).not.toContain(s1);
   const aborted=await fetch(base+'/api/aborted-upload',{method:'POST',headers:{'x-test-user':s1}});
   expect(aborted.status).toBe(400);
   expect(((await aborted.json()) as {code:string}).code).toBe('UPLOAD_INCOMPLETE');

   for(const u of [s1,s2]){
    await fetch(base+'/api/lectures',{headers:{'x-test-user':u}});
    await fetch(base+'/api/retake-offerings?code=ANT3057',{headers:{'x-test-user':u}});
    await fetch(base+'/api/study-notes/ACC1101',{headers:{'x-test-user':u}});
    await fetch(base+'/api/trail',{headers:{'x-test-user':u}});
    const miss=await fetch(base+'/api/site-signals/course-search-miss',{method:'POST',headers:{'content-type':'application/json','x-test-user':u},body:JSON.stringify({surface:'term_courses',query:'ant 3057'})});
    expect(miss.status).toBe(204);
   }
   // PII-looking search must be silently dropped.
   await fetch(base+'/api/site-signals/course-search-miss',{method:'POST',headers:{'content-type':'application/json','x-test-user':s1},body:JSON.stringify({surface:'term_courses',query:'s1@test.com'})});
   // Client crash signal recorded & logged without PII.
   const crash=await fetch(base+'/api/site-signals/client-crash',{method:'POST',headers:{'content-type':'application/json','x-test-user':s1},body:JSON.stringify({kind:'react_boundary',platform:'ios',screen:'/exams',errorName:'TypeError',location:'ExamsScreen (/assets/index.js:12:4)'})});
   expect(crash.status).toBe(204);
   const crashLog=errSpy.mock.calls.map(c=>String(c[0])).find(line=>line.startsWith('[StudyOS][CLIENT_CRASH] '));
   expect(crashLog).toBeTruthy();
   expect(crashLog).not.toContain('s1@test');
   expect(crashLog).not.toContain(s1);

   const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
   const rep=statsReport(testDb,today,today,'daily');
   expect(rep.errorHotspots[0]).toMatchObject({method:'GET',route:'/api/boom',statusCode:500,errorCode:'INTERNAL_ERROR',occurrences:1,visitors:1});
   expect(rep.clientCrashes).toHaveLength(1);
   expect(rep.clientCrashes[0]).toMatchObject({kind:'react_boundary',platform:'ios',screen:'/exams',errorName:'TypeError',occurrences:1,visitors:1});
   expect(rep.errorHotspots.some(e=>e.route==='/api/study-notes/:code'&&e.statusCode===404&&e.errorCode==='NOT_FOUND'&&e.occurrences===2&&e.visitors===2)).toBe(true);
   expect(rep.missingData.some(g=>g.gapKind==='missing_lecture_recordings'&&g.course==='ANT3057'&&g.visitors===2)).toBe(true);
   expect(rep.missingData.some(g=>g.gapKind==='missing_lecture_summary'&&g.course==='ACC1101'&&g.visitors===2)).toBe(true);
   expect(rep.missingData.some(g=>g.gapKind==='missing_retake_offering'&&g.course==='ANT3057'&&g.visitors===2)).toBe(true);
   expect(rep.missingData.some(g=>g.gapKind==='missing_study_notes'&&g.course==='ACC1101'&&g.visitors===2)).toBe(true);
   expect(rep.missingData.some(g=>g.gapKind==='missing_curriculum'&&g.visitors===2)).toBe(true);
   expect(rep.searchMisses).toHaveLength(1);
   expect(rep.searchMisses[0]).toMatchObject({surface:'term_courses',query:'ANT3057',occurrences:2,visitors:2});
  }finally{
   srv.close();testDb.close();errSpy.mockRestore();
  }
 });

 it('ignores zero-result course search signals when stats collection is disabled',async()=>{
  const testDb=openDb(':memory:');seedDatabase(testDb,{reset:false});
  const s1=findOrCreateUser(testDb,{email:'off@test'});
  const app=express();app.use(express.json());
  app.use((req,_res,next)=>{(req as any).user={id:s1};next();});
  app.use('/api',createSiteSignalsRouter(testDb,'secret',()=>false));
  const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));
  try{
   const r=await fetch('http://127.0.0.1:'+(srv.address() as AddressInfo).port+'/api/site-signals/course-search-miss',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({surface:'term_courses',query:'ANT3057'})});
   expect(r.status).toBe(204);
   expect(testDb.prepare('SELECT COUNT(*) n FROM site_stat_search_misses').get()).toEqual({n:0});
  }finally{srv.close();testDb.close();}
 });
});

describe('Cloudflare edge traffic analytics',()=>{
 it('enforces owner auth on /api/owner-stats/cloudflare and reports unconfigured cleanly',async()=>{
  expect((await fetch(url+'/api/owner-stats/cloudflare')).status).toBe(401);
  expect((await fetch(url+'/api/owner-stats/cloudflare',{headers:{'x-test-user':student}})).status).toBe(403);
  const ok=await fetch(url+'/api/owner-stats/cloudflare',{headers:{'x-test-user':owner}});
  expect(ok.status).toBe(200);
  expect(ok.headers.get('cache-control')).toContain('no-store');
  const body=await ok.json() as {available:boolean;configured:boolean};
  expect(body.available).toBe(false);
  expect(body.configured).toBe(false);
 });

 it('parses hourly GraphQL buckets, caches responses, and clamps retention errors',async()=>{
  clearCloudflareStatsCache();
  let calls=0;
  const mockFetch=(async(_u:unknown,init?:RequestInit)=>{
   calls++;
   const reqBody=JSON.parse(String(init?.body)) as {variables:{since:string}};
   if(reqBody.variables.since.startsWith('2026-10-')){
    return new Response(JSON.stringify({errors:[{message:'cannot request data older than 30 days'}]}),{status:200});
   }
   return new Response(JSON.stringify({
    data:{viewer:{zones:[{
     series:[{
      dimensions:{datetime:'2026-12-07T02:00:00Z'},
      uniq:{uniques:42},
      sum:{requests:300,pageViews:80,bytes:5242880,cachedRequests:120,responseStatusMap:[{edgeResponseStatus:200,requests:280},{edgeResponseStatus:304,requests:10},{edgeResponseStatus:404,requests:8},{edgeResponseStatus:502,requests:2}]},
     }],
     totals:[{
      uniq:{uniques:42},
      sum:{requests:300,pageViews:80,bytes:5242880,cachedRequests:120,responseStatusMap:[{edgeResponseStatus:200,requests:280},{edgeResponseStatus:304,requests:10},{edgeResponseStatus:404,requests:8},{edgeResponseStatus:502,requests:2}]},
     }],
    }]}},
   }),{status:200});
  }) as unknown as typeof fetch;

  const r1=await fetchCloudflareEdgeStats('2026-12-07','2026-12-07','hourly',{zoneId:'zone-1',token:'tok-1',fetcher:mockFetch,now:Date.parse('2026-12-07T05:00:00Z')});
  expect(r1.available).toBe(true);
  if(r1.available){
   expect(r1.total).toMatchObject({uniques:42,requests:300,pageViews:80,cachedRequests:120,status2xx:280,status3xx:10,status4xx:8,status5xx:2});
   expect(r1.total.cacheRatio).toBeCloseTo(0.4);
   expect(r1.total.errorRate5xx).toBeCloseTo(2/300);
   expect(r1.series.find(s=>s.period==='2026-12-07T09:00')).toMatchObject({uniques:42,requests:300,status5xx:2});
  }
  // Second call within TTL hits memory cache.
  await fetchCloudflareEdgeStats('2026-12-07','2026-12-07','hourly',{zoneId:'zone-1',token:'tok-1',fetcher:mockFetch,now:Date.parse('2026-12-07T05:01:00Z')});
  expect(calls).toBe(1);

  // Older than 30-day retention automatically clamps & retries.
  const clamped=await fetchCloudflareEdgeStats('2026-10-01','2026-12-07','daily',{zoneId:'zone-1',token:'tok-1',fetcher:mockFetch,now:Date.parse('2026-12-07T05:00:00Z'),bypassCache:true});
  expect(clamped.available).toBe(true);
  if(clamped.available){
   expect(clamped.effectiveStart).toBe('2026-11-08');
   expect(clamped.note).toContain('30-day retention');
  }

  // Rolling 24-hour exactWindow passes exact ISO bounds and yields 24 hourly buckets.
  const win=await fetchCloudflareEdgeStats('2026-12-06','2026-12-07','hourly',{
   zoneId:'zone-1',token:'tok-1',fetcher:mockFetch,now:Date.parse('2026-12-07T05:00:00Z'),bypassCache:true,
   exactWindow:{from:'2026-12-06T06:00:00.000Z',to:'2026-12-07T06:00:00.000Z'},
  });
  expect(win.available).toBe(true);
  if(win.available){
   expect(win.granularity).toBe('hourly');
   expect(win.series).toHaveLength(24);
   expect(win.series[0]?.period).toBe('2026-12-06T13:00');
   expect(win.series.at(-1)?.period).toBe('2026-12-07T12:00');
  }
 });

 it('reports aggregate account, DAU/MAU, session, and per-hour login/signup counts', () => {
  const db = openDb(':memory:');
  db.prepare(`DELETE FROM users`).run();
  const now = new Date();
  const isoNow = now.toISOString();
  const isoOld = new Date(now.getTime() - 10 * 86400000).toISOString();
  const bkkToday = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  db.prepare(`INSERT INTO users (id, email, created_at, last_login_at) VALUES (?, ?, ?, ?)`).run('u1', 'u1@test.local', isoNow, isoNow);
  db.prepare(`INSERT INTO users (id, email, created_at, last_login_at) VALUES (?, ?, ?, ?)`).run('u2', 'u2@test.local', isoOld, isoOld);
  db.prepare(`INSERT INTO user_profiles (user_id, faculty_id, program_id, entry_year, onboarded) VALUES ('u1', 'fac-law', 'law', '69', 1), ('u2', NULL, NULL, NULL, 0)`).run();
  db.prepare(`INSERT OR IGNORE INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 0, 21)`).run();
  db.prepare(`INSERT OR IGNORE INTO courses (code, name_th, credits, category) VALUES ('LAW1101', 'หลักกฎหมายมหาชน', 3, 'MAJOR_REQ')`).run();
  db.prepare(`INSERT INTO plan_items (user_id, term_id, course_code) VALUES ('u1', '2/69', 'LAW1101')`).run();
  db.prepare(`INSERT INTO sessions (sid, data, expires) VALUES ('s1', '{}', ?), ('s2', '{}', ?)`).run(Date.now() + 60000, Date.now() - 60000);

  const report = statsReport(db, bkkToday, bkkToday, 'hourly');
  expect(report.accounts.total).toBe(2);
  expect(report.accounts.onboarded).toBe(1);
  expect(report.accounts.newInRange).toBe(1);
  expect(report.accounts.dau).toBe(1);
  expect(report.accounts.mau).toBe(2);
  expect(report.accounts.activeSessions).toBe(1);
  expect(report.series.reduce((sum, r) => sum + (r.loggedInUsers ?? 0), 0)).toBe(1);
  expect(report.series.reduce((sum, r) => sum + (r.signups ?? 0), 0)).toBe(1);
  expect(report.series.at(-1)?.totalAccounts).toBe(2);
  expect(Math.max(...report.series.map((r) => r.active24h ?? 0))).toBeGreaterThanOrEqual(1);
  expect(report.majorDistribution).toMatchObject({ totalProfiles: 2, selectedTotal: 1, unsetCount: 1 });
  expect(report.majorDistribution.majors[0]).toMatchObject({ id: 'law', users: 1 });
  expect(report.userInsights.entryYears).toEqual([{ year: '69', users: 1 }, { year: 'unset', users: 1 }]);
  expect(report.userInsights.adoption).toMatchObject({ totalUsers: 2, onboarded: 1, withCourses: 1 });
  expect(report.userInsights.topCourses[0]).toMatchObject({ code: 'LAW1101', students: 1 });
  expect(JSON.stringify(report)).not.toContain('u1@test.local');
  expect(report.labelsTh).toBeTruthy();
  expect(report.signInPlatforms.linkedAccounts.total).toBe(2);
 });

 it('aggregates completed sign-ins by platform and Bangkok day from rotated server logs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'termtrail-signin-logs-'));
  try {
   writeFileSync(join(dir, 'termtrail.out.2026-12-08.log'), [
    '[StudyOS] sign-in 2026-12-08T03:00:00.000Z iOS browser: app: sheet opened, to Google',
    '[StudyOS] sign-in 2026-12-08T03:00:05.000Z iOS app web view: app: code redeemed',
    '[StudyOS] sign-in 2026-12-08T04:00:00.000Z iOS app web view: apple native: signed in',
    '[StudyOS] sign-in 2026-12-08T05:00:00.000Z Android: web: back from Google, signed in',
    '[StudyOS] sign-in 2026-12-08T06:00:00.000Z desktop: web: back from Google, signed in',
   ].join('\n'));
   writeFileSync(join(dir, 'termtrail.out.log'), [
    '[StudyOS] sign-in 2026-12-09T02:00:00.000Z iOS app web view: app: code redeemed',
    '[StudyOS] sign-in 2026-12-09T02:05:00.000Z iOS browser: web: back from Google, signed in',
   ].join('\n'));

   const fromMs = Date.parse('2026-12-09T00:00:00+07:00');
   const toMs = Date.parse('2026-12-10T00:00:00+07:00');
   const res = readSignInPlatformsFromLogs(dir, fromMs, toMs);
   expect(res.inRange).toEqual({ total: 2, iosApp: 1, iosAppGoogle: 1, iosAppApple: 0, iosWeb: 1, androidApp: 0, androidWeb: 0, desktopWeb: 0 });
   expect(res.allTime).toEqual({ total: 6, iosApp: 3, iosAppGoogle: 2, iosAppApple: 1, iosWeb: 1, androidApp: 0, androidWeb: 1, desktopWeb: 1 });
   expect(res.daily.map((d) => [d.date, d.iosApp, d.total])).toEqual([
    ['2026-12-08', 2, 4],
    ['2026-12-09', 1, 2],
   ]);
  } finally {
   rmSync(dir, { recursive: true, force: true });
  }
 });

 it('aggregates customer support KPIs, escalations, deployments, and peak hours with zero PII', () => {
  const memDb = openDb(':memory:');
  const dir = mkdtempSync(join(tmpdir(), 'termtrail-support-queue-'));
  const queuePath = join(dir, 'build_queue.jsonl');
  try {
   const nowMs = Date.parse('2026-12-09T06:00:00.000Z'); // 13:00 BKK
   const fromMs = Date.parse('2026-12-09T00:00:00+07:00');
   const toMs = Date.parse('2026-12-10T00:00:00+07:00');

   // c1: resolved in 1 turn (first reply 30s, final reply 120s), plus an earlier sticker & auto_ack
   // c2: replied > 30m ago (counts as awaitingFollowUp escalation)
   // c3: open > 15m ago (counts as staleOpen escalation)
   // c4: replied 5m ago (active, NOT escalated yet)
   memDb.prepare(`INSERT INTO line_support_contacts (source_id, source_type, display_name, status, last_message_at, unread_count) VALUES
     ('U_secret_1', 'user', 'Secret Student A', 'resolved', '2026-12-09T03:02:00.000Z', 0),
     ('U_secret_2', 'user', 'Secret Student B', 'replied',  '2026-12-09T04:00:00.000Z', 0),
     ('U_secret_3', 'user', 'Secret Student C', 'open',     '2026-12-09T05:30:00.000Z', 1),
     ('U_secret_4', 'user', 'Secret Student D', 'replied',  '2026-12-09T05:55:00.000Z', 0)
   `).run();

   memDb.prepare(`INSERT INTO line_support_messages (source_id, direction, message_type, text, created_at) VALUES
     ('U_secret_1', 'inbound',  'sticker',  '[sticker]',          '2026-12-09T02:50:00.000Z'),
     ('U_secret_1', 'inbound',  'text',     'Private msg one',    '2026-12-09T03:00:00.000Z'),
     ('U_secret_1', 'outbound', 'auto_ack', 'Auto ack',           '2026-12-09T03:00:02.000Z'),
     ('U_secret_1', 'outbound', 'text',     'First reply',        '2026-12-09T03:00:30.000Z'),
     ('U_secret_1', 'outbound', 'text',     'Fix deployed',       '2026-12-09T03:02:00.000Z'),
     ('U_secret_1', 'outbound', 'auto_welcome', 'You are welcome!', '2026-12-09T03:20:00.000Z'),
     ('U_secret_2', 'inbound',  'image',    '[image]',            '2026-12-09T03:55:00.000Z'),
     ('U_secret_2', 'outbound', 'text',     'Checking with boss', '2026-12-09T03:56:00.000Z'),
     ('U_secret_3', 'inbound',  'text',     'Hello anyone there', '2026-12-09T05:30:00.000Z'),
     ('U_secret_4', 'inbound',  'text',     'Need deploy',        '2026-12-09T05:54:00.000Z'),
     ('U_secret_4', 'outbound', 'text',     'Working on it',      '2026-12-09T05:55:00.000Z')
   `).run();

   writeFileSync(queuePath, [
    JSON.stringify({ id: 'q1', status: 'done', kind: 'bug', source_id: 'U_secret_1', title: 'Private bug title', created_at: '2026-12-09T03:00:30.000Z', updated_at: '2026-12-09T03:02:00.000Z' }),
    JSON.stringify({ id: 'q2', status: 'needs_review', kind: 'feature', source_id: 'U_secret_2', student_message: 'Secret request', created_at: '2026-12-09T04:00:00.000Z', updated_at: '2026-12-09T04:05:00.000Z' }),
    JSON.stringify({ id: 'q3', status: 'pending', kind: 'data', source_id: 'U_secret_4', created_at: '2026-12-09T05:55:00.000Z', updated_at: '2026-12-09T05:55:00.000Z' }),
   ].join('\n'));

   const support = queryCustomerSupportStats(memDb, fromMs, toMs, 'daily', ['2026-12-09'], nowMs, queuePath);
   expect(support.inRange.contacts).toBe(4);
   expect(support.inRange.resolved).toBe(1);
   expect(support.inRange.replied).toBe(2);
   expect(support.inRange.open).toBe(1);
   expect(support.inRange.resolutionRate).toBeCloseTo(0.25);
   expect(support.inRange.handledRate).toBeCloseTo(0.75);
   // First replies: 30s (c1, ignoring 2s auto_ack), 60s (c2), 60s (c4) -> avg 50s, median 60s
   expect(support.inRange.avgFirstReplySec).toBe(50);
   expect(support.inRange.medianFirstReplySec).toBe(60);
   // Resolutions: 120s (c1), 60s (c2), 60s (c4) -> avg 80s, median 60s
   expect(support.inRange.avgResolutionSec).toBe(80);
   expect(support.inRange.medianResolutionSec).toBe(60);
   expect(support.inRange.autoAcks).toBe(1);
   // Escalations: 1 staleOpen (c3) + 1 queueNeedsReview (q2) + 0 stuckTickets = 2 (replied/waiting-on-student c2 & c4 are NOT escalations!)
   expect(support.inRange.staleOpen).toBe(1);
   expect(support.inRange.awaitingFollowUp).toBe(1);
   expect(support.inRange.queueNeedsReview).toBe(1);
   expect(support.inRange.stuckTickets).toBe(0);
   expect(support.inRange.needsEscalation).toBe(2);
   // Deployments: 3 total (1 done in 90s, 1 pending, 1 needs_review)
   expect(support.inRange.deployments).toMatchObject({ total: 3, done: 1, pending: 1, inProgress: 0, needsReview: 1, stuck: 0, avgDeploySec: 90, byKind: { bug: 1, feature: 1, data: 1 } });
   expect(support.inRange.messageTypes).toEqual({ text: 3, image: 1, sticker: 1, video: 0, other: 0 });
   // 03:00Z = 10:00 BKK (2 inbound: sticker at 02:50Z=09:50 BKK, text at 03:00Z=10:00 BKK, image at 03:55Z=10:55 BKK)
   expect(support.inRange.hourlyBkk[9]).toBe(1);
   expect(support.inRange.hourlyBkk[10]).toBe(2);
   expect(support.inRange.hourlyBkk[12]).toBe(2);

   // Strictly zero PII in output
   const serialized = JSON.stringify(support);
   for (const secret of ['U_secret_1', 'Secret Student A', 'Private msg one', 'Private bug title', 'Secret request']) {
    expect(serialized).not.toContain(secret);
   }
  } finally {
   memDb.close();
   rmSync(dir, { recursive: true, force: true });
  }
 });
});
