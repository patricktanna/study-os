import {describe,it,expect} from 'vitest';
const {needsExternalBrowser,externalSignInUrl}=await import(new URL('../../client/src/embeddedBrowser.ts',import.meta.url).href);
describe('sign-in inside messaging browsers',()=>{
 it('recognises LINE and TikTok without flagging regular mobile browsers',()=>{
  for(const ua of ['Mozilla/5.0 iPhone Safari Line/15.0.0','Mozilla/5.0 Android TikTok 36','musical_ly_202600','BytedanceWebview','trill/36'])expect(needsExternalBrowser(ua,'')).toBe(true);
  for(const ua of ['Mozilla/5.0 iPhone Version/18.0 Mobile Safari/604.1','Mozilla/5.0 Android Chrome/132.0 Mobile Safari/537.36'])expect(needsExternalBrowser(ua,'')).toBe(false);
 });
 it('supports the support-link hint but preserves native system authentication',()=>{
  expect(needsExternalBrowser('unknown','?openExternalBrowser=1')).toBe(true);
  expect(needsExternalBrowser('Line/15','?openExternalBrowser=1',true)).toBe(false);
  expect(needsExternalBrowser('unknown','?openExternalBrowser=0')).toBe(false);
 });
 it('copies only the site entry path without OAuth parameters',()=>{
  expect(externalSignInUrl('https://termtrail.com','/')).toBe('https://termtrail.com/');
  expect(externalSignInUrl('https://example.test','/termtrail/')).toBe('https://example.test/termtrail/');
 });
});
