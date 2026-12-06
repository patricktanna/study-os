import {it,expect,vi,afterEach} from 'vitest';
import {betaHasOpened} from '../src/signupSchedule.js';
import {signupState} from '../src/env.js';
import {allowedEmails} from '../src/allowlist.js';
afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs();});
it('opens public signup and invitations at midnight Bangkok without restarting',()=>{
 vi.stubEnv('BETA_OPENS','2026-12-07');vi.stubEnv('ALLOWED_EMAILS','invited@test.invalid');vi.useFakeTimers();
 vi.setSystemTime(new Date('2026-12-06T16:59:59.999Z'));
 expect(signupState({signupsClosed:true,betaOpens:'2026-12-07'}).signupsOpen).toBe(false);expect(allowedEmails().size).toBe(1);
 vi.setSystemTime(new Date('2026-12-06T17:00:00Z'));
 expect(signupState({signupsClosed:true,betaOpens:'2026-12-07'})).toEqual({signupsOpen:true,betaOpens:null});expect(allowedEmails().size).toBe(0);expect(process.env.ALLOWED_EMAILS).toBeUndefined();
 expect(allowedEmails('explicit@test.invalid').size).toBe(1);
 for(const date of ['','bad','2026-02-30'])expect(betaHasOpened(date,Infinity)).toBe(false);
});
