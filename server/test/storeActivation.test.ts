import {describe,it,expect,vi,afterEach} from 'vitest';
import {storeFeaturesActive,aiReportsOn,storeSignInConfig,reviewLoginConfig,storeStartupWarnings} from '../src/storeConfig.js';
import {hashReviewPassword} from '../src/reviewLogin.js';
afterEach(()=>vi.useRealTimers());
describe('agreed store activation date',()=>{
 it('turns on at midnight Bangkok without restart; refuses malformed or nonexistent dates',()=>{
  const env={STORE_FEATURES_FROM:'2026-12-07'};
  expect(storeFeaturesActive(env,Date.parse('2026-12-06T16:59:59Z'))).toBe(false);
  expect(storeFeaturesActive(env,Date.parse('2026-12-06T17:00:00Z'))).toBe(true);
  expect(storeFeaturesActive({STORE_FEATURES_FROM:'2026-02-30'},Infinity)).toBe(false);
  expect(storeFeaturesActive({STORE_FEATURES_FROM:'tomorrow'},Infinity)).toBe(false);
 });
 it('gates both the public config and actual report/reviewer endpoints with the same settings',()=>{
  const env={STORE_FEATURES_FROM:'2026-12-07',AI_REPORTS:'on',REVIEW_LOGIN_EMAIL:'review@example.test',REVIEW_LOGIN_PASSWORD_HASH:hashReviewPassword('test-password')};
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-06T16:59:59Z'));
  expect(storeSignInConfig(env)).toMatchObject({review:false,aiReports:false});
  expect(reviewLoginConfig(env)).toBeNull();expect(aiReportsOn(env)).toBe(false);
  expect(storeStartupWarnings(true,env)).toEqual(['Store features await STORE_FEATURES_FROM (Bangkok date): Apple sign-in, App Review sign-in and AI reports stay off.']);
  vi.setSystemTime(new Date('2026-12-06T17:00:00Z'));
  expect(storeSignInConfig(env)).toMatchObject({review:true,aiReports:true});
  expect(reviewLoginConfig(env)).not.toBeNull();expect(aiReportsOn(env)).toBe(true);
 });
});
