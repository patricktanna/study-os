import {it,expect} from 'vitest';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
it('retires invitation addresses only after Bangkok midnight, preserving all other private settings',()=>{
 const dir=mkdtempSync(join(tmpdir(),'beta-cleanup-')),path=join(dir,'settings.env');
 const url=new URL('../../deploy/retire-beta-invitations.mjs',import.meta.url).href;
 const call=(now:string)=>execFileSync(process.execPath,['--input-type=module','-e',`import {retireBetaInvitations} from ${JSON.stringify(url)}; console.log(retireBetaInvitations(${JSON.stringify(path)},Date.parse(${JSON.stringify(now)})));`],{encoding:'utf8'}).trim();
 try {
  const before='BETA_OPENS=2026-12-07\nALLOWED_EMAILS=fixture@example.test\nSIGNUPS_CLOSED=true\nOTHER_SETTING=preserve-this\n';
  writeFileSync(path,before,{mode:0o600});
  expect(call('2026-12-06T16:59:59.999Z')).toBe('false');expect(readFileSync(path,'utf8')).toBe(before);
  expect(call('2026-12-06T17:00:00Z')).toBe('true');expect(readFileSync(path,'utf8')).toBe('BETA_OPENS=2026-12-07\nSIGNUPS_CLOSED=false\nOTHER_SETTING=preserve-this\n');
  expect(statSync(path).mode&0o777).toBe(0o600);expect(call('2026-12-07T00:00:00Z')).toBe('false');
 } finally {rmSync(dir,{recursive:true,force:true});}
});
