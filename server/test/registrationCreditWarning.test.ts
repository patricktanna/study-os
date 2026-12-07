import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import express from 'express';
import type {Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {openDb,type DB} from '../src/db.js';
import {seedDatabase} from '../src/seed.js';
import {findOrCreateUser} from '../src/auth.js';
import {createApiRouter} from '../src/api.js';
import {validateRegistration} from '../src/curriculum/service.js';
let db:DB,server:Server,base:string,user:string;
const codes=Array.from({length:12},(_,i)=>`TST${2000+i}`);
beforeAll(async()=>{
 db=openDb(':memory:');seedDatabase(db,{reset:false});
 for(const code of codes){
  db.prepare("INSERT INTO courses(code,name_th,name_en,credits,category,catalogue_only) VALUES(?,?,?,2,'FREE',1)").run(code,code,code);
  for(const table of ['term_offerings','regional_term_offerings']) db.prepare(`INSERT INTO ${table}(term_id,course_code,credits,name_en,sessions,exam_date,exam_slot) VALUES('2/69',?,2,?,'[]','2027-03-15','A')`).run(code,code);
 }
 const app=express();app.use(express.json());app.use((req,_res,next)=>{(req as any).user={id:user};next();});app.use('/api',createApiRouter(db));
 server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(()=>{server?.close();db?.close();});
async function save(selected:string[]){return fetch(base+'/api/term-courses',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({codes:selected})});}
describe('recording real registrations above the advisory credit cap',()=>{
 for(const [programme,year] of [['law','69'],['law','64'],['reg-law','69']]) it(`${programme} entry ${year}: saves all 12 courses / 24 credits, warns and retains them after reload`,async()=>{
  user=findOrCreateUser(db,{email:`cap-${programme}-${year}@test`});db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year=?,entry_term='1',onboarded=1 WHERE user_id=?").run(programme,year,user);
  const check=validateRegistration(db,user,codes);expect(check).toEqual([expect.objectContaining({kind:'credit_limit'})]);
  const saved=await save(codes);expect(saved.status).toBe(200);expect(await saved.json()).toMatchObject({creditLimit:22,chosen:codes,warnings:[{kind:'credit_limit'}]});
  const reload=await fetch(base+'/api/term-courses');const data=await reload.json() as any;expect(data.chosen).toEqual(codes);expect(data.creditLimit).toBe(22);
  expect(data.options.filter((o:any)=>codes.includes(o.code)).reduce((sum:number,o:any)=>sum+o.credits,0)).toBe(24);
  expect((await save(codes)).status).toBe(200);expect((db.prepare('SELECT COUNT(*) n FROM plan_items WHERE user_id=?').get(user) as any).n).toBe(12);
  const within=await save(codes.slice(0,11));expect(within.status).toBe(200);expect((await within.json() as any).warnings).toEqual([]);
  const invalid=await save([...codes,'XXX9999']);expect(invalid.status).toBe(400);expect((db.prepare('SELECT COUNT(*) n FROM plan_items WHERE user_id=?').get(user) as any).n).toBe(11);
 });
});

it('uses the summer advisory limit without preventing an approved summer registration',async()=>{
 user=findOrCreateUser(db,{email:'summer-cap@test'});db.prepare("UPDATE user_profiles SET university_id='ru',program_id='law',entry_year='69',entry_term='1',onboarded=1 WHERE user_id=?").run(user);
 for(const code of codes.slice(0,5))db.prepare("INSERT INTO term_offerings(term_id,course_code,credits,name_en,sessions) VALUES('S/69',?,2,?,'[]')").run(code,code);
 db.prepare("INSERT OR IGNORE INTO plan_terms(term_id,ord,max_credits) VALUES('S/69',999,9)").run();
 db.prepare("UPDATE settings SET value='S/69' WHERE key='current_term_id'").run();
 try{const response=await save(codes.slice(0,5));const body=await response.json();expect(response.status,JSON.stringify(body)).toBe(200);expect(body).toMatchObject({creditLimit:9,chosen:codes.slice(0,5),warnings:[{kind:'credit_limit'}]});}
 finally{db.prepare("UPDATE settings SET value='2/69' WHERE key='current_term_id'").run();}
});

it('exposes graduating cap and saved current-term graduating limit on /api/term-courses while keeping advisory creditLimit',async()=>{
 user=findOrCreateUser(db,{email:'graduating-cap@test'});
 db.prepare("UPDATE user_profiles SET university_id='ru',program_id='law',entry_year='69',entry_term='1',trail_term_limits=?,onboarded=1 WHERE user_id=?").run(JSON.stringify({'2/69':30}),user);
 expect((await save(codes)).status).toBe(200);
 const reload=await fetch(base+'/api/term-courses');
 const data=await reload.json() as any;
 expect(data.creditLimit).toBe(22);
 expect(data.graduatingLimit).toBe(30);
 expect(data.termLimits).toEqual({'2/69':30});
 expect(data.chosen).toEqual(codes);
});
