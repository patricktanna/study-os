import {describe,it,expect} from 'vitest';
const {needsExternalBrowser,externalSignInUrl}=await import(new URL('../../client/src/embeddedBrowser.ts',import.meta.url).href);
describe('sign-in inside messaging browsers',()=>{
 it('recognises LINE, TikTok, Facebook, Instagram, Messenger, X, and Android WebViews without flagging regular mobile browsers',()=>{
  for(const ua of [
   'Mozilla/5.0 iPhone Safari Line/15.0.0',
   'Mozilla/5.0 Android TikTok 36',
   'musical_ly_202600',
   'BytedanceWebview',
   'trill/36',
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/490.0.0]',
   'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0]',
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Instagram 358.0.0',
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Barcelona 358.0',
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Twitter for iPhone',
   'Mozilla/5.0 (Linux; Android 14; SM-S928B; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0 Mobile Safari/537.36',
  ])expect(needsExternalBrowser(ua,'')).toBe(true);
  for(const ua of [
   'Mozilla/5.0 iPhone Version/18.0 Mobile Safari/604.1',
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1',
   'Mozilla/5.0 Android Chrome/132.0 Mobile Safari/537.36',
   'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
  ])expect(needsExternalBrowser(ua,'')).toBe(false);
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
