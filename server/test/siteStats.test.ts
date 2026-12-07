import { describe,it,expect,beforeAll,afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb,type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { addVisitor,estimateVisitors,mergeSketch,statsReport,periodOf,costRange,createSiteStatsRouter,statsMiddleware,pruneSiteStats,statsEnabled } from '../src/siteStats.js';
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
  for(const query of ['start=2026-02-30','start=2026-12-07&end=2026-12-06','end=2099-01-01','start=2020-01-01','cadence=evil','major[x]=bad'])expect((await fetch(url+'/api/owner-stats?'+query,{headers:{'x-test-user':owner}})).status).toBe(400);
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
  pruneSiteStats(db,Date.parse('2027-04-01T00:00:00Z'));expect(db.prepare('SELECT COUNT(*) n FROM site_stat_buckets').get()).toEqual({n:0});
 });
});
