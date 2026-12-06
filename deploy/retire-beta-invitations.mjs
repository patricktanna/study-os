/** One-time launch cleanup. No mail, database access or environment values in output. */
import {readFileSync,writeFileSync,renameSync,statSync,unlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';

export function retireBetaInvitations(path,now=Date.now()) {
  const before=readFileSync(path,'utf8');
  const match=/^BETA_OPENS=["']?(\d{4}-\d{2}-\d{2})["']?\s*$/m.exec(before);
  if(!match)return false;
  const start=Date.parse(match[1]+'T00:00:00+07:00');
  if(!Number.isFinite(start)||new Date(start+7*3600_000).toISOString().slice(0,10)!==match[1]||now<start)return false;
  const after=before.split('\n').filter(line=>!/^ALLOWED_EMAILS=/.test(line)).map(line=>/^SIGNUPS_CLOSED=/.test(line)?'SIGNUPS_CLOSED=false':line).join('\n');
  if(after===before)return false;
  const temp=path+'.beta-cleanup-'+process.pid;
  try {
    writeFileSync(temp,after,{mode:statSync(path).mode&0o777,flag:'wx'});
    if(readFileSync(path,'utf8')!==before)throw new Error('Settings changed concurrently; retry cleanup.');
    renameSync(temp,path);
  } finally {try{unlinkSync(temp)}catch{}}
  return true;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { console.log(retireBetaInvitations(join(process.env.HOME,'termtrail','termtrail.env'))?'Beta invitation settings retired.':'No beta cleanup due.'); }
  catch { console.error('Beta cleanup failed; settings values were not logged.');process.exitCode=1; }
}
