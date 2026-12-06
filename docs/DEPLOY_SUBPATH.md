# A trial copy under a sub-path

This Mac mini is the ONLY place Termtrail runs (`DEPLOY.md`): the privacy policy says the server is in Thailand and reachable only through Cloudflare's tunnel. Fly.io is no longer used (`fly.toml` was removed on 2026-12-03). The app runs on a Mac that is already reachable through a Cloudflare Tunnel; it began under a sub-path of an existing site.

**Deploying the `privacy` branch for the first time? Follow "Deploy checklist for the privacy branch" at the end of this page, in order.**

**Live trial: https://termtrail.com** (on the owner's Mac mini). It began on 14 November 2026
under a sub-path, `https://amsima.com/termtrail`, and moved to its own domain the next day
(Phase 66); the old address still answers, and sends every page on to the new one. The section
"After the move to termtrail.com" at the end says what changed. The rest of this page still
describes a copy under a sub-path, which the app can be served from at any time.

The access code is in `~/termtrail/termtrail.env` on that Mac (`DEV_LOGIN_CODE`), and a copy is kept on the development machine in `data/private/termtrail-trial-access-code.txt`, a folder git ignores. It is never written in the repository or in a message.

## What is different from the real deploy

| | The live site now (termtrail.com) | The first trial copy (November 2026) |
|---|---|---|
| Address | the top of its own site (`BASE_PATH=` empty) | a sub-path: `BASE_PATH=/termtrail` |
| Sign-in | Google | the dev login, behind an access code: `ALLOW_DEV_LOGIN=true` + `DEV_LOGIN_CODE` |
| Listens on | `127.0.0.1` only (production refuses any other `HOST`) | `HOST=127.0.0.1`; the tunnel is the only way in |

The trial sign-in lets anyone who holds the access code sign in as **any email address** (there is no password per account). That is fine for a few reviewers with made-up data, and not for real students: do not put real personal data in the trial.

## Settings (`~/termtrail/termtrail.env`, readable by the owner only)

```
NODE_ENV=production
BASE_PATH=/termtrail
HOST=127.0.0.1
PORT=3300
APP_URL=https://amsima.com/termtrail
SESSION_SECRET=<long random text>
ALLOW_DEV_LOGIN=true
DEV_LOGIN_CODE=<the access code to hand to reviewers>
DB_PATH=/Users/<you>/termtrail-data/studyos.db
UPLOAD_DIR=/Users/<you>/termtrail-data/uploads
# DEEPSEEK_API_KEY=...   (DeepSeek only; without it the AI features say they are not set up; everything else works)
```

Keep a copy of this file's other lines in 1Password, beside the NAS backup passphrase, and update
it whenever you change one (`set-env.sh` included): after a dead disk nothing else has them (the
NAS copies hold the database and the journal only). Leave out the four lists (`ALLOWED_EMAILS`,
`ADMIN_EMAILS`, `SHARED_LECTURE_USERS`, `OWN_COURSES_ONLY_USERS`): they name people, and 1Password
keeps an item's earlier versions, so an address taken off a list, or a deleted account, would stay
there. They are short and you know who is on them: after a restore, put each back as it was when
the mini stopped, BEFORE the first start; the two lists of account ids once the restored database is
in place (restore step 2 in "Storage clean-up"), each id from it:
`sqlite3 "file:$HOME/termtrail-data/studyos.db?immutable=1" "SELECT id, email FROM users WHERE lower(email) = lower('<address>')"`
(list every id it shows: accounts whose addresses differ only in capitals are one person's; the
`immutable` form because a copy made before the privacy update is in WAL mode with no `-shm` beside
it, and `-readonly` cannot open that: `unable to open database file (14)`; it reads later copies
too). Above
all `ALLOWED_EMAILS`: while sign-ups are by invitation, an empty list lets every account sign in and
a wrong one the wrong accounts, and the privacy-notice job counts accounts it should leave alone
("The invite list" below); once sign-ups have opened (checklist item 17) it stays OUT, or every
account not on it is signed out and refused, and the notice job leaves it alone. Secrets can be made
again at Google, Cloudflare and DeepSeek. A new `SESSION_SECRET` signs everyone out, and the restored
database's reminders that a list still names a deleted account can no longer be checked: the server
drops them and says so once, so look through the four lists by hand ("Lists in the env file that
still name a deleted account" below).

`BASE_PATH` is read twice: by the build (`BASE_PATH=/termtrail npm run build`, so every address in the page starts with it) and by the server (which mounts the whole app there). They must match.

## Where things are on the Mac

- code: `~/termtrail/app` (a checkout of the branch), settings: `~/termtrail/termtrail.env`, logs: `~/termtrail/logs`
- data: `~/termtrail-data` (database, uploads, and the daily backups the server makes in `backups/`)
- service: `~/Library/LaunchAgents/com.amsima.termtrail.plist` (from `deploy/com.amsima.termtrail.plist`)
- tunnel rule, in the tunnel's config file, above the site's catch-all rule:

```yaml
  - hostname: amsima.com
    path: ^/termtrail(/.*)?$
    service: http://127.0.0.1:3300
```

## Updating it

```bash
ssh <the Mac> 'bash ~/termtrail/app/deploy/update.sh'
```

It pulls the branch, installs, builds, runs the tests, restarts the service and waits for it to answer.

## Changing the access code

Edit `DEV_LOGIN_CODE` in `~/termtrail/termtrail.env`, then `launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail`. People already signed in stay signed in.

## Taking it down

```bash
launchctl bootout gui/$(id -u)/com.amsima.termtrail
```

and remove the tunnel rule. The data stays in `~/termtrail-data`.

## Changing one setting

`bash ~/termtrail/app/deploy/set-env.sh NAME` asks for the value at a prompt (it is not shown),
writes it to `~/termtrail/termtrail.env`, restarts the service and checks it answers. For example
`GOOGLE_MAPS_EMBED_KEY`: with it, walking directions open on a Google map inside the app. Restrict
that key at Google to the Maps Embed API and to the site's address (`https://termtrail.com/*`).

## After the move to termtrail.com

The trial copy now sits at the top of its own domain. What is different from the settings above:

```
BASE_PATH=
APP_URL=https://termtrail.com
MOVED_FROM=https://amsima.com/termtrail,https://www.termtrail.com
```

- `BASE_PATH` is empty: the build and the server both serve from `/`. `deploy/update.sh` reads it
  from the file, so it needs no change.
- `MOVED_FROM` lists the old addresses. A request that still arrives at one is sent on to the
  same page under `APP_URL` (`server/src/moved.ts`): 302 for a page, 307 for anything else.
  `deploy/set-env.sh` refuses an empty value, so `BASE_PATH=` was edited in the file by hand.
- DNS, in the owner's Cloudflare account, zone `termtrail.com`: two proxied CNAME records,
  `@` and `www`, both to `<tunnel id>.cfargotunnel.com`.
- Tunnel rules, above the others in the same config file. The `amsima.com` rule for
  `/termtrail` stays, so that the old address reaches the server and is redirected:

```yaml
  - hostname: termtrail.com
    service: http://127.0.0.1:3300
  - hostname: www.termtrail.com
    service: http://127.0.0.1:3300
```

Sign-in there is now Google, for the test users listed in the owner's Google Cloud project
(`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are in the settings file). `ALLOW_DEV_LOGIN` and
`DEV_LOGIN_CODE` are still in the file and do nothing while a Google client is set.

What the move costs anyone who used the old address: they sign in again (the session cookie
belonged to the old site), turn notifications on again, and add the app to the Home Screen again
(all three belong to a site's address). The data is untouched.

## Sign-ups closed before the beta (2026-12-02)

The live site takes no new accounts until the beta opens on 7 December 2026 (owner's request).
Two settings in `~/termtrail/termtrail.env` do it: `SIGNUPS_CLOSED=true` and
`BETA_OPENS=2026-12-07`. Existing accounts sign in as before; a Google account with no account
here is refused without anything being created, and the sign-in page says when sign-ups open.
As of the 6 December recheck, `BETA_OPENS` is an automatic midnight-Bangkok switch.
The public configuration, Google/Apple sign-in and invitation middleware reevaluate it per
request; no restart is needed. Before the date, the existing restrictions stay in force.
To close registration again, clear `BETA_OPENS` and set `SIGNUPS_CLOSED=true`, then restart.
Install `bash ~/termtrail/app/deploy/beta-opening-setup.sh` on the host after deployment.
Its date-guarded midnight job removes the obsolete invitation list from the environment at
opening, as the policy promises, without logging addresses or other settings. While the Google project is in Testing, only its listed test users can get
through Google at all.

## How long things are kept (2026-12-02)

The server deletes old data by itself, every hour (`server/src/retention.ts`, production only,
first run one minute after it starts). Each run writes one line with counts only, for example
`[StudyOS] retention …: accounts 0, ai records 3, calendar hashes 0, backups 1, log files 0`.

- **Accounts** nobody has signed in to for 2 years (and with no session still running) are
  deleted, with everything in them. If NOBODY at all has signed in for 45 days, this pauses and the
  log says `WARNING: nobody has signed in for over 45 days` (a wrong clock must not delete every
  account). Check the Mac's clock if you see it.
- **AI cost records** (`ai_usage`) are deleted after 90 days.
- **Revoked calendar addresses** (kept only as a SHA-256) are deleted after 180 days.
- **Backups**: every file in `~/termtrail-data/backups` is deleted once it is 14 days old,
  WHATEVER ITS NAME, and only the newest 14 daily copies are kept. This includes copies made by
  hand (`before-…`, `pre-…`): the first run after this update deletes every such copy older than
  14 days, for good. A copy you want to keep longer must be kept somewhere else, and then the
  privacy policy's "backups are deleted within 14 days" is no longer true for it.
- **Logs**: see the next section.
- **Uploaded files no note or document uses any more** are deleted once nothing has touched them
  for a day. The first day after this update only COUNTS them (`upload files N (first-look)` in the
  log line); deleting starts the day after (`(swept)`). See "Storage clean-up" below.
- **Accounts whose owner never read the privacy notice**: one email on day 60, deleted after the
  date it gives (day 90 at the earliest). See "The privacy-notice email" below.

## The privacy-notice email (2026-12-03)

Owner 2026-12-03: "we can delete if they don't return after 90 days and send them an email notice
to them on day 60". An account whose owner has never pressed "I've read this, continue" on the
privacy notice gets ONE email on day 60 and is deleted after the date that email gives (day 90, and
never less than 30 days after the email). `server/src/noticeFollowUp.ts`, run by the hourly jobs.

- **Day 0** is when this server first asks for the notice (the first hourly run after a deploy with
  `POLICY_STATUS = "final"`; never before 7 December 2026), or the day the account was made, if
  later. With the deploy on 7 December, the first emails fall due on 5 February 2027 and the first
  deletions come after 7 March 2027.
- **Nothing is deleted without an email Cloudflare says was DELIVERED.** No mail settings: no email
  and no deletion (the server warns at start and when emails fall due). Queued (Cloudflare took it
  but it has not arrived; it could still bounce), a bounce, a suppressed address, or an answer that
  leaves it unclear whether it went (no answer in time, a Cloudflare error): that account is never
  emailed again and never deleted by this rule (the 2-year rule still applies). Only a clear
  "nothing was sent" (a rate limit, no connection, a refusal) is tried again, a day later and after
  the accounts not tried yet, so one bad address never holds up the rest. A Hide My Email address
  (`@privaterelay.appleid.com` or `@private.icloud.com`, from Sign in with Apple once the store
  branch is in) is never emailed: Cloudflare's "delivered" there would mean only that Apple's relay
  took it, so that account is never deleted by this rule (owner 2026-12-03, "Never delete these"),
  and the email's deletion date would not be true for it ("Skip them"). Like an address that is not
  plain, it is marked undeliverable on its day; it goes only by the 2-year rule, or by Apple's own
  deletion of a relay-only account. (iCloud+ Hide My Email addresses made outside Sign in with Apple
  end in `@icloud.com` like any iCloud address: they cannot be told apart and are emailed as usual.)
- **The clock.** Nothing happens while nobody has signed in for 45 days, while the clock reads
  earlier than day 0 or than the last run (day 0 is never moved earlier), or while this Mac's clock
  is more than 10 minutes from Cloudflare's or cannot be checked against it (below); the log warns
  with the reason ("looks wrong" for a real difference, "could not be checked" when Cloudflare's
  time could not be read: the clock may be fine). Because a clock up to 10 minutes ahead passes,
  every deletion waits 10 minutes past the end of the day the email gave, and the 30 days count
  from 10 minutes after the email. If day 0 was ever written while the clock ran far ahead, the job
  waits until real time passes it: `status` shows day 0.
- **The site must answer from outside.** Before each run, and every 5 minutes between them, the
  server asks `https://termtrail.com/api/health` the way a phone does (through Cloudflare and the
  tunnel; 15 seconds, no redirects followed): the answer must be this app's own (`"app":"StudyOS"`,
  not a page Cloudflare shows in its place). It then asks `https://termtrail.com/api/auth/config`,
  which must offer Google sign-in (`GOOGLE_CLIENT_ID` set: an emailed student can sign in no other
  way), and reads Cloudflare's clock at `https://termtrail.com/cdn-cgi/trace`. Anything else: the
  run does nothing and records nothing, so that time counts as time students could not act
  (below), and the log warns with the reason (`the site could not be reached from outside`, `…
  does not offer Google sign-in`…). `APP_URL` must be the https address students use, or the job
  never runs. `status` prints whether this check passes.
- **Google must accept the site's sign-ins.** The site can answer while every Google sign-in fails,
  and Google then shows its own error page without coming back to the site. So the same check, every
  5 minutes, also asks Google, with exactly the client ID, secret and return address the sign-in
  uses: it opens the start of a sign-in the way a student's browser does (Google must answer with its
  sign-in page, not its error page: a wrong `GOOGLE_CLIENT_ID`, a deleted or disabled client, or
  `https://termtrail.com/api/auth/google/callback` missing from the client's Authorized redirect
  URIs), and it trades a made-up code at Google's token address (Google must answer "no such code",
  which it does only when the ID and secret are right). Anything else, Google not answering
  included: the run does nothing, that time counts, and the log names it (`Google refuses sign-ins
  that return to …`, `Google does not accept this site's client …`, `Google refuses this site's
  client ID and secret …`). It goes on by itself once Google accepts them again. Only those two
  Google addresses are asked; nothing about any student is sent. Separately, if Google refuses the
  secret when a student really comes back (`invalid_client`), the server notes it (the time and
  Google's word only, `server/src/signInHealth.ts`) and the job waits until a Google sign-in works:
  fix the secret (`deploy/set-env.sh GOOGLE_CLIENT_SECRET`) and sign in once yourself. An error
  typed into the return address by anyone is ignored.
- **Time a student could not act after her email is added to her date** (policy section 6). The
  server checks every 5 minutes that students can reach the site (as above; no email, no deletion)
  and keeps the time of the last good check or run. One more than 12 minutes after it (the server
  was down or the site could not be reached from outside, Google refused sign-ins, the notice was
  not live, `NOTICE_FOLLOW_UP=off`, a hold or a clock pause), and the first one after the server
  starts whatever the gap, moves the date of every email already sent, where that date is not yet
  reached, later by the whole gap; an emailed account off the invite list has its date moved later
  by every gap while it stays off (written to the journal once a day). A line `notice check …:
  notice dates moved later N` says when a check moved dates because students could not act. Her email still shows the first date; she simply gets longer. An interruption shorter
  than about 10 minutes between two checks is not seen. Time BEFORE the email is not added: the
  email itself always gives at least 30 days from when it is sent.
- **Unclear answers pause sending.** After one, nothing more is sent for a day; after 3 in a row,
  nothing until you look: the third one's warning says "PAUSED until you resume it", the log warns
  every hour after that and `status` says "PAUSED". Check Cloudflare's Email Sending, run `test`
  until it says "delivered", then `… src/noticeFollowUpCli.ts resume`. Deletions of accounts whose
  email was delivered go on meanwhile. Only Cloudflare's clear answer about an email (delivered,
  queued, bounced, suppressed) starts the count again; an address the server never sends to (not a
  plain address, or a Hide My Email one) is marked undeliverable without asking Cloudflare and changes nothing.
- **The invite list.** An account not on `ALLOWED_EMAILS` cannot sign in, so it is neither emailed
  nor deleted. On 3 December the list had 3 addresses and 809 of the 812 accounts were not on it.
  Once sign-ups open and the list is emptied, every account counts; those whose day 60 has
  already passed get their emails at 40 an hour (about a day for 800), each with at least 30 days
  from its own email. BEFORE you empty it, publish the Google project (OAuth consent screen: In
  production): while it is in Testing only its listed test users get through Google, so everyone
  else would be emailed, could not sign in, and would be deleted.
- **Two accounts with one address in other capitals** (made before sign-in matched addresses
  that way): signing in reaches only one of them, so neither is emailed or deleted by this rule.
  `status` counts them; delete or merge one of each pair by hand.
- **What it keeps**: `notice_follow_ups` (migration 067): per account emailed or tried, the email's
  state, when it was tried or sent and when the account may go. No address, no text. It goes the
  moment she reads the notice.

**Setting it up** (you, in Cloudflare's dashboard; any time before 5 February 2027):

1. **Workers Paid plan** (US$5 a month; it includes 3,000 emails a month, then US$0.35 per 1,000).
   Cloudflare sends to any address only on it; the free plan sends only to addresses you verified.
2. **Compute → Email Service → Email Sending → Onboard Domain → termtrail.com.** Cloudflare adds the
   DNS records itself: MX and SPF on `cf-bounce.termtrail.com`, DKIM on
   `cf-bounce._domainkey.termtrail.com`, and, because termtrail.com has none, a DMARC record
   `_dmarc.termtrail.com` = `v=DMARC1; p=reject;`. Email Routing for hello@ keeps working. With
   `p=reject`, mail that says it is from @termtrail.com but is NOT sent through Cloudflare is
   refused by Gmail and others: for example, if you ever set Gmail to "Send mail as
   hello@termtrail.com" through Gmail's own servers. Replying from your own Gmail address is fine.
3. **Turn OFF "Email preview"** in the sending domain's settings (on by default for domains added
   after 2 July 2026: Cloudflare would keep each email's text for about 7 days).
4. **An API token** (My Profile → API Tokens → Create Token → Custom token): the one permission
   "Email Sending: Edit", on your account only. Copy it once.
5. **On this Mac**: `bash ~/termtrail/app/deploy/set-env.sh CLOUDFLARE_EMAIL_TOKEN` (paste the
   token: it is not shown), then `bash ~/termtrail/app/deploy/set-env.sh CLOUDFLARE_ACCOUNT_ID`
   (the 32-character Account ID on the dashboard's account page). `MAIL_FROM` is
   `hello@termtrail.com` unless set.
6. **Check it**: send yourself the real email with an example date:
   `cd ~/termtrail/app/server && /opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/noticeFollowUpCli.ts test <your own address>`.
   It asks you to type the address again and prints Cloudflare's answer: it should say
   "delivered" (a real email answered "queued" would not lead to a deletion). In Gmail, "Show
   original" should say SPF, DKIM and DMARC: PASS. `… src/noticeFollowUpCli.ts preview` (or `preview en`)
   prints the email without sending it.

**Watching it**: the hourly line says `notice emails N (queued Q, undeliverable U, unclear X, due
but not sent D), notice deletions M` (U includes the addresses never emailed: not plain, or Hide My
Email) (or `notice follow-up skipped (…)`, with a warning naming the
reason: the clock wrong or not checked, the site not answering from outside or not offering Google
sign-in, Google not accepting the site's client, secret or return address, or HELD after a restore); a `WARNING: the privacy-notice emails
stopped this hour: …` means a rate limit, a wrong token or a Cloudflare problem: the others go on
next hour. Many
"queued" or "unclear" means fewer accounts can ever be deleted by this rule: look at Cloudflare's
Email Sending activity. `… src/noticeFollowUpCli.ts status` prints counts only: how many never read
it, when their emails fall due (before day 0 is known: the earliest dates, nobody due), how many have
an address the server never sends to, on which days the delivered ones may be deleted, how many are
kept because delivery was not confirmed or after a restore, whether the job is HELD after a restore or Google refuses
sign-ins, whether the mail settings are right ("Mail settings are WRONG: …" names the setting, never
its value; the hourly warning says the same) and whether the site check (Google included) passes.
At most 40 emails go out an hour. `NOTICE_FOLLOW_UP=off` stops emails and deletions; when it is on
again, the dates of emails already sent (not yet reached) move later by the time it was off.

## Logs (90 days)

launchd keeps writing `~/termtrail/logs/termtrail.out.log` and `termtrail.err.log` (the plist is
unchanged). Every hour the server moves what they hold into a dated file (`termtrail.out.2026-12-07.log`),
empties the live file, and deletes dated files 89 or more days old, so no line is kept beyond 90
days (`server/src/logRetention.ts`). The date is the day of the OLDEST line the move can hold: the
previous move (remembered in a hidden file, `.termtrail.out.rotated`), or, the first time, the day
the live file was created. So the first move after this update dates everything launchd has
collected since the service was set up (mid-November 2026) by that day, and it is deleted once
that day is 89 days back (lines older than that go at once), not kept 90 more days. The live file
holds only the last hour; look in the dated files for the rest. This works because launchd opens
the log files for appending (lsof shows `AP`); no root access is needed.

It needs `LOG_DIR` in `~/termtrail/termtrail.env`. `deploy/update.sh` adds
`LOG_DIR=$HOME/termtrail/logs` when the line is missing (the first update runs the new script, see
"Updating" below). Until it is set the server logs a warning at every start:
`LOG_DIR is not set: server logs are not deleted after 90 days`.

Sign-in log lines name the step and the kind of device only: no name, email or account id.

## Deleting an account asked for by email

Someone who cannot sign in can ask by email (hello@termtrail.com) from the address they signed
in with; the privacy policy promises it is done within 30 days. On the Mac mini, with the service
running:

```bash
cd ~/termtrail/app/server
/opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/deleteAccountCli.ts someone@example.com
```

It lists every account with that address (capitals ignored), with counts only, asks you to type
the address again, then deletes each account exactly as Settings → Delete account does (rows,
sessions on every device, uploaded files). A wrong address deletes nothing. It refuses to run on
a database the server has not updated yet (run `deploy/update.sh` first). Afterwards it lists what
it cannot do itself: remove the address from `ALLOWED_EMAILS` (and the account id from
`SHARED_LECTURE_USERS` / `OWN_COURSES_ONLY_USERS`) with `deploy/set-env.sh`, from TestFlight, the
Play Console testers and the Google project's test users (the delete page promises it); and reply
to the person within 30 days of the request.

**Lists in the env file that still name a deleted account.** Whenever an account is deleted (in the
app, by this tool, or by the 2-year job) and `ALLOWED_EMAILS`, `ADMIN_EMAILS`, `SHARED_LECTURE_USERS`
or `OWN_COURSES_ONLY_USERS` still names it, the log says `WARNING: a deleted account is still named in …`
and every start repeats it until the entry is removed. The log never says which entry; to see it:

```bash
cd ~/termtrail/app/server
/opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/deleteAccountCli.ts --lists
```

Then set the list again without it (`bash ~/termtrail/app/deploy/set-env.sh ALLOWED_EMAILS`); the
warning stops by itself. Until then the database keeps, for each such entry, a hash KEYED with
`SESSION_SECRET` (never the address; the delete page says a scrambled form is kept). So do not change
`SESSION_SECRET` while a warning is showing: the reminders could no longer be checked (the server
then says so once, and you look through the lists by hand).

## A copy of her data asked for by email

The privacy policy (section 7) promises a full copy within 30 days of an email from the address she
signs in with: a JSON file with her information, and her photos and documents as stored. On the Mac
mini, with the service running (it only reads the database):

```bash
cd ~/termtrail/app/server
/opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/exportAccountCli.ts someone@example.com ~/termtrail/exports/termtrail-export-YYYYMMDD
```

It writes, into a NEW folder only you can read, `termtrail-export.json` (every table with her rows,
the rows that hang off them, her results, when each of her sign-ins expires but never the session
ids) and `files/` (her uploaded files). It prints counts only. Send both to her address (zip them
if the mail service needs one file), then DELETE the folder (`rm -r ~/termtrail/exports/termtrail-export-YYYYMMDD`):
the policy says the copy is deleted from our computer once it is sent, and it is outside the 14-day
backup rule while it exists. Keep it inside `~/termtrail`, which no backup of the Mac may keep
("Copies the server cannot delete"): a folder elsewhere could be backed up before you delete it. A
database the server has not updated is refused.

## Quiz banks made from a student's own transcript

Before 2026-12-02, `scripts/lecture-quiz-bank.py` could read students' PRIVATE imported transcripts
and send them to DeepSeek to make quiz banks; the policy (section 4) says imported transcripts are
never sent to AI. The script can no longer do it, but rows already made are not touched, and the
server warns at every start while any exists (`lecture quiz bank(s) … made from students' own
imported transcripts`). Check, counts only:

```bash
sqlite3 -readonly ~/termtrail-data/studyos.db "SELECT COUNT(*) FROM lecture_quiz_banks WHERE private_transcript_id IS NOT NULL"
```

and look in the shared notes folder for bank files made from private transcripts. If there are
any, before 7 December either delete them, or add this dated sentence to section 4 of both policy
texts (a new fingerprint while the policy is interim):
EN "Before 7 December 2026, quiz questions for a few transcripts that testers imported were made with
DeepSeek from those transcripts." TH "ก่อนวันที่ 7 ธันวาคม 2569 คำถามแบบทดสอบของคำบรรยายบางส่วนที่ผู้ทดสอบนำเข้า
ถูกสร้างด้วย DeepSeek จากคำบรรยายนั้น" (Deleting the banks does not undo what was sent: the sentence
is the honest fix if any were made.)

## Copies the server cannot delete

The 14-day and 90-day promises cover only what the server manages. Check, before the privacy
policy goes live, that nothing else keeps copies of `~/termtrail-data` or `~/termtrail`:
Time Machine or other backups of the Mac mini, copies of the live database on another computer,
an old Fly.io volume, and cloudflared's own logs (which may hold `/cal/<token>.ics` addresses).
Keep `~/termtrail-data` and the whole of `~/termtrail` (the logs, `termtrail.env` with its secrets
and lists, the NAS backup's passphrase and NAS login, and a student's data copy in `exports/`) out of Time Machine and any other backup of
the mini (for Time Machine, `tmutil addexclusion ~/termtrail-data ~/termtrail`, checked with
`tmutil isexcluded ~/termtrail-data ~/termtrail`). The whole folder, not `termtrail.env` alone:
`set-env.sh` replaces that file, and an exclusion set on the file goes with the old one. An
exclusion only keeps them off the backup disk: Time Machine's local snapshots on this Mac are APFS
snapshots of the whole disk, exclusions or not (`man tmutil`), one an hour while automatic backups
are on, each kept 24 hours and the one of the last backup until space is needed. They keep what the
server deletes past the 14-, 15- and 90-day promises, and a data copy past its `rm -r`. So on the
Mac that runs Termtrail keep Time Machine's automatic backups OFF (`sudo tmutil disable`, or System
Settings → General → Time Machine; Terminal needs Full Disk Access, or over SSH, System Settings →
General → Sharing → Remote Login (i) → Allow full disk access for remote users; or run these lines
in Terminal on the Mac itself), and delete its local snapshots
(`tmutil listlocalsnapshotdates /`, then `sudo tmutil deletelocalsnapshots <date>` for each, until
the list is empty). If this Mac's other work needs Time Machine, put both folders on an APFS volume
of their own that Time Machine leaves out instead (it snapshots only the volumes it backs up). If
Time Machine ever backed this Mac up, its backup disk keeps what it copied before the exclusion,
and on a current (APFS) backup disk one folder cannot be taken out of a backup: delete every backup
made before the exclusion (`sudo tmutil listbackups`, then
`sudo tmutil delete -d /Volumes/<backup disk> -t <timestamp>`, with the disk's mount point and a
timestamp from that list; Full Disk Access as above), or erase the backup disk.
The nightly encrypted copy on pat-nas is covered once the NAS settings are confirmed: the shared
folder's own Recycle Bin, Snapshots and Sync & Backup (or cloud backup) tasks must be off for that
folder, or they keep what the job deletes (`docs/NAS_BACKUP.md`, step 1). `deploy/nas-backup.sh`
then deletes every copy dated 6 or more days ago, except the last one (owner 2026-12-03, "Yes, keep
it"): while no newer copy has reached the NAS, the newest stays past 6 days, and each night it does
the log says `FAILED: kept …`; it goes at 12 days whatever happens, or in the run that sends a newer
one. It also deletes any copy dated after the day the NAS received it (made while this Mac's clock
was fast). If the NAS's own times show that this Mac's clock is behind, it deletes nothing for being
dated in the future (those would be the newest good copies) and logs "this Mac's clock is behind"
until the clock is fixed. When the shared folder is changed with `nas-backup-setup.sh`, the job goes
on deleting in the old folder at 6 days (no last copy kept there) until none of its copies is left
(`~/termtrail/nas-backup/old-shares` lists such folders). A copy dated D can hold data from 00:00 on
D (the server makes a backup at every start), so this leaves 8 days of margin before the 14 days, 2
for a last copy kept to 12 days. The encrypted copy of `deletions.journal` on pat-nas
(`deploy/nas-journal.sh`) holds only the journal's last 7 days (while a last copy is kept past 6
days, back to midnight UTC the day before that copy's date, so a restore from it is redone in full;
never more than 12 days, and only while that copy is on the NAS), is replaced within minutes of each
change and after every midnight UTC, and the nightly job deletes any journal copy made before today
(UTC), so no note there is older than the policy's 15 days. That holds only while a Mac runs both NAS jobs.
If the mini stops for good (lost, stolen, given away, or its disk dies), nothing deletes the NAS
copies until a Mac runs both jobs again. The deadline is whichever comes first: 6 days after the
OLDEST journal copy (`termtrail-journal-<UTC time>.enc`, or a `.part` of one), or 13 days after the
date of the OLDEST database copy (`termtrail-YYYY-MM-DD.dmg`; with a last copy kept, the oldest can
already be 11 days old). Go by the date or time in each file's name, unless its Date Modified in
Finder (the NAS's own clock) is a day or more before it: the mini's clock was fast then, so go by
Date Modified. If the mini's last nightly log said `notes in deletions.journal are dated after now`,
or that log cannot be read (it is in the mini's `~/termtrail/logs`, which no backup keeps), delete
the journal copies at once, unless a restore will use one (you restore from the NAS and the old
mini's own `deletions.journal` cannot be read: restore step 3 below); then delete them straight
after `nas-restore-journal.sh` has read it (the script's last lines say so too), not days
later at step 6 (the restored server dates
those notes now once its clock agrees with Cloudflare's). Deleting it before that loses everything
it would redo. By then, have Termtrail running with both jobs on another Mac,
or delete the `termtrail-backups` folder on the NAS by hand. Either way, delete by hand the
`termtrail-backups` in any other shared folder the old mini used (its
`~/termtrail/nas-backup/old-shares` lists them, if its disk can still be read; otherwise look in
each shared folder): the new Mac's jobs don't know about them (`docs/NAS_BACKUP.md`, "If the mini
stops for good"). If the mini is given away or sent for repair, erase it first (System Settings →
General → Transfer or Reset → Erase All Content and Settings): it holds the database, its backups
and the NAS login. If it is lost or stolen, change the NAS backup user's password (same section).

## Storage clean-up (2026-12-02)

What the server now does with uploads and the database file by itself (`server/src/storedImages.ts`,
`uploadFiles.ts`, `dbMaintenance.ts`):

- **Pictures are stored without hidden details.** Note photos, handwritten pages, the ink of
  lecture marks and pictures uploaded as documents lose where and when they were taken (EXIF/GPS),
  the camera, comments and anything hidden after the image, before they are saved. PDF and text
  files are kept as uploaded. A refused upload leaves no file, and a HEIC picture's original is
  deleted once its JPEG copy is saved (a HEIC this server cannot read is refused with a message).
- **Deleting** a note deletes its photo files; deleting a document deletes its file and page
  images (and the exam and quiz questions made only from it).
- **The first start after this update** does two one-time jobs:
  1. Before it answers anyone, it saves `~/termtrail-data/backups/before-vacuum-<time>.db` (a
     checked copy of the live data) and then rebuilds the database file once, so rows deleted
     before this update leave the file too. Look for `one-time database clean-up done` in
     `~/termtrail/logs/termtrail.out.log`. It can take a minute on a large database:
     `deploy/update.sh` now waits up to 3 minutes for the health check. If the line says
     `skipped: … MB free` (or `failed`), free some disk space: it tries again every hour and at
     every start until it has run (a try that fails keeps no copy). Like every file in `backups/`,
     the copy is deleted after 14 days. The daily backups copy only the live rows (`VACUUM INTO`),
     so what the rebuild is for never goes into them, rebuilt or not.
  2. At the first hourly run (a minute after start) it cleans every picture stored before this
     update (`stored pictures cleaned N` in the retention line). It counts as done only when no
     stored picture is left with hidden details; otherwise it tries again every hour, and after 5
     tries a file that nothing here can read or clean is deleted (a picture that keeps where it was
     taken must not stay). While any is left, every start logs `WARNING: N stored picture(s) still
     carry hidden details`.
- **The upload sweep** then runs every hour (see "How long things are kept"). It never deletes a
  file that a note, document or page row names, nor one touched in the last day, and it deletes
  nothing (and says why in the log line, `skipped: …`) when the database and the upload folder do
  not look like a pair: no folder, files but no row naming any (a wrong or empty database), or
  rows naming files of which none is in the folder (a wrong folder).
- **Restoring an older database**: first stop the service
  (`launchctl bootout gui/$(id -u)/com.amsima.termtrail`). Every start writes today's backup again
  (`backups/studyos-<today>.db`) from the database it finds, so a start before the restore replaces
  the copy you meant to restore with the database you are replacing. Copy the backup you will
  restore into a new folder `~/termtrail-data/before-restore/` first if it is today's. Its rows do
  not know about files added since, so the sweep would delete those a day later: add
  `UPLOAD_SWEEP=off` to the env file
  BY HAND while the service is stopped (`printf '\nUPLOAD_SWEEP=off\n' >> ~/termtrail/termtrail.env`, the leading `\n` in case the
  last line was saved without one; `set-env.sh` ends by restarting the service). Then move `studyos.db`, `studyos.db-wal` and `studyos.db-shm`
  into `~/termtrail-data/before-restore/`, copy the backup to `studyos.db`, leave `deletions.journal`
  where it is. Once Sign in with Apple is deployed (the store branch), carry the Apple revocations
  still waiting in the database being replaced over to the restored one, still BEFORE the start
  (owner 2026-12-03, Q15; the journal does not cover them, so without this they are lost):
  `sqlite3 ~/termtrail-data/studyos.db "ATTACH '$HOME/termtrail-data/before-restore/studyos.db' AS cur; INSERT INTO apple_revocations (client, token, queued_at, tries, next_try_at) SELECT client, token, queued_at, tries, next_try_at FROM cur.apple_revocations WHERE token NOT IN (SELECT token FROM apple_revocations);"`
  (SQLite reads the moved `-wal` and `-shm` with it; a backup from before the store launch has no
  `apple_revocations` yet: then run it right after the first start, with `-cmd '.timeout 5000'`
  after `sqlite3`). Then start the service
  (`launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.amsima.termtrail.plist`). The files
  in `before-restore/` hold everyone's data and the server never deletes them: delete that folder
  (and empty the Trash) once the restored server runs, within 13 days at the latest.
  The server warns at every start that the sweep is off: once the restore is settled, take the
  `UPLOAD_SWEEP=off` line out of `~/termtrail/termtrail.env` again BY HAND (`set-env.sh` cannot
  remove a line: any value it is given replaces it) and restart
  (`launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail`).
- **What a restore must not bring back**: accounts deleted since the copy was made, AI turned off
  since, a privacy notice read since, a privacy-notice email sent since (which would be sent
  again), and a calendar link turned off or replaced since (its old address would work again). Every
  deletion, every "no" to AI, every reading of the notice, every step of that email and every
  calendar address turned off is also written to `~/termtrail-data/deletions.journal` (beside
  `studyos.db`: a SHA-256 of the account id and the time; for the notice its version, text
  fingerprint and language; for the email its state and dates; for a calendar link only the SHA-256
  of its old address, as `calendar_feeds_revoked` keeps it; never an address or a name; each line
  kept 15 days by the clock, one day longer than a backup; an encrypted copy of its last 7 days (up
  to 12 while the NAS keeps an older database copy) goes to pat-nas within minutes of each change,
  `deploy/nas-journal.sh`). At every start, before it answers anyone
  and before the one-time rebuild copies the database, the server does them again for any account
  that is back: deletes it again, turns AI off again where the copy still says yes, puts back her
  reading of the notice, puts back the email's latest state (an email that was being sent when the
  copy was made counts as perhaps sent: never sent again, never a reason to delete; a state the copy
  already has is never undone), and turns an old calendar address off again (it answers an empty
  calendar, as when she turned it off) (`server/src/deletionJournal.ts`; the log says
  `restored data: deleted again N account(s)…, notice reads put back R, notice emails put back E,
  calendar links turned off again C`). A calendar link she made after the copy was made is not in
  the copy: it stops working, and she makes a new one in Settings.
  The database notes every hour when it was last live, and the journal's first line says from when
  it holds everything (`since <time>`), so the start knows what a copy needs: lines older than 15
  days are still done again if the copy is older than that (backups are not deleted while the
  server is stopped), and dropped at the next hourly run. **If the journal cannot put a copy right**
  (the copy is older than the journal reaches, the journal is missing, or the copy is from before
  this version), the start warns `… The privacy-notice emails and deletions are HELD until you check
  and run noticeFollowUpCli.ts resume, which then keeps every account this copy shows was emailed;
  before it, run noticeFollowUpCli.ts kept <address> …`, and that job
  sends and deletes nothing (its time counts as time students could not act). The same hold, with a
  warning that names the clock, comes when the journal's first line is later than the server's time
  now: the clock is wrong, or was when the journal was last trimmed (if you restored nothing, fix
  the clock and run `resume --nothing-restored`, which keeps nobody: this database knows who read the
  notice. If the clock was ahead and is now right, a start may hold again until the first hourly run
  that finds the clock agreeing with Cloudflare's; run it again then). Every hourly run checks the
  clock against Cloudflare's, whatever the notice job is doing (off, held or not started included),
  and neither trims the journal nor notes the database's time while the two disagree, or while
  nobody has signed in for weeks and the clock cannot be checked (the log says
  `the deletions journal was left as it is this hour`); when the clock merely cannot be checked
  (the site cannot be reached from outside), it trims by this clock. Lines written while the clock was
  ahead carry a time in the future: the first hourly run that finds the clock agreeing with
  Cloudflare's dates them now (and the journal's first line, if it is in the future too), so they are
  kept 15 days from then, not from their wrong time; until the clock can be checked they are left as
  they are, and the hourly log says so (`server/src/deletionJournal.ts`). A withdrawal from AI dated
  now keeps the time it was written beside it, so a restore still undoes a yes given just before it.
  What may come back when the start holds: accounts deleted, AI turned off,
  notices read, notice emails sent and calendar links turned off between the copy and the journal's
  start. If a newer copy exists, restore that instead. Otherwise redo by hand any deletion you know
  was asked for in that time, then run `… src/noticeFollowUpCli.ts resume`. It KEEPS every account
  whose notice email the copy says was delivered: the copy cannot show whether she read the notice
  after it was made, so this rule never deletes her and never emails her again (the 2-year rule still
  applies; `status` counts them as kept). The others go on at the next hourly run. An account
  emailed after the copy was made, in the time the journal does not reach, has no record of it in
  the copy: BEFORE `resume`, run `… src/noticeFollowUpCli.ts kept <address>` for each address Cloudflare's Email
  Sending activity shows the notice email was sent to in that time, delivered or still queued (it
  asks for the address again, prints counts only, and keeps her as `resume` keeps the others,
  journalled); otherwise she gets the email a second time, with a date no earlier than her first. If
  an earlier restore had you run `kept` and this copy, or its journal, may be from before that, run it
  again for every address sent to after that earlier copy was made: a later restore keeps a kept
  account only if its journal holds the line. A restore the start cannot see as incomplete
  does not hold by itself: a journal put back from the copy on pat-nas may lack the old mini's last
  minutes (longer if the NAS could not be reached), and neither the start nor you can tell how much.
  So after every restore with the NAS journal copy, run `… src/noticeFollowUpCli.ts hold` (a reason
  after it is optional; it needs a database the server has started on or updated) before
  `NOTICE_FOLLOW_UP=off` comes out: it holds the job the same way, and the same checks and `resume`
  follow, for the time after the journal copy was made. (With the old mini's own journal, no hold
  is needed; with no journal, the start holds by itself.)
- **If the mini's own backups are gone** (its disk failed, or it was wiped), the newest nightly
  encrypted copy is on pat-nas. Do the opening of step 1 below (what must happen BEFORE any data
  reaches this Mac; the same as the first block of `docs/NAS_BACKUP.md` "Getting data back from a
  copy"), then follow that section from its step 1, in its order (the rest of step 1 and steps 2 to
  7 below say the same in short). Mind the deadline in "Copies the server cannot delete": until step 6 sets up both jobs on
  this Mac, nothing deletes the NAS copies (if you can't get there in time, `docs/NAS_BACKUP.md`
  "Mind the deadline" says what to delete by hand):
  1. on the Mac that will run Termtrail (the old mini too, once wiped or repaired: none of this
     carries over), BEFORE any data reaches it: FileVault on and finished
     (checklist item 1); the date and time set automatically (System Settings → General → Date &
     Time), since while the site cannot yet be reached from outside the server trims the journal by
     this clock; and the data kept out of Time Machine and any other backup of this Mac
     (`mkdir -p ~/termtrail-data ~/termtrail` then `tmutil addexclusion ~/termtrail-data ~/termtrail`;
     check with `tmutil isexcluded ~/termtrail-data ~/termtrail`: the whole of `~/termtrail`, so the
     logs, `termtrail.env` and the NAS login are covered), with Time Machine's automatic backups off
     and its local snapshots deleted (they are of the whole disk, exclusions or not), or the restored database,
     `before-restore/`, the logs and the settings are kept in its backups for weeks, past every
     promise ("Copies the server cannot delete").
     Then connect to the NAS in Finder and use its copies WHERE THEY ARE: don't copy the `.dmg` or the
     journal's `.enc` to this Mac. Set Termtrail up, `termtrail.env` included (`docs/NAS_BACKUP.md`
     step 3; `ALLOWED_EMAILS` and `ADMIN_EMAILS` as in "Settings" above; the two id lists wait for
     step 2), and stop the service so that it stays stopped through a restart:
     `launchctl bootout gui/$(id -u)/com.amsima.termtrail` (ignore "not loaded"), then
     `launchctl disable gui/$(id -u)/com.amsima.termtrail`. Setting it up can start it, and it must
     never start on the restored copy before step 5; `bootout` alone lasts only until the next
     restart or log-in, when the plist (RunAtLoad, KeepAlive) starts it again. Move any
     `studyos.db`, `studyos.db-wal` and `studyos.db-shm` into a new folder
     `~/termtrail-data/before-restore/` (they hold everyone's data and the server never deletes
     them: step 6). If Termtrail has already started on this Mac, it also made a `deletions.journal`
     with one `since …` line and nothing else (check with `cat`): move that into `before-restore/`
     too, or step 3 cannot put the real journal in place. Then open the newest `termtrail-YYYY-MM-DD.dmg` on the NAS and copy the
     `studyos-YYYY-MM-DD.db` inside it to `~/termtrail-data/studyos.db`;
  2. add `UPLOAD_SWEEP=off` to the env file BY HAND
     (`printf '\nUPLOAD_SWEEP=off\n' >> ~/termtrail/termtrail.env`: the leading `\n` keeps it off the
     end of a last line saved without one), not with `set-env.sh` (it ends with a restart, which
     fails while step 1 has the service disabled); and, now that the restored database is in place, put `SHARED_LECTURE_USERS`
     and `OWN_COURSES_ONLY_USERS` back by hand too, as they were, each id found as in "Settings"
     above (one line each: if setting up left a line for one, edit that line);
  3. put a journal beside `studyos.db` BEFORE the first start (it is done again only at a start):
     the old mini's own `deletions.journal` if its disk can still be read (then step 6's
     `--take-over` is needed: until it runs, neither job replaces or deletes the old mini's journal
     copy on the NAS, which must go within 6 days of the time in its name); otherwise the encrypted
     journal copy, read where it is on the NAS:
     `bash ~/termtrail/app/deploy/nas-restore-journal.sh /Volumes/<shared folder>/termtrail-backups/termtrail-journal-….enc`
     (`docs/NAS_BACKUP.md` "Getting data back", step 6: it asks for the backup passphrase, checks
     the copy, and says when it was made; if a copy outside `/Volumes` was used, delete it and
     empty the Trash). If the old mini's last nightly log said `notes in deletions.journal are dated
     after now`, or that log cannot be read ("Copies the server cannot delete"), delete every journal
     copy in `termtrail-backups` on the NAS now (`termtrail-journal-….enc` and any `.part`), the one
     just read included, as the script's last lines also say;
  4. add `NOTICE_FOLLOW_UP=off` the same way
     (`printf '\nNOTICE_FOLLOW_UP=off\n' >> ~/termtrail/termtrail.env`) unless the journal is the old
     mini's own (step 3), and keep it until step 7;
  5. only then start the service. If `before-restore/` holds a database being replaced (this Mac's
     own, from step 1) and Sign in with Apple is deployed, first carry its waiting Apple revocations
     over, with the command in "Restoring an older database" above (owner 2026-12-03, Q15). Check the
     off lines first
     (`grep -xE '(UPLOAD_SWEEP|NOTICE_FOLLOW_UP)=off' ~/termtrail/termtrail.env` shows both, or only
     the first with the old mini's own journal), then `launchctl enable gui/$(id -u)/com.amsima.termtrail`
     (step 1 disabled it), then
     `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.amsima.termtrail.plist`;
  6. once it runs from the restored copy: eject the image and the shared folder, delete
     `~/termtrail-data/before-restore/` and empty the Trash (within 13 days at the latest), and set
     up both NAS jobs on this Mac with the same shared folder (`docs/NAS_BACKUP.md` step 10; if the
     journal was the old mini's own, or there was none, run
     `bash ~/termtrail/bin/nas-journal.sh --take-over` once);
  7. turn things back on (`docs/NAS_BACKUP.md` step 11), or the upload sweep and the notice job stay
     off for good. If the journal came from the NAS copy, first run
     `… src/noticeFollowUpCli.ts hold` (the copy may lack the old mini's last minutes; the start
     cannot see that, so it does not hold by itself, and without a hold `resume` keeps nobody). With
     the old mini's own journal, skip it; with no journal, the start held by itself. Then redo the
     deletions you know of, and run `… src/noticeFollowUpCli.ts kept <address>` for each address Cloudflare's
     Email Sending activity shows the notice email was sent to after the copy was made, delivered or
     still queued (the
     copy has no record of those emails, so `resume` cannot keep those students; without it they get
     the notice email again, with a date no earlier than their first); then take `UPLOAD_SWEEP=off` and `NOTICE_FOLLOW_UP=off` out of
     `~/termtrail/termtrail.env` BY HAND and restart
     (`launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail`); then run
     `… src/noticeFollowUpCli.ts status`, and if it says the job is `HELD`, `… resume` (above: it
     keeps every account the copy says was emailed). The hold does not lift by itself, even with the
     off lines gone.

  The nightly copy holds the database only; the journal goes to the NAS on its own, within minutes
  of each change. With the NAS journal copy, the start does again everything up to when that copy
  was made; only what happened after it (normally the last few minutes; longer if the NAS could not
  be reached) is not done again, and the server cannot tell: that is why step 4 keeps the notice
  job off and step 7 holds it. With no journal at all, whatever happened after the database copy was made (up to
  about two days: the NAS gets one copy a night, of a daily backup that may already be a day old,
  and the copy's date says from when: accounts deleted, AI turned off, the notice read, a notice email sent, a calendar
  link turned off) is not done again, and the start HOLDS the privacy-notice emails and deletions
  by itself (it says the journal is missing) until you run `resume` (above), which keeps every
  account the copy says was emailed. Either way, redo by hand any deletion you know was asked for in
  the time no journal covers (Settings deletions you cannot know), and before `resume` run
  `kept <address>` (above) for each address Cloudflare shows the notice email was sent to in that
  time, delivered or still queued; otherwise it gets the notice email a second time, with a date no earlier than its first.
- **Never delete, move or restore `deletions.journal` with the database.** Things the journal does
  not cover, which every restore brings back: single notes, documents, reminders and the like that a
  student deleted after the copy was made; a Reset done since (her data from before the Reset comes
  back, though AI and her calendar link stay off: a Reset after a yes to AI is journalled like a no,
  owner 2026-12-03); and changes to the env file. Once the store branch is deployed, also: Apple
  tokens still waiting to be revoked in the database being replaced (unless carried over as above),
  Apple unlinks and sign-outs since the copy (a token she ended comes back until her next Apple
  sign-in or her deletion; ended sessions work again until they expire), and AI reports closed with
  `done` since (close them again). Tell students that anything they deleted after the copy's date
  may be back.
- **To go back to the copy made before the rebuild** (only if something is wrong): stop the service
  (`launchctl bootout gui/$(id -u)/com.amsima.termtrail`), move `studyos.db`, `studyos.db-wal` and
  `studyos.db-shm` into `~/termtrail-data/before-restore/` (delete it once the restored server runs,
  within 13 days at the latest), copy `backups/before-vacuum-<time>.db` to `studyos.db`, add
  `UPLOAD_SWEEP=off` by hand (above), leave `deletions.journal` where it is, carry the waiting Apple
  revocations over once Sign in with Apple is deployed (the command in "Restoring an older
  database"), start the service again;
  take the line out again by hand once settled (above).
- FileVault (decision 16) is what protects the disk blocks the old file used; the rebuild cannot
  reach them.

## AI asks first, and is DeepSeek only (2026-12-02)

- After this update AI is OFF for every account, the owner's partner included, until each student says "Use AI" in the AI notice (it opens the first time she saves a note or presses an AI button; Settings → AI study help turns it on or off). Tell the testers before deploying.
- The server sends a student's content to DeepSeek only with her current yes (`server/src/aiConsent.ts`). Nothing to configure.
- There is no Anthropic fallback any more. The env file needs `DEEPSEEK_API_KEY`. REMOVE every `ANTHROPIC_*` line from it: the client library still reads some of them (`ANTHROPIC_LOG=debug` would log every request with the student's note in it, `ANTHROPIC_CUSTOM_HEADERS` adds headers); the server shuts both out (`server/src/ai.ts` `deepSeek()`), but they have no reason to be there. Check the names only, never print the values: `grep -o '^[A-Z_]*=' ~/termtrail/termtrail.env`.
- AI requests are never resent behind her back: the client library's own retries are off, and the
  server's single retry (DeepSeek busy) checks her consent again first.
- `DEEPSEEK_BASE_URL` should normally be absent. In production it may only be DeepSeek's own `https://api.deepseek.com/...`; anything else turns AI off and the start-up log says "AI is OFF: DEEPSEEK_BASE_URL is not DeepSeek's own address". A local stand-in (localhost) is accepted only with `AI_LOCAL_STANDIN=1` as well, and the log then warns at every start; never set it on the live site.
- The offline quiz-bank scripts never read a student's imported transcripts (`scripts/lecture-quiz-bank.py` refuses them at the database level).

## The privacy pages and the privacy notice (2026-12-02)

- `deploy/update.sh` REFUSES to deploy while the privacy texts are interim (`POLICY_STATUS` in `client/src/legal/policy.ts`). The final wording is in `client/src/legal/*.md` (written 2026-12-02); YOU set it to `"final"` (in `client/src/legal/policy.ts` and `server/src/privacyNotice.ts`) after reading it and going through the checklist in `docs/PRIVACY_POLICY_DRAFT.md` (Cloudflare "Always Use HTTPS" on and Web Analytics off, FileVault on, no other copies of the data, `HOST` and `LOG_DIR` set). It checks what was FETCHED, before the checkout changes, so a refusal leaves nothing new on disk (a later restart, a reboot or `set-env.sh` still starts the same version).
- **Updating** (`deploy/update.sh`): fetch and check, fast-forward, then the NEW copy of the script runs; `npm ci`; the app is built into `client/dist.next` while the site keeps serving the old one; `npm test`; only then the new build is swapped in and the service restarted. Any failure (or no answer within 3 minutes of the restart) puts the previous checkout, packages and build back and restarts that. A checkout with local changes is refused.
- **The FIRST update after this lands**: the copy of `update.sh` on the Mac is the old one (it has none of the above), so run the new one straight from what was fetched: `cd ~/termtrail/app && git fetch && bash <(git show '@{u}:deploy/update.sh')`. Never run the old copy for this update.
- The server checks too (`server/src/privacyNotice.ts` `noticeState`): in production it asks for the notice, and records acknowledgements, only when the text is final AND the app it serves (`client/dist/build-policy.json`) was built with exactly that version and text. Otherwise nobody is asked, nothing is recorded, and every start says `WARNING: the privacy notice is OFF: …`. So no restart can lock students behind a notice their app cannot show, or record an interim text as acknowledged. An acknowledgement is stored with the fingerprint of the text she was shown; ANY change of the hashed texts (even a typo) asks everyone again.
- Withdrawing AI consent never waits for a new notice: the notice screen shows "Turn off AI study help" when AI is on, and the server lets that one request through.
- After the update, every student (the ~806 accounts made on 1–2 Dec included) sees the privacy notice at their next visit and must press "I've read this, continue" (or sign out, or delete the account) before anything else works. Tell the testers.
- The public pages are files of the build: `https://termtrail.com/privacy/` (Thai, with an "English" link), `/privacy/en/`, `/delete-account/`, `/delete-account/en/`. Without the trailing slash the server sends them on. Enter the English ones (`/privacy/en/`, `/delete-account/en/`) in Play Console (privacy policy, account deletion), App Store Connect and Google's OAuth consent screen, so reviewers land on English.
- Before the pages go live: hello@termtrail.com must receive mail (the pages publish it for deletion, copies and questions); the developer name on Play and the App Store must read "Patrick Tanna" (the delete page says so); Cloudflare must not cache HTML ("Cache Everything" would serve an old policy).
- A later change to the policy: announce it in the app at least 7 days ahead (`UPCOMING_CHANGE` and `changes.*.md`), then on the day add the new version (`client/src/legal/policy.ts` explains; `server/test/legalPages.test.ts` enforces it). Students then see the notice again, with what changed.

## Deploy checklist for the privacy branch (2026-12-03)

Everything the `privacy` branch needs on this Mac, in order. Names only whenever the env file is
read: `grep -o '^[A-Z_]*=' ~/termtrail/termtrail.env`, never the values.

**Before the deploy (the policy must be true on the day it is published):**

1. **FileVault ON**, and finished encrypting, before anything is published (System Settings →
   Privacy & Security → FileVault). The policy (section 9) says the server's disk is encrypted, and
   it is what protects the disk blocks the old database file used: the one-time rebuild cannot reach
   them.
2. **The backups folder.** The first hourly run after the deploy deletes, for good, every file in
   `~/termtrail-data/backups` older than 14 days, WHATEVER ITS NAME (hand-made `before-…` and
   `pre-…` copies too). Move anything you still need first, knowing that a copy kept anywhere else
   is no longer covered by the policy's "backups are deleted within 14 days".
3. **A backup before the one-time VACUUM.** The first start rebuilds the database file once
   (`dbMaintenance.ts`); it saves a checked copy, `backups/before-vacuum-<time>.db`, by itself first,
   and skips the rebuild (and says `skipped: … MB free`) without enough disk. First make your own
   copy, INSIDE `backups/` so it is deleted at 14 days like the rest:
   `sqlite3 ~/termtrail-data/studyos.db ".backup '$HOME/termtrail-data/backups/pre-privacy-$(date +%Y%m%d).db'"`.
   THEN check the space: the rebuild needs free space of at least three times the database (with
   its `-wal` file) plus 200 MB, the same sum the server makes. This prints both numbers in MB:
   `echo "needed $(( ($(stat -f %z ~/termtrail-data/studyos.db) + $(stat -f %z ~/termtrail-data/studyos.db-wal 2>/dev/null || echo 0)) * 3 / 1048576 + 200 )) MB, free $(( $(df -k ~/termtrail-data | awk 'NR==2 {print $4}') / 1024 )) MB"`.
   Free less than needed: make room first. A skipped rebuild is tried again every hour, but until it
   runs the cleared names stay in the database file's free space.
   Your copy, like every backup made before the deploy, still holds the students' names and Google
   picture addresses, which the deploy clears (migration 066, owner 2026-12-02): it goes with the
   rest at 14 days, so do not keep it anywhere else. Daily backups made from the deploy on copy only
   the live rows (`VACUUM INTO`), so they never hold the cleared text. The policy covers the 14
   days ("anything deleted, by you or by us, can stay in a backup for up to 14 days"); to end it
   sooner, delete `backups/pre-privacy-*.db` and the `studyos-*.db` files dated before the deploy
   once the deploy has run a few days without trouble.
4. **The env file** (`bash ~/termtrail/app/deploy/set-env.sh <NAME>` for each change):
   - `LOG_DIR` = `/Users/<you>/termtrail/logs`, set NOW, so logs are trimmed to 90 days from the first
     start (otherwise the first run of the new `update.sh` adds it and the server warns until then).
   - `VAPID_SUBJECT` = `mailto:hello@termtrail.com` (the code now defaults to it; set it so the file
     says it).
   - `HOST` absent or `127.0.0.1`: in production any other value now REFUSES to start (a failed
     health check, rolled back by `update.sh`).
   - `DEEPSEEK_API_KEY` present; `DEEPSEEK_BASE_URL` absent (or DeepSeek's own
     `https://api.deepseek.com/...`); no `ANTHROPIC_*`, no `AI_LOCAL_STANDIN`, no `UPLOAD_SWEEP`.
   - `SESSION_SECRET`: leave it as it is (it keys the reminders about deleted accounts in the lists).
   - `CLOUDFLARE_EMAIL_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`: not needed on the day, but before the first
     privacy-notice emails fall due (5 February 2027): "The privacy-notice email" above. Until then
     the server warns at every start that no mail is set up.
5. **The live database, counts only** (read-only):
   - quiz banks from private transcripts: see "Quiz banks made from a student's own transcript";
   - the legacy account: `sqlite3 -readonly ~/termtrail-data/studyos.db "SELECT COUNT(*) FROM users WHERE id = 'legacy-user-0001'"`.
     Its id is fixed, not random (the policy says account ids are random), and it holds early data
     of a real student. If nobody needs it, delete it after the deploy with `deleteAccountCli.ts
     legacy@studyos.local`.
6. **hello@termtrail.com** receives mail and someone reads it (send a test from another address).
7. **Cloudflare** (the owner's session, in the dashboard): "Always Use HTTPS" on (the server now also
   sends http to https and sets HSTS by itself); Web Analytics OFF (no `/cdn-cgi/rum` in a page's
   source); no "Cache Everything" for HTML; no feature that sets its own cookie (Bot Fight Mode's
   `__cf_bm`), or the policy needs a line about it.
8. **Copies the server cannot delete**: Time Machine or other backups of this Mac, copies of the live
   database on the MacBook (Phase 69 used one), any old Fly.io app or volume (delete it in Fly's
   dashboard), cloudflared's own logs (not at debug level, or deleted within 90 days). Keep
   `~/termtrail-data` and the whole of `~/termtrail` (logs, `termtrail.env`, the NAS backup's
   passphrase and NAS login, data copies in `exports/`) out of Time Machine and any other backup of
   this Mac (`tmutil addexclusion ~/termtrail-data ~/termtrail`), with Time Machine's automatic
   backups off (its local snapshots are of the whole disk, exclusions or not), and delete what Time
   Machine kept from before ("Copies the server cannot delete"). The nightly encrypted copy on
   pat-nas is covered once those NAS settings are confirmed: that shared folder's own Recycle Bin,
   Snapshots and Sync & Backup (or cloud backup) tasks are off (`docs/NAS_BACKUP.md` step 1);
   `deploy/nas-backup.sh` then deletes every copy dated 6 or more days ago (the newest is kept while
   no newer one has arrived, `FAILED: kept …` in its log each night, and goes at 12 days whatever
   happens), any dated after the day the NAS received it (made while this Mac's clock was fast; none
   while this Mac's clock is behind, which it logs), and any journal copy made before today, UTC
   (`deploy/nas-journal.sh` sends only the journal's last 7 days, up to 12 while a copy is kept, and
   replaces its copy within minutes and after every midnight UTC), also in a shared folder used before (`~/termtrail/nas-backup/old-shares`) until none of
   its copies is left.
9. **The texts**: read `client/src/legal/*.md` (both languages) and the AI notice (`ai.consent.*` in
   `client/src/i18n.tsx`), go through `docs/PRIVACY_POLICY_DRAFT.md` (checklist and lawyer
   questions), then set `POLICY_STATUS = "final"` in BOTH `client/src/legal/policy.ts` and
   `server/src/privacyNotice.ts`, run `npm test`, commit and push. `update.sh` refuses an interim
   policy.
10. **Tell the testers** (your partner included): after the update everyone sees the privacy notice
    and must press "I've read this, continue" before anything else works; AI is OFF for everyone
    until each presses "Use AI" in the new AI notice, which first asks whether she is 20 or older
    (or under 20 with a parent's or guardian's agreement).

**The deploy:**

11. **First put the code on the branch the Mac follows** (review fix 2026-12-03): `git -C ~/termtrail/app
    rev-parse --abbrev-ref '@{u}'` names it (`origin/pat-edits` on 2026-12-03). The code to deploy (since
    2026-12-03 the merged `store` branch, which holds `privacy`) must be fast-forwarded onto that branch and
    pushed; on the Mac, after `git fetch`, `git log -1 --oneline '@{u}'` must show it. Otherwise the
    command below runs the OLD script, redeploys the old version and still says "updated and healthy".
    The FIRST update runs the new script straight from what was fetched (the copy on the Mac is the
    old one): `cd ~/termtrail/app && git fetch && bash <(git show '@{u}:deploy/update.sh')`. Before
    it does anything it needs the npm registry: `npm ci` downloads the pinned `@fontsource` packages
    the fonts now come from.
    **If it rolls back AFTER the restart** (`update FAILED at step: health check`): the previous
    version runs again until the next deploy. It asks Google for the `profile` scope again, writes
    each name and picture address at sign-in (migration 066's triggers empty them at once and make
    the next start of the new version rebuild the file again), and overwrites nothing it deletes
    (no secure_delete), and its Reset account answers 500 (migration 065 has dropped `custom_events`,
    which that version's Reset still empties; review fix 2026-12-03): deploy again soon. So before
    deploying again, also re-arm the rebuild for whatever students deleted meanwhile:
    `sqlite3 ~/termtrail-data/studyos.db "DELETE FROM settings WHERE key = 'maintenance:vacuum-after-secure-delete-2026-12'"`.
    Then check the space again (item 3).

**After the deploy:**

12. `~/termtrail/logs/termtrail.out.log`: `migration applied: 066_no_name_or_photo.sql` (the names
    and Google picture addresses cleared), then `one-time database clean-up done … check ok` (if
    `skipped: … MB free` or `failed`: free space; it is tried again every hour, or restart the
    service; the cleared text leaves the file only with the rebuild). Counts only:
    `sqlite3 -readonly ~/termtrail-data/studyos.db "SELECT COUNT(*) FROM users WHERE COALESCE(name,'') <> '' OR COALESCE(avatar_url,'') <> ''"`
    must say 0; the first retention line, with `upload files N
    (first-look)` (deleting starts a day later; `UPLOAD_SWEEP=off` stops it, and must be set
    before restoring any older database). `termtrail.err.log`: no `WARNING` about `LOG_DIR`, the
    privacy notice being OFF, quiz banks from private transcripts, stored pictures, or lists naming a
    deleted account.
13. In a private window: `https://termtrail.com/privacy/en/` and `/delete-account/en/` load signed
    out; `curl -sI http://termtrail.com/` answers 301 to `https://termtrail.com/`; `curl -sI
    https://termtrail.com/` carries `strict-transport-security: max-age=31536000`.
14. With the review account: read the notice once; open Settings → AI study help, turn it on, choose
    an age, "Use AI"; turn it off again.
15. On a phone: iPhone, Library → Upload document → a photo uploads (as a JPEG); Android, sign in and
    out as two accounts and see the first one's Today never shows; Settings → Calendars text on both;
    walking directions with the real map key (Google's map still loads with third-party cookies
    off). The corrected calendar permission text (`Info.plist`) reaches iPhones only with a new build.
    Before each Play upload, run the on-device check against a LOCAL copy (never the live site):
    `bash native/scripts/android-debug.sh --run --server http://localhost:5280/` and
    `(cd native/android && ./gradlew :app:connectedDebugAndroidTest -PlocalServer)`. Older Android test
    builds hand the session cookie to the download manager until updated: make sure no phone but
    your emulator has one.
16. Enter `https://termtrail.com/privacy/en/` and `/delete-account/en/` in Play Console, App Store
    Connect and Google's OAuth consent screen; check the developer name reads "Patrick Tanna" on Play
    and the App Store. In Google Auth Platform → Data Access, remove `.../auth/userinfo.profile` from
    the scopes (keep `.../auth/userinfo.email`, and `calendar.freebusy` for busy times): the app now
    asks for the email scope only. In Play Console's Data safety, answer Name: No
    (`native/android/store/PLAY_CONSOLE.md`, section 11).

**On 7 December 2026 (the policy's first day):**

17. Verify the automatic Bangkok opening and `com.termtrail.beta-opening` cleanup job.
    It sets SIGNUPS_CLOSED=false and removes ALLOWED_EMAILS from the private settings file.
    The per-request date gate opens access without a restart. The ~806 accounts made on
    1–2 December can then sign in; each sees the notice at her next visit.
18. Owner and lawyer decisions still open (`docs/PRIVACY_POLICY_DRAFT.md`): DeepSeek's written answer
    on where and how long it keeps API data and whether it trains on it; whether to email the ~806
    accounts (and testers whose notes, photos, ink and documents went to DeepSeek before any notice
    existed); the under-20 rule; the legal ground for phone permissions; a postal contact address.

## Store launch: two rules decided before it (owner 2026-12-03)

For when the store branch (Sign in with Apple, the App Review sign-in) is merged and deployed. The
rest of its deploy steps come with it (`POLICY_CHANGES_STORE.md` section 5 in
`~/Documents/Projects/termtrail-store-launch/build/`, `docs/APPLE_SIGN_IN.md`).

- **The App Review sign-in address (Q17: "One new address").** `REVIEW_LOGIN_EMAIL` is a NEW address
  used for nothing else: not yours, not a student's, never used with Google or Apple, not in
  `ADMIN_EMAILS`. Keep it the same for the whole launch. Every account that was ever the review
  account stays one (it never reads the university's lectures, and is signed out at every start
  while review login is off), and while review login is on, an account with that address and no
  Google or Apple link is treated as one. So if it ever changes, delete each earlier review account,
  once for every earlier address, as "Deleting an account asked for by email" above does it:
  `cd ~/termtrail/app/server && /opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/deleteAccountCli.ts <earlier address>`.
- **Apple's Private Email Relay (Q12: "Register them").** Before the policy version that describes
  Sign in with Apple is in force: register with Apple (developer.apple.com → Certificates,
  Identifiers & Profiles → Services → Sign in with Apple for Email Communication) the domain
  `termtrail.com`, `hello@termtrail.com` (the address the policy gives students) and EVERY address
  you reply to students from. Make `termtrail.com`'s SPF include each service that really sends as those addresses, with
  DKIM, and check that Apple shows each passing; then reply once to a relay address and check it
  arrives (`docs/APPLE_SIGN_IN.md` section 4). Unregistered, Apple's relay refuses the mail, and
  your replies to a request sent from such an address do not arrive. (The privacy-notice email is
  never sent to a Hide My Email address, "The privacy-notice email" above, so Cloudflare's sending
  needs no registration; `noticeFollowUpCli.ts test` refuses a relay address.)
