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
To open sign-ups, remove `SIGNUPS_CLOSED` (or set it to anything but `true`) and restart the
service (`launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail`). Note that while the Google
project is in Testing, only its listed test users can get through Google at all.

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
/opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/exportAccountCli.ts someone@example.com ~/termtrail-export-YYYYMMDD
```

It writes, into a NEW folder only you can read, `termtrail-export.json` (every table with her rows,
the rows that hang off them, her results, when each of her sign-ins expires but never the session
ids) and `files/` (her uploaded files). It prints counts only. Send both to her address (zip them
if the mail service needs one file), then DELETE the folder (`rm -r ~/termtrail-export-YYYYMMDD`):
the policy says the copy is deleted from our computer once it is sent, and it is outside the 14-day
backup rule while it exists. A database the server has not updated is refused.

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
policy goes live, that nothing else keeps copies of `~/termtrail-data` or `~/termtrail/logs`:
Time Machine or other backups of the Mac mini, copies of the live database on another computer,
an old Fly.io volume, and cloudflared's own logs (which may hold `/cal/<token>.ics` addresses).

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
- **Restoring an older database**: its rows do not know about files added since, so the sweep would
  delete those a day later. Before you restore, add `UPLOAD_SWEEP=off` with
  `bash ~/termtrail/app/deploy/set-env.sh UPLOAD_SWEEP` (type `off`); the server then warns at
  every start that the sweep is off. Remove it again once the restore is settled.
- **What a restore must not bring back**: accounts deleted since the copy was made, and AI turned
  off since. Every deletion and every "no" to AI is also written to `~/termtrail-data/deletions.journal`
  (beside `studyos.db`: a SHA-256 of the account id and the time, nothing else; each line kept 15
  days, longer than any backup), and at every start, before it answers anyone, the server deletes
  again any of those accounts that is back and turns AI off again where the copy still says yes
  (`server/src/deletionJournal.ts`; the log says `restored data: deleted again N account(s)…`).
  Never delete, move or restore that file with the database. Things the journal does not cover:
  a Reset account done since the copy (her data from before the Reset comes back), and changes to
  the env file.
- **To go back to the copy made before the rebuild** (only if something is wrong): stop the service
  (`launchctl bootout gui/$(id -u)/com.amsima.termtrail`), move `studyos.db`, `studyos.db-wal` and
  `studyos.db-shm` aside, copy `backups/before-vacuum-<time>.db` to `studyos.db`, set
  `UPLOAD_SWEEP=off` (above), leave `deletions.journal` where it is, start the service again.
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
   dashboard), cloudflared's own logs (not at debug level, or deleted within 90 days).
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

11. The FIRST update runs the new script straight from what was fetched (the copy on the Mac is the
    old one): `cd ~/termtrail/app && git fetch && bash <(git show '@{u}:deploy/update.sh')`. Before
    it does anything it needs the npm registry: `npm ci` downloads the pinned `@fontsource` packages
    the fonts now come from.
    **If it rolls back AFTER the restart** (`update FAILED at step: health check`): the previous
    version runs again until the next deploy. It asks Google for the `profile` scope again, writes
    each name and picture address at sign-in (migration 066's triggers empty them at once and make
    the next start of the new version rebuild the file again), and overwrites nothing it deletes
    (no secure_delete). So before deploying again, also re-arm the rebuild for whatever students
    deleted meanwhile:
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

17. Open sign-ups: remove `SIGNUPS_CLOSED` AND `ALLOWED_EMAILS` (the policy, section 6, says the
    invite list is deleted when sign-ups open to everyone), then restart. The ~806 accounts made on
    1–2 December can then sign in; each sees the notice at her next visit.
18. Owner and lawyer decisions still open (`docs/PRIVACY_POLICY_DRAFT.md`): DeepSeek's written answer
    on where and how long it keeps API data and whether it trains on it; whether to email the ~806
    accounts (and testers whose notes, photos, ink and documents went to DeepSeek before any notice
    existed); the under-20 rule; the legal ground for phone permissions; a postal contact address.
