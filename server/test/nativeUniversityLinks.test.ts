import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RU_LINKS } from '../../client/src/ruLinks.js';
const read=(file:string)=>readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');
afterEach(()=>vi.unstubAllGlobals());

describe('university links and native association requirements',()=>{
  it('uses the verified HTTPS destination of the retired exam-search redirect in the UI and calendar feed',()=>{
    expect(RU_LINKS.EXAM_TIMETABLE).toBe('https://beta-e-service.ru.ac.th/');
    expect(read('server/src/calendarFeed.ts')).toContain(`const EXAM_TIMETABLE = "${RU_LINKS.EXAM_TIMETABLE}"`);
  });
  it.each(['ios','android','web'])('sends university links through the external-navigation path on %s',async platform=>{
    vi.stubGlobal('Capacitor',{isNativePlatform:()=>platform!=='web',getPlatform:()=>platform});
    vi.stubGlobal('window',{addEventListener:()=>{},removeEventListener:()=>{}});
    vi.stubGlobal('localStorage',{getItem:()=>null});
    const {RuLink}=await import(new URL('../../client/src/components/TermPreview.tsx',import.meta.url).href);
    for(const href of [RU_LINKS.REGISTER_GUIDE,RU_LINKS.REGISTRAR,RU_LINKS.EXAM_TIMETABLE]){
      const html=renderToStaticMarkup(createElement(RuLink,{href,children:'RU'}));
      expect(html).toContain(`href="${href}"`);
      expect(html).toContain(`target="${platform==='web'?'_blank':'_self'}"`);
      expect(html).toContain('rel="noopener noreferrer"');
    }
  });
  it('keeps external hosts outside the WebView and uses a custom sign-in scheme, without claiming verified web links',()=>{
    const config=JSON.parse(read('native/capacitor.config.json'));
    expect(config.server.url).toBe('https://termtrail.com/');
    expect(config.server.allowNavigation).toBeUndefined();
    const manifest=read('native/android/app/src/main/AndroidManifest.xml');
    const filters=[...manifest.matchAll(/<intent-filter[^>]*>([^]*?)<\/intent-filter>/g)].map(match=>match[0]);
    expect(filters).toHaveLength(2);
    expect(filters.some(filter=>filter.includes('android:scheme="${applicationId}" android:host="signin"'))).toBe(true);
    expect(filters.some(filter=>/android:scheme="https?"|android:autoVerify/.test(filter))).toBe(false);
    expect(read('native/ios/App/App/App.entitlements')).not.toContain('com.apple.developer.associated-domains');
    expect(read('native/ios/App/App/AppSignIn.swift')).toContain('ASWebAuthenticationSession(url: url, callbackURLScheme: scheme)');
  });
});
