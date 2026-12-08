import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

type State={available:boolean;version:string|null;busy:boolean;error:string|null};
type Updates={startAppUpdates:(version:string,base?:string)=>()=>void;appUpdateState:()=>State;reloadUpdatedApp:()=>Promise<void>;updateWouldInterruptWork:()=>boolean};
const oldVersion='a'.repeat(20),newVersion='b'.repeat(20);
class Worker extends EventTarget { state='activated';postMessage=vi.fn(); }
class Registration extends EventTarget { active:Worker|null=new Worker();installing:Worker|null=null;waiting:Worker|null=null;update=vi.fn(async()=>{}); }
class Workers extends EventTarget { controller:Worker|null;register=vi.fn(async()=>registration);constructor(){super();this.controller=registration.active;} }
let registration:Registration,workers:Workers,updates:Updates,stop:()=>void,now:number,serverVersion:string,indexVersion:string;
let browser:EventTarget&{location:{reload:ReturnType<typeof vi.fn>};setInterval:typeof setInterval;clearInterval:typeof clearInterval};
let page:EventTarget&{visibilityState:string;querySelectorAll:()=>unknown[]};
let online:{onLine:boolean;serviceWorker?:Workers};let editors:unknown[];let request:ReturnType<typeof vi.fn>;
async function settled(){await new Promise(resolve=>setTimeout(resolve,0));await new Promise(resolve=>setTimeout(resolve,0));}
beforeEach(async()=>{
  vi.resetModules();now=1_000_000;vi.spyOn(Date,'now').mockImplementation(()=>now);
  registration=new Registration();workers=new Workers();serverVersion=oldVersion;indexVersion=oldVersion;editors=[];
  browser=Object.assign(new EventTarget(),{location:{reload:vi.fn()},setInterval,clearInterval});
  page=Object.assign(new EventTarget(),{visibilityState:'visible',querySelectorAll:()=>editors});online={onLine:true,serviceWorker:workers};
  vi.stubGlobal('window',browser);vi.stubGlobal('document',page);vi.stubGlobal('navigator',online);
  request=vi.fn(async(url:string)=>url.endsWith('app-version.json')?new Response(JSON.stringify({version:serverVersion}),{headers:{'content-type':'application/json'}}):new Response(`<html><head><meta name="app-version" content="${indexVersion}"></head></html>`));
  vi.stubGlobal('fetch',request);
  updates=await import(new URL('../../client/src/serviceWorkerUpdates.ts',import.meta.url).href) as Updates;
});
afterEach(()=>{stop?.();vi.unstubAllGlobals();vi.restoreAllMocks();});
function start(){stop=updates.startAppUpdates(oldVersion);}

describe('new app files require an explicit safe page reload',()=>{
  it('does not prompt on first install or same-version worker swaps, and never auto-reloads when a newer worker takes control',async()=>{
    workers.controller=null;registration.active=null;start();await settled();
    workers.controller=new Worker();workers.dispatchEvent(new Event('controllerchange'));await settled();
    expect(updates.appUpdateState().available).toBe(false);
    // Worker swap while page is ALREADY on the latest version must NOT show a reload popup.
    workers.controller=new Worker();workers.dispatchEvent(new Event('controllerchange'));await settled();
    expect(updates.appUpdateState().available).toBe(false);
    // Worker swap when a genuinely newer version is deployed announces without auto-reloading.
    serverVersion=newVersion;indexVersion=newVersion;
    workers.controller=new Worker();workers.dispatchEvent(new Event('controllerchange'));await settled();
    expect(updates.appUpdateState()).toMatchObject({available:true,version:newVersion});expect(browser.location.reload).not.toHaveBeenCalled();
  });
  it('does not prompt for a waiting worker when already running the latest version, and clears stale prompts if versions match',async()=>{
    registration.waiting=new Worker();start();await settled();
    expect(updates.appUpdateState().available).toBe(false);
    serverVersion=newVersion;now+=61_000;browser.dispatchEvent(new Event('focus'));await settled();
    expect(updates.appUpdateState()).toMatchObject({available:true,version:newVersion});
    serverVersion=oldVersion;now+=61_000;browser.dispatchEvent(new Event('focus'));await settled();
    expect(updates.appUpdateState()).toMatchObject({available:false,version:null,error:null});
  });
  it('detects a newer deterministic version after resume, throttles checks and leaves offline work intact',async()=>{
    start();await settled();expect(updates.appUpdateState().available).toBe(false);
    serverVersion=newVersion;browser.dispatchEvent(new Event('focus'));await settled();expect(request).toHaveBeenCalledTimes(1);
    now+=61_000;page.visibilityState='hidden';page.dispatchEvent(new Event('visibilitychange'));await settled();expect(request).toHaveBeenCalledTimes(1);
    page.visibilityState='visible';page.dispatchEvent(new Event('visibilitychange'));await settled();
    expect(updates.appUpdateState()).toMatchObject({available:true,version:newVersion});expect(browser.location.reload).not.toHaveBeenCalled();
    online.onLine=false;now+=61_000;browser.dispatchEvent(new Event('online'));await settled();expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0][1]).toMatchObject({cache:'no-store',credentials:'omit'});
  });
  it('reloads only after the active cached index matches the requested version, without clearing storage or caches',async()=>{
    serverVersion=newVersion;indexVersion=newVersion;
    vi.stubGlobal('caches',{delete:vi.fn(()=>{throw new Error('Do not clear account caches');})});
    vi.stubGlobal('localStorage',{clear:vi.fn(()=>{throw new Error('Do not clear drafts');})});
    start();await settled();expect(browser.location.reload).not.toHaveBeenCalled();
    await updates.reloadUpdatedApp();expect(browser.location.reload).toHaveBeenCalledTimes(1);
    expect(request.mock.calls.map(call=>call[0]).every(url=>url==='/app-version.json'||url==='/index.html')).toBe(true);
  });
  it('does not reload back into the old cached index even though the network advertises new files',async()=>{
    serverVersion=newVersion;start();await settled();await updates.reloadUpdatedApp();
    expect(updates.appUpdateState()).toMatchObject({available:true,busy:false,error:'retry'});expect(browser.location.reload).not.toHaveBeenCalled();
  });
  it('preserves a draft in an open history/term-load editor until it is closed',async()=>{
    serverVersion=newVersion;indexVersion=newVersion;start();await settled();
    editors=[{closest:()=>null,getClientRects:()=>[{}]}];await updates.reloadUpdatedApp();
    expect(updates.appUpdateState().error).toBe('unsaved');expect(browser.location.reload).not.toHaveBeenCalled();
    editors=[];await updates.reloadUpdatedApp();expect(browser.location.reload).toHaveBeenCalledTimes(1);
  });
  it('respects registered unsaved work and rechecks a new editor opened during the download',async()=>{
    serverVersion=newVersion;indexVersion=newVersion;start();await settled();
    const unsaved=await import(new URL('../../client/src/unsaved.ts',import.meta.url).href) as {setUnsaved:(key:string,reason:string|null)=>void};
    unsaved.setUnsaved('note','leave.note');await updates.reloadUpdatedApp();expect(browser.location.reload).not.toHaveBeenCalled();
    unsaved.setUnsaved('note',null);
    request.mockImplementation(async(url:string)=>{if(url.endsWith('index.html')){editors=[{closest:()=>null,getClientRects:()=>[{}]}];return new Response(`<meta name="app-version" content="${newVersion}">`);}return new Response(JSON.stringify({version:newVersion}));});
    await updates.reloadUpdatedApp();expect(updates.appUpdateState().error).toBe('unsaved');expect(browser.location.reload).not.toHaveBeenCalled();
  });
  it('keeps the page on download failure and recovers on a later explicit retry',async()=>{
    serverVersion=newVersion;start();await settled();request.mockRejectedValue(new Error('offline'));
    await updates.reloadUpdatedApp();expect(updates.appUpdateState()).toMatchObject({available:true,busy:false,error:'retry'});expect(browser.location.reload).not.toHaveBeenCalled();
    request.mockImplementation(async(url:string)=>new Response(url.endsWith('app-version.json')?JSON.stringify({version:newVersion}):`<meta name="app-version" content="${newVersion}">`));
    await updates.reloadUpdatedApp();expect(browser.location.reload).toHaveBeenCalledTimes(1);
  });
  it('also supports native/private browsers that cannot register a service worker and base-path installs',async()=>{
    delete online.serviceWorker;serverVersion=newVersion;indexVersion=newVersion;stop=updates.startAppUpdates(oldVersion,'/termtrail/');await settled();
    await updates.reloadUpdatedApp();expect(browser.location.reload).toHaveBeenCalledTimes(1);expect(request.mock.calls.every(call=>String(call[0]).startsWith('/termtrail/'))).toBe(true);
  });
  it('requests waiting activation only on user action and removes all page listeners on cleanup',async()=>{
    registration.waiting=new Worker();serverVersion=newVersion;indexVersion=newVersion;start();await settled();
    expect(registration.waiting.postMessage).not.toHaveBeenCalled();await updates.reloadUpdatedApp();
    expect(registration.waiting.postMessage).toHaveBeenCalledWith({type:'SKIP_WAITING'});
    stop();const calls=request.mock.calls.length;now+=61_000;browser.dispatchEvent(new Event('focus'));await settled();expect(request).toHaveBeenCalledTimes(calls);
  });
  it('does not reload an offline signed-in page even when the new index was cached already',async()=>{
    serverVersion=newVersion;indexVersion=newVersion;start();await settled();
    online.onLine=false;await updates.reloadUpdatedApp();expect(browser.location.reload).not.toHaveBeenCalled();
    expect(updates.appUpdateState()).toMatchObject({available:true,busy:false,error:'retry'});
    online.onLine=true;await updates.reloadUpdatedApp();expect(browser.location.reload).toHaveBeenCalledTimes(1);
  });
  it('guards note drawing and in-flight note saving even when no textarea is visible',()=>{
    const notes=readFileSync(new URL('../../client/src/screens/Notes.tsx',import.meta.url),'utf8');
    expect(notes).toContain('<div data-update-editor {...dropHandlers}');
    expect(notes).toContain('if (busy) return <div data-update-editor>');
    editors=[{closest:()=>null,getClientRects:()=>[{}]}];expect(updates.updateWouldInterruptWork()).toBe(true);
  });
  it('keeps the legacy activation path and excludes the public version marker from worker caching',()=>{
    const config=readFileSync(new URL('../../client/vite.config.ts',import.meta.url),'utf8');
    expect(config).toContain('registerType: "autoUpdate"');expect(config).toContain('injectRegister: false');expect(config).toContain('skipWaiting: true');expect(config).toContain('clientsClaim: true');
    expect(config).not.toMatch(/additionalManifestEntries:[\s\S]*app-version/);
    const app=readFileSync(new URL('../../client/src/App.tsx',import.meta.url),'utf8');expect(app).toContain('<AppUpdatePrompt />');
  });
});
