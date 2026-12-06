import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { clientFallback } from '../src/clientFallback.js';

const dir=mkdtempSync(join(tmpdir(),'termtrail-shell-'));
const shell='<!doctype html><title>Termtrail test shell</title>';
let server:Server, base='';
beforeAll(async()=>{
  writeFileSync(join(dir,'index.html'),shell);
  const client=express();
  client.use(express.static(dir));
  client.use(clientFallback(join(dir,'index.html')));
  const app=express(); app.use('/termtrail',client); app.use(client);
  server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(()=>{server?.close();rmSync(dir,{recursive:true,force:true});});

const associationPaths=['/robots.txt','/sitemap.xml','/.well-known','/.well-known/assetlinks.json','/.well-known/apple-app-site-association','/apple-app-site-association'];
describe('the public app shell fallback',()=>{
  it.each(['','/termtrail'])('never serves HTML for missing association files under %s',async prefix=>{
    for(const path of associationPaths){
      const response=await fetch(base+prefix+path,{headers:{Accept:'text/html'}});
      expect(response.status).toBe(404);
      expect(response.headers.get('Content-Type')).toMatch(/^application\/json/);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toEqual({error:'not found'});
    }
  });
  it('retains normal app navigation and missing API/build-asset behavior',async()=>{
    for(const path of ['/','/notes/12','/termtrail/trail']){
      const response=await fetch(base+path);expect(response.status).toBe(200);expect(await response.text()).toBe(shell);
    }
    for(const path of ['/api/missing','/assets/old-bundle.js','/termtrail/assets/old-bundle.js']){
      const response=await fetch(base+path);expect(response.status).toBe(404);expect(await response.json()).toEqual({error:'not found'});
    }
    expect((await fetch(base+'/notes/12',{method:'POST'})).status).toBe(404);
    const entry=readFileSync(new URL('../src/index.ts',import.meta.url),'utf8');
    expect(entry).toContain('app.use(clientFallback(join(env.clientDist, "index.html")))');
  });
  it('also excludes association-file navigations from the offline app shell',()=>{
    const config=readFileSync(new URL('../../client/vite.config.ts',import.meta.url),'utf8');
    const list=/navigateFallbackDenylist: \[([^\]]*)\]/.exec(config)!;
    const patterns=list[1].split(',').map(value=>value.trim()).filter(Boolean).map(value=>new RegExp(value.slice(1,value.lastIndexOf('/'))));
    for(const prefix of ['','/termtrail'])for(const path of associationPaths) expect(patterns.some(pattern=>pattern.test(prefix+path))).toBe(true);
    expect(patterns.some(pattern=>pattern.test('/notes/12'))).toBe(false);
  });
});
