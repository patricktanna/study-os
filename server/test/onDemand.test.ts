import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { openDb, type DB } from '../src/db.js';
import { getOnDemandIndexMeta, importOnDemandSnapshot, lookupOnDemand, onDemandListUrl, parseOnDemandList, previousOnDemandTerm, refreshOnDemand, type OnDemandEntry, type OnDemandSnapshot } from '../src/onDemand.js';

const time = new Date('2026-12-05T11:00:00Z');
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
function entry(code = 'LAW1001', term = '2/69', overrides: Partial<OnDemandEntry> = {}): OnDemandEntry {
  return {code,term,offeringId:id(1),campus:'central',briefing:false,lectureCount:4,label:code,title:'Public course title',url:`https://ondemand.ru.ac.th/course-offerings/${id(1)}/`,...overrides};
}
function snapshot(entries: OnDemandEntry[] = [entry()], date = time): OnDemandSnapshot {
  return {version:1,attemptedAt:date.toISOString(),capturedAt:date.toISOString(),terms:['2/69','1/69'].map(term=>({term,totalOfferings:new Set(entries.filter(e=>e.term===term).map(e=>e.offeringId)).size,pages:1})),entries};
}
function page(term: string, cards: OnDemandEntry[], total=cards.length, next: number|null=null) {
  const [part,year]=term.split('/');
  return `<select id="filter-year"><option value="25${year}" selected>Year</option></select><select id="filter-term"><option value="${part.toLowerCase()}" selected>Term</option></select><span id="catalog-result-count">แสดง ${cards.length} จาก ${total} รายวิชา</span><div id="catalog-content">${cards.map(e=>`<article><span class="text-gold font-extrabold">${e.label}</span><span>${e.campus==='regional'?'ส่วนภูมิภาค':'ส่วนกลาง'}</span><span>เทอม ${term.replace('/','/25')}</span><h3><a href="/course-offerings/${e.offeringId}/">${e.title}</a></h3><span>${e.lectureCount} lessons</span></article>`).join('')}</div>${next?`<a href="?year=25${year}&amp;term=${part.toLowerCase()}&amp;page=${next}">ถัดไป ▶</a>`:''}`;
}
let db: DB;
beforeEach(()=>{db=openDb(':memory:');});
afterEach(()=>{db.close();vi.restoreAllMocks();});
function fetchPages(pages: Record<string,string>, robots='User-agent: *\nAllow: /courses/') {
  return vi.fn(async (input: string|URL|Request, init?: RequestInit) => {
    const url=String(input);
    expect(init?.redirect).toBe('error');expect(new Headers(init?.headers).get('User-Agent')).toContain('hello@termtrail.com');
    expect(init?.headers).not.toHaveProperty('Cookie');
    if(url==='https://ondemand.ru.ac.th/robots.txt') return new Response(robots,{headers:{'content-type':'text/plain'}});
    if(!(url in pages)) throw new Error('Unexpected URL '+url);
    return new Response(pages[url],{headers:{'content-type':'text/html'}});
  });
}

describe('public RU On Demand index',()=>{
  it('parses captured real HTML, exact combined codes and briefing metadata without title aliases',()=>{
    const html=readFileSync(new URL('./fixtures/on-demand/current-page.html',import.meta.url),'utf8');
    const parsed=parseOnDemandList(html,'2/69',1);
    expect(parsed.total).toBe(511);expect(parsed.offerings).toHaveLength(12);expect(parsed.nextPage).toBe(2);
    expect(parsed.entries.filter(e=>e.label==='ECO3000_ECO4229').map(e=>e.code)).toEqual(['ECO3000','ECO4229']);
    expect(parsed.entries.find(e=>e.code==='CDM4212')).toMatchObject({briefing:true,campus:'regional'});
    expect(parsed.entries.find(e=>e.code==='MMR1011')).toMatchObject({lectureCount:1,title:'(MMR1001)FUNDAMENTAL MYANMAR LANGUAGE 1'});
    expect(parsed.entries.some(e=>e.code==='MMR1001')).toBe(false);
  });
  it('splits LAW1001_LAW1101_S1 but never treats a section as a course',()=>{
    const parsed=parseOnDemandList(page('2/69',[entry('LAW1001','2/69',{label:'LAW1001_<wbr>LAW1101_S1'})]),'2/69',1);
    expect(parsed.entries.map(e=>e.code)).toEqual(['LAW1001','LAW1101']);
    expect(parsed.entries.every(e=>e.label==='LAW1001_LAW1101_S1')).toBe(true);
  });
  it('maps summer and previous academic terms explicitly',()=>{
    expect(previousOnDemandTerm('1/70')).toBe('S/69');expect(previousOnDemandTerm('S/69')).toBe('2/69');expect(previousOnDemandTerm('2/69')).toBe('1/69');
    expect(onDemandListUrl('S/69')).toContain('term=s');
    expect(parseOnDemandList(page('S/69',[entry('LAW1001','S/69')]),'S/69',1).entries[0].term).toBe('S/69');
  });
  it('fails closed on login/HTML changes, wrong terms, unexpected pagination and malformed cards',()=>{
    expect(()=>parseOnDemandList('<form>Login</form>','2/69',1)).toThrow();
    expect(()=>parseOnDemandList(page('1/69',[entry('LAW1001','1/69')]),'2/69',1)).toThrow();
    expect(()=>parseOnDemandList(page('2/69',[entry()],2,2).replace('?year=2569','https://evil.test/?year=2569'),'2/69',1)).toThrow();
    expect(()=>parseOnDemandList(page('2/69',[entry()]).replace('4 lessons','no count'),'2/69',1)).toThrow();
  });
  it('prefers current term and requested campus, preserving sections and previous fallback',()=>{
    const regional=entry('LAW1001','2/69',{offeringId:id(2),url:`https://ondemand.ru.ac.th/course-offerings/${id(2)}/`,campus:'regional',briefing:true,label:'BRIEFING_LAW1001'});
    importOnDemandSnapshot(db,snapshot([entry(),regional,entry('LAW1101','1/69'),entry('ECO1003','2/69',{lectureCount:0}),entry('ECO1003','1/69')]));
    expect(lookupOnDemand(db,'LAW1001','regional','2/69').links.map(e=>e.campus)).toEqual(['regional','central']);
    expect(lookupOnDemand(db,'LAW1001','central','2/69').links.map(e=>e.campus)).toEqual(['central','regional']);
    expect(lookupOnDemand(db,'LAW1101','central','2/69')).toMatchObject({status:'previous',currentTermVerified:true});
    expect(lookupOnDemand(db,'ECO1003','central','2/69').links[0].term).toBe('1/69');
    expect(lookupOnDemand(db,'XYZ9999','central','2/69')).toMatchObject({status:'not_found',currentTermVerified:true});
    expect(db.prepare('SELECT COUNT(*) n FROM on_demand_entries WHERE lecture_count=0').get()).toEqual({n:1});
  });
  it('retains previous-term regional videos instead of hiding them behind current-term central entries',()=>{
    const regionalPrev=entry('LAW2101','1/69',{offeringId:id(3),url:`https://ondemand.ru.ac.th/course-offerings/${id(3)}/`,campus:'regional',briefing:true,label:'BRIEFING_LAW2101'});
    const centralCurr=entry('LAW2101','2/69',{offeringId:id(4),url:`https://ondemand.ru.ac.th/course-offerings/${id(4)}/`,campus:'central',briefing:false,label:'LAW2101_S1'});
    importOnDemandSnapshot(db,snapshot([regionalPrev,centralCurr]));
    const res=lookupOnDemand(db,'LAW2101','regional','2/69');
    expect(res.status).toBe('previous');
    expect(res.links.map(e=>`${e.term}:${e.campus}`)).toEqual(['1/69:regional','2/69:central']);
  });
  it('keeps and prioritizes retake source/previous term links ahead of current term for both central and regional campuses',()=>{
    const cCurr=entry('LAW2101','2/69',{offeringId:id(1),url:`https://ondemand.ru.ac.th/course-offerings/${id(1)}/`,campus:'central',lectureCount:4,label:'LAW2101_S1'});
    const cPrev=entry('LAW2101','1/69',{offeringId:id(2),url:`https://ondemand.ru.ac.th/course-offerings/${id(2)}/`,campus:'central',lectureCount:15,label:'LAW2101_S1'});
    const rCurr=entry('LAW2101','2/69',{offeringId:id(3),url:`https://ondemand.ru.ac.th/course-offerings/${id(3)}/`,campus:'regional',briefing:true,lectureCount:2,label:'BRIEFING_LAW2101'});
    const rPrev=entry('LAW2101','1/69',{offeringId:id(4),url:`https://ondemand.ru.ac.th/course-offerings/${id(4)}/`,campus:'regional',briefing:true,lectureCount:8,label:'BRIEFING_LAW2101'});
    importOnDemandSnapshot(db,snapshot([cCurr,cPrev,rCurr,rPrev]));

    // Without retakeTerm: only current term is shown.
    expect(lookupOnDemand(db,'LAW2101','central','2/69').links.map(e=>`${e.term}:${e.campus}:${e.lectureCount}`)).toEqual(['2/69:central:4','2/69:regional:2']);

    // With retakeTerm='1/69': own-campus 1/69 comes first, then own-campus 2/69, then other-campus 1/69 and 2/69.
    const central=lookupOnDemand(db,'LAW2101','central','2/69',{retakeTerm:'1/69'});
    expect(central.retakeTerm).toBe('1/69');
    expect(central.links.map(e=>`${e.term}:${e.campus}:${e.lectureCount}`)).toEqual(['1/69:central:15','2/69:central:4','1/69:regional:8','2/69:regional:2']);

    const regional=lookupOnDemand(db,'LAW2101','regional','2/69',{retakeTerm:'1/69'});
    expect(regional.retakeTerm).toBe('1/69');
    expect(regional.links.map(e=>`${e.term}:${e.campus}:${e.lectureCount}`)).toEqual(['1/69:regional:8','2/69:regional:2','1/69:central:15','2/69:central:4']);

    // When retakeTerm='S/69' is not in the snapshot, falls back to previousTerm ('1/69') ahead of '2/69'.
    const summerRetake=lookupOnDemand(db,'LAW2101','central','2/69',{retakeTerm:'S/69'});
    expect(summerRetake.links.map(e=>`${e.term}:${e.campus}:${e.lectureCount}`)).toEqual(['1/69:central:15','2/69:central:4','1/69:regional:8','2/69:regional:2']);
  });
  it('does not claim current absence before verification or after term rollover',()=>{
    expect(lookupOnDemand(db,'LAW1001','central','2/69')).toMatchObject({status:'unverified',indexState:'unavailable',currentTermVerified:false});
    importOnDemandSnapshot(db,snapshot());
    expect(lookupOnDemand(db,'LAW1001','central','S/69')).toMatchObject({status:'previous',currentTermVerified:false});
    expect(lookupOnDemand(db,'XYZ9999','central','S/69')).toMatchObject({status:'unverified',currentTermVerified:false});
  });
  it('refreshes every page serially once and atomically installs both complete terms',async()=>{
    const fetcher=fetchPages({[onDemandListUrl('2/69')]:page('2/69',[entry()],2,2),[onDemandListUrl('2/69',2)]:page('2/69',[entry('ECO1003','2/69',{offeringId:id(2)})],2),[onDemandListUrl('1/69')]:page('1/69',[entry('LAW1001','1/69')])});
    const sleep=vi.fn(async(_ms:number)=>{});
    expect(await refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,sleep,currentTerm:'2/69'})).toMatchObject({status:'refreshed',indexState:'fresh',indexedTerms:['2/69','1/69']});
    expect(fetcher).toHaveBeenCalledTimes(4);expect(sleep).toHaveBeenCalledTimes(3);expect(sleep.mock.calls.every(c=>c[0]===1200)).toBe(true);
    expect(new Set(fetcher.mock.calls.map(c=>String(c[0]))).size).toBe(4);
    expect(db.prepare('SELECT COUNT(*) n FROM on_demand_entries').get()).toEqual({n:3});
    expect(await refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,currentTerm:'2/69'})).toMatchObject({status:'skipped'});expect(fetcher).toHaveBeenCalledTimes(4);
  });
  it('keeps last good snapshot and guards failures for 24 hours, including a restarted caller',async()=>{
    const old=new Date(time.getTime()-86400001);importOnDemandSnapshot(db,snapshot([entry()],old));
    const fetcher=fetchPages({[onDemandListUrl('2/69')]:page('2/69',[entry('NEW1001')],2,2),[onDemandListUrl('2/69',2)]:'login'});
    const options={fetch:fetcher as typeof fetch,now:()=>time,sleep:async()=>{},currentTerm:'2/69'};
    expect(await refreshOnDemand(db,options)).toMatchObject({status:'failed',indexState:'stale',indexError:'refresh_failed',lastSuccessAt:old.toISOString()});
    expect(lookupOnDemand(db,'LAW1001','central','2/69').links).toHaveLength(1);expect(lookupOnDemand(db,'NEW1001','central','2/69').links).toEqual([]);
    const after=fetcher.mock.calls.length;
    expect(await refreshOnDemand(db,{...options,now:()=>new Date(time.getTime()+86399999)})).toMatchObject({status:'skipped'});expect(fetcher).toHaveBeenCalledTimes(after);
    expect(await refreshOnDemand(db,{...options,now:()=>new Date(time.getTime()+86400000)})).toMatchObject({status:'failed'});expect(fetcher.mock.calls.length).toBeGreaterThan(after);
  });
  it('claims the daily attempt before I/O so concurrent refreshes cannot duplicate URLs',async()=>{
    let release!:()=>void;const pending=new Promise<void>(r=>{release=r;});
    const fetcher=vi.fn(async()=>{await pending;throw new Error('offline');});
    const first=refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,currentTerm:'2/69'});
    expect(stateAttempt()).toBe(time.toISOString());
    expect(await refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,currentTerm:'2/69'})).toMatchObject({status:'skipped'});
    release();expect(await first).toMatchObject({status:'failed'});expect(fetcher).toHaveBeenCalledTimes(1);
    function stateAttempt(){return getOnDemandIndexMeta(db,'2/69',time).lastAttemptAt;}
  });
  it('rejects incomplete or unstable pagination without publishing a partial index',async()=>{
    for(const ending of [page('2/69',[entry('ECO1003','2/69',{offeringId:id(2)})],3),page('2/69',[entry()],2)]){
      db.prepare('UPDATE on_demand_state SET last_attempt_at=NULL').run();
      const fetcher=fetchPages({[onDemandListUrl('2/69')]:page('2/69',[entry()],2,2),[onDemandListUrl('2/69',2)]:ending});
      expect(await refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,sleep:async()=>{},currentTerm:'2/69'})).toMatchObject({status:'failed',indexState:'unavailable'});
    }
  });
  it('honors robots exclusion and never follows course or login URLs',async()=>{
    const fetcher=fetchPages({},'User-agent: *\nDisallow: /courses/');
    expect(await refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,currentTerm:'2/69'})).toMatchObject({status:'failed'});expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('validates imports atomically and cannot roll back snapshot or attempt times',()=>{
    importOnDemandSnapshot(db,snapshot());
    expect(()=>importOnDemandSnapshot(db,snapshot([entry('LAW1001','2/69',{url:'https://evil.test/'})]))).toThrow();
    expect(()=>importOnDemandSnapshot(db,snapshot([],new Date(time.getTime()-1)))).toThrow();
    expect(lookupOnDemand(db,'LAW1001','central','2/69').links).toHaveLength(1);
    const later=new Date(time.getTime()+1000).toISOString();db.prepare('UPDATE on_demand_state SET last_attempt_at=?').run(later);
    importOnDemandSnapshot(db,snapshot());expect(getOnDemandIndexMeta(db,'2/69',time).lastAttemptAt).toBe(later);
  });
  it('fails closed instead of reporting absence when supported code labels or organizations change, while indexing Nursing as central',()=>{
    expect(()=>parseOnDemandList(page('2/69',[entry('LAW1001','2/69',{label:'NEW FORMAT'})]),'2/69',1)).toThrow('Unrecognized supported course label');
    expect(()=>parseOnDemandList(page('2/69',[entry()]).replace('ส่วนกลาง','unknown organization'),'2/69',1)).toThrow('Unknown course organization');
    const overseas=page('2/69',[entry('LAW1001','2/69',{label:'OASC_LAW1001'})]).replace('ส่วนกลาง','สาขาวิทยบริการฯ ต่างประเทศ');
    expect(parseOnDemandList(overseas,'2/69',1)).toMatchObject({total:1,entries:[]});
    const nursing=page('1/69',[entry('NUS2105','1/69',{label:'NUS2105',lectureCount:13})]).replace('ส่วนกลาง','คณะพยาบาลศาสตร์');
    expect(parseOnDemandList(nursing,'1/69',1).entries).toMatchObject([{code:'NUS2105',campus:'central',lectureCount:13}]);
  });
  it('cancels an oversized streamed response before buffering the whole body',async()=>{
    let pulled=0,cancelled=false;
    const fetcher=vi.fn(async()=>new Response(new ReadableStream({pull(controller){pulled++;controller.enqueue(new Uint8Array(1_000_001));},cancel(){cancelled=true;}}),{headers:{'content-type':'text/plain'}}));
    expect(await refreshOnDemand(db,{fetch:fetcher as typeof fetch,now:()=>time,currentTerm:'2/69'})).toMatchObject({status:'failed',indexState:'unavailable'});
    expect(cancelled).toBe(true);expect(pulled).toBeLessThanOrEqual(4);expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('requires exact unique-offering completeness including explicitly excluded organizations',()=>{
    const incomplete=snapshot();incomplete.terms[0].totalOfferings=2;
    expect(()=>importOnDemandSnapshot(db,incomplete)).toThrow('Snapshot count mismatch');
    expect(getOnDemandIndexMeta(db,'2/69',time).indexState).toBe('unavailable');
    incomplete.terms[0].excludedOfferings=1;importOnDemandSnapshot(db,incomplete);
    const duplicated=snapshot([entry(),entry('LAW1101')]);
    expect(duplicated.terms[0].totalOfferings).toBe(1);importOnDemandSnapshot(db,duplicated);
    expect(lookupOnDemand(db,'LAW1101','central','2/69').links).toHaveLength(1);
    const invalid=snapshot();invalid.terms[0].excludedOfferings=-1;
    expect(()=>importOnDemandSnapshot(db,invalid)).toThrow('Snapshot count mismatch');
  });
  it('does not clear a newer failed attempt when reimporting an older cached snapshot',()=>{
    importOnDemandSnapshot(db,snapshot());
    db.prepare("UPDATE on_demand_state SET last_attempt_at=?,last_error='refresh_failed'").run(new Date(time.getTime()+1000).toISOString());
    importOnDemandSnapshot(db,snapshot());
    expect(getOnDemandIndexMeta(db,'2/69',time)).toMatchObject({indexState:'stale',indexError:'refresh_failed'});
  });

  it('offline CLI applies only its public migration and rolls back invalid imports without touching student data',()=>{
    const dir=mkdtempSync(join(tmpdir(),'ondemand-import-'));
    try {
      for(const valid of [false,true]){
        const path=join(dir,`${valid}.sqlite`),file=join(dir,`${valid}.json`);
        const existing=new Database(path);
        existing.exec("CREATE TABLE _migrations(name TEXT PRIMARY KEY,applied_at TEXT NOT NULL); CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT); CREATE TABLE private_student_work(id TEXT PRIMARY KEY,content TEXT); INSERT INTO private_student_work VALUES('student','untouched');");existing.close();
        const input=snapshot();if(!valid)input.entries[0].url='https://invalid.test/';
        writeFileSync(file,JSON.stringify(input));
        const result=spawnSync(process.execPath,['--import','tsx',fileURLToPath(new URL('../src/onDemandImportCli.ts',import.meta.url)),'--db',path,'--snapshot',file],{encoding:'utf8'});
        expect(result.status,result.stderr).toBe(valid?0:1);
        const checked=new Database(path);
        expect(checked.prepare('SELECT * FROM private_student_work').all()).toEqual([{id:'student',content:'untouched'}]);
        expect(checked.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
        expect(checked.prepare('SELECT name FROM _migrations').all()).toEqual(valid?[{name:'078_on_demand.sql'}]:[]);
        expect(!!checked.prepare("SELECT 1 FROM sqlite_master WHERE name='on_demand_entries'").get()).toBe(valid);
        if(valid)expect(checked.prepare('SELECT COUNT(*) n FROM on_demand_entries').get()).toEqual({n:1});
        checked.close();
      }
    } finally {rmSync(dir,{recursive:true,force:true});}
  });

});
