# Sign in with Apple, the App Review sign-in and AI reports: the owner's guide

The store launch (App Store and Google Play, December 2026) added three things that stay **off**
until their settings are on the live server:

- **Sign in with Apple**, beside Google, in a browser, in the iPhone app and in the Android app
  (App Store guideline 4.8 asks for it wherever Google sign-in is offered);
- the **App Review sign-in**, one fixed account for Apple's and Google's reviewers;
- **"Report this AI result"**, a button on every AI output (Google Play's AI-generated content
  policy).

This guide is the owner's: what is already done at Apple, what to make, where it goes, how to
switch each part on, check it, rotate it and switch it off. It describes the build as the store
launch spec defines it (`termtrail-store-launch/build/STORE_FIX_SPEC.md`, kept outside the
repository; its decisions are numbered D1 to D30). The code is the truth: if a step here and the
code disagree, the code and its tests win, and this guide is corrected.

Never paste the key, the review password or its hash into a chat, an email, an issue or a file in
the repository. Settings are typed at `deploy/set-env.sh`'s hidden prompt on the Mac mini.

## Activation agreed on 6 December 2026

**Setup completed later on 6 December:** the owner reconfirmed the 7 December date and approved creation of the dedicated Sign in with Apple key. The key is installed privately on the production host, both native and web client credentials pass Apple's non-user provider check, and the native App ID, Services ID, domain and callback were checked in Apple Developer. `termtrail.com` and `hello@termtrail.com` are registered for Private Email Relay with green SPF checks. Reviewer credentials and instructions are saved in App Store Connect; Google Play still blocks app creation while identity verification is pending. Real-phone Apple/relay/deletion and production report-receipt tests remain for activation. Details: `docs/research/FULL_FIX_LIST_2026-12-06.md`.

The owner chose **7 December**, keeping the published initial policy date. Production can stage
`STORE_FEATURES_FROM=2026-12-07`; Apple sign-in, reviewer login and AI reports remain off until
midnight Bangkok (6 December, 17:00 UTC), then their configured features activate without a restart.
An invalid date fails closed. Revocation processing is never disabled by this date.
`AI_REPORTS=on` and the two review-login settings are still required. Apple additionally requires
its actual Sign in with Apple key; an App Store Connect upload key is not a replacement.

`REVIEW_SAMPLE_DATA=on` fills a new review account with a marketing profile, three current courses,
three clearly labelled synthetic lecture notes/summaries and practice cards. It does not accept
privacy notices/AI consent, read RU transcripts, or change other students. Later sign-ins preserve
reviewer edits; deletion followed by sign-in creates new examples. Credentials belong in the
store consoles/password manager, not this document.

## 0. The order: the privacy policy first

Apple sign-in, the review login and AI reports collect things the privacy policy must describe
before they are collected: the Apple account ID and token, the review account's password hash, the
AI output a student reports. The sentences to add are listed in section 4 of the spec ("Policy text
to draft"); the privacy work owns `client/src/legal/*` and makes the change.

1. The policy version that describes them is **in force** (`POLICY_STATUS = "final"`, and its
   effective date reached). If the first final version (7 December 2026) went out without them,
   they need a new `POLICY_HISTORY` version, announced in the app at least 7 days ahead.
2. Only then set the variables below. Until then leave every `APPLE_*`, `REVIEW_LOGIN_*` and
   `AI_REPORTS` unset: the buttons do not show, the routes answer "off", and nothing is stored.
3. The unread-notice job now checks Apple separately for Apple-only accounts (6 December fix).
   When Apple sign-in is disabled, its client credentials are rejected, or the health check cannot
   confirm access, no notice email or unread-notice deletion runs for those accounts. Every blocked
   interval extends an already-sent deadline. Google-linked accounts retain the existing Google
   check. The Apple probe sends only the server's client credentials and a deliberately invalid
   code, never a student's email, token or account ID. Tests cover disabled/refused/offline Apple
   access and deadline preservation.

## 1. What is already done at Apple

On the developer account (team `D3KJUN7ZQH`):

- **App ID `com.patrick.termtrail`** (the iPhone app) with the **Sign in with Apple** capability,
  as the **primary App ID**, and the server-to-server notification address
  `https://termtrail.com/api/auth/apple/notifications`.
- **Services ID `com.patrick.termtrail.signin`** (browsers and the sign-in sheet used by the Android
  app and older iPhone builds), with Sign in with Apple configured: domain `termtrail.com`, return
  address `https://termtrail.com/api/auth/apple/callback`.

Both addresses are fixed in the code (`${APP_URL}/api/auth/apple/callback`); `APP_URL` on the
live server is `https://termtrail.com`.

## 2. Making the key

1. developer.apple.com → Certificates, Identifiers & Profiles → **Keys** → **+**.
2. Name it (for example "Termtrail Sign in with Apple"), tick **Sign in with Apple**, press
   **Configure**, choose the primary App ID `com.patrick.termtrail`, save, continue, register.
3. **Download** the `.p8` file. Apple lets you download it **once**. Note the **Key ID** Apple shows
   beside it (ten letters and digits): it is a setting, not a secret, but it is not written in any
   document.

Download it on the Mac mini itself if you can (Safari on the mini), so the file never travels. If
it was downloaded elsewhere, copy it over the local network (for example `scp`), then delete the
downloaded copy and empty the Trash there. A spare copy, if you want one, belongs in your password
manager, nowhere else. Losing it is not a disaster: make a new key (section 7).

## 3. Where the `.p8` goes

The server refuses a key in the wrong place (Apple stays off, with a start-up warning naming
`APPLE_PRIVATE_KEY_FILE`). The rules:

- an **absolute path with no spaces** (`deploy/set-env.sh` refuses spaces, quotes and `#`, and
  does not expand `~`);
- **outside the repository checkout** (`~/termtrail/app`), and outside the data, database and
  upload folders (the folders of `DB_PATH` and `UPLOAD_DIR`, `~/termtrail-data`). The server checks
  the file's real path, so a link into one of them is refused too;
- **mode 600**, owned by the user that runs the server (a key readable by others gives a
  "chmod 600" warning);
- never in the repository, a chat, an email, or a backup of the repository.

On the Mac mini (put the Key ID where `<KEY_ID>` is):

```bash
mkdir -p ~/termtrail/secrets && chmod 700 ~/termtrail/secrets
mv ~/Downloads/AuthKey_<KEY_ID>.p8 ~/termtrail/secrets/
chmod 600 ~/termtrail/secrets/AuthKey_<KEY_ID>.p8
```

`APPLE_PRIVATE_KEY_FILE` is then `/Users/<you>/termtrail/secrets/AuthKey_<KEY_ID>.p8`, written out
in full.

## 4. Private Email Relay (Hide My Email)

A student who chooses **Hide My Email** gives Termtrail an address at `privaterelay.appleid.com`.
Apple delivers mail to it only from domains and addresses registered with Apple.

1. developer.apple.com → Certificates, Identifiers & Profiles → **Services** → **Sign in with Apple
   for Email Communication** → configure.
2. Register the domain **`termtrail.com`** AND the individual address **`hello@termtrail.com`**,
   and every other address that will ever write to students.
3. Make `termtrail.com`'s SPF record (Cloudflare DNS) include the service that really sends as
   `hello@termtrail.com` (for example Gmail's "Send mail as", behind Cloudflare Email Routing).
   DKIM for that sender is recommended. Apple shows whether each domain passes.
4. Before submitting: from `hello@termtrail.com`, reply once to a relay address (sign in with
   Apple once with Hide My Email to get one) and check it arrives.

A relay address is just another address to Termtrail: it makes its own account, and while
`ALLOWED_EMAILS` is set it must itself be on the invite list (testers should choose "Share My
Email", or the owner adds their relay address).

## 5. Switching it on

One setting at a time, on the Mac mini; each run asks for the value at a hidden prompt and
restarts the service:

```bash
bash ~/termtrail/app/deploy/set-env.sh APPLE_TEAM_ID              # D3KJUN7ZQH
bash ~/termtrail/app/deploy/set-env.sh APPLE_KEY_ID               # the Key ID from section 2
bash ~/termtrail/app/deploy/set-env.sh APPLE_PRIVATE_KEY_FILE     # the full path from section 3
bash ~/termtrail/app/deploy/set-env.sh APPLE_BUNDLE_ID            # com.patrick.termtrail
bash ~/termtrail/app/deploy/set-env.sh APPLE_SERVICES_ID          # com.patrick.termtrail.signin
bash ~/termtrail/app/deploy/set-env.sh AI_REPORTS                 # on
```

Until the first three are all set and valid, each restart warns that Apple is partly configured
and names what is missing; that is expected. The three key settings alone start the revocation
worker; `APPLE_BUNDLE_ID` turns on the iPhone app's own Apple sheet, `APPLE_SERVICES_ID` the
browser and sign-in-sheet flows. `AI_REPORTS` must be exactly `on`.

Check, from any computer:

```bash
curl -s https://termtrail.com/api/auth/config
```

It must show `"apple":{"native":true,"web":true}` and `"aiReports":true` (and `"review":false`
until section 9). Then on the Mac mini, the start-up lines:

```bash
grep -h 'Sign in with Apple:' ~/termtrail/logs/termtrail.out.log ~/termtrail/logs/termtrail.err.log | tail -n 1
tail -n 40 ~/termtrail/logs/termtrail.err.log
```

The first says which store features are on (for example
`Sign in with Apple: iPhone app on, web on; App Review sign-in: off; AI reports: on`). The second
must show no new store warning: nothing about `APPLE_*` partly set, the key's place or mode, a test
`client_secret` that could not be signed, or tokens waiting to be revoked. (With the review login
on, `App Review sign-in is ON` is printed on purpose in production.) Warnings name settings only,
never values.

## 6. Trying each path

Do each once before submitting, with a real Apple ID of your own (never a student's):

- **A browser** (a computer): https://termtrail.com → "Sign in with Apple" → Apple's page →
  "Share My Email" → back on Termtrail, signed in. The log says `apple web: back, signed in`.
  With an address that already has a Google account, the same account opens (linked by email).
- **Hide My Email**: another Apple ID → "Hide My Email": a separate, new account.
- **The iPhone app** (a build made after this change, from TestFlight): the button opens Apple's
  own sheet (Face ID or the Apple ID password), and the app is signed in. Older builds that have
  the Google sign-in sheet but not the new plugin use that sheet for Apple too ("Signing in with
  Apple" in `docs/IOS_APP.md`).
- **The Android app**: the button opens Apple's page in a Custom Tab, which returns to the app
  signed in. Nothing in the Android code changed for this; it has not been tried on a device yet.
- **Delete account** (Settings → Delete account, on an Apple account): the token is revoked at
  Apple straight after the deletion; within seconds the log says
  `[StudyOS] apple revocations: 1 done, 0 waiting, 0 dropped`, and appleid.apple.com → Sign-In and
  Security → Sign in with Apple no longer lists Termtrail.
- **Both clients, then delete** (owner 2026-12-03 (Q3)): with one Apple ID, sign in with Apple in
  the iPhone app, then on https://termtrail.com in a browser (the same account opens: it is found
  by the Apple account ID), then Settings → Delete account. The website's sign-in replaced the
  iPhone app's token without revoking it (`keepAppleToken`), so only the website's token is sent
  to Apple: the log says `apple revocations: 1 done, 0 waiting, 0 dropped`. Termtrail must then be
  gone from that Apple Account's Sign in with Apple list (on the iPhone and at appleid.apple.com).
  If it is still listed, revoking the latest token does not end the whole authorization: choose
  Q3 option (b) (also queue a token that a newer sign-in replaces), change the code and test
  again. Until this passes, the privacy policy's word that a deletion ends Termtrail's link with
  the Apple Account rests on Apple's behaviour.
- **Delete, then sign in again at once** with the same Apple ID: a new, empty account, still
  signed in two minutes later. (Revoking the deleted account's token makes Apple send a
  `consent-revoked` for the same Apple ID, possibly after the new sign-in; it is older than the
  token the new account holds, so it is ignored: review fix 2026-12-03.)
- **Stop using Sign in with Apple for Termtrail**: in the Apple Account settings on an iPhone,
  open Termtrail's entry under Sign in with Apple, choose "Delete" ("ลบ"), then "Stop Using"
  ("หยุดการใช้") in the confirmation, which asks "Stop Using Sign in with Apple for Termtrail?"
  (iOS 27.2's own labels: owner 2026-12-03 (Q19)); or at appleid.apple.com → Sign-In and Security
  → Sign in with Apple (the website's labels were not checked). Apple tells the server
  (`consent-revoked`): the log says `apple notification <time>: consent-revoked, signed-out`, that
  account is signed out on every device, and the token it held is revoked by the worker within
  about a minute (`apple revocations: 1 done, …`). Signing in with Apple again opens the same
  account.

**What each of Apple's notifications does** (`handleAppleEvent` in `server/src/appleSignIn.ts`; the
log line `apple notification <time>: <type>, <result>` names the type and the result, nothing else):

- **`consent-revoked`** (she stopped using Sign in with Apple for Termtrail): if her account holds
  a token, the token is first queued for revoking with the client it was issued to, then the token,
  the client and `apple_token_at` are cleared and every session of hers is ended, all in one step
  (if the queueing fails, nothing changes and the server answers 500, so a retry by Apple finds the
  same account). `apple_sub` stays: it is how her account is found again. Result `signed-out`. The
  worker then sends the token to Apple: a 200, or `invalid_grant` (the link has already ended),
  deletes the row at once; any other answer is tried again (1, 5, 30 minutes, then hourly) until the
  row is 7 days old and the prune drops it (owner 2026-12-03 (Q20)). Why queue a token Apple has
  probably ended already: if the notice was really about an earlier authorization (she had signed
  in with Apple again, but the notice carried no `event_time`, or the server's clock was wrong), the
  token cleared is the one from her new sign-in, and without this that link at Apple would be left
  with no token to end it. A `consent-revoked` whose `event_time` is earlier than `apple_token_at`
  changes nothing and queues nothing (`ignored`).
- **`account-delete`** (her Apple Account itself was deleted), as before. An account with no
  Google link whose email is a Hide My Email address: the token fields are cleared (nothing is
  queued), every session is ended, then the account is deleted (`deleted`). Any other account:
  `apple_sub` and the token fields are cleared (nothing is queued) and every session is ended
  (`unlinked`); the account stays.
- **`email-disabled`, `email-enabled`**, any other type, or an Apple ID no account has: nothing
  (`ignored`).

## 7. Rotating the key

1. Make a new key (section 2) and put it beside the old one (section 3).
2. `set-env.sh APPLE_KEY_ID`, then `set-env.sh APPLE_PRIVATE_KEY_FILE` (each restarts).
3. Check the start-up lines (section 5) and, over the next hour, that the log never says
   `apple revocations: configuration rejected by Apple`.
4. **Only then** revoke the old key at Apple (Keys → the old key → Revoke) and delete its file.

## 8. Switching it off

- **Hide the Apple buttons, keep everything else running:** `set-env.sh APPLE_SIGNIN_OFF` with the
  value `true`. New Apple sign-ins are refused; revoking tokens of deleted accounts and Apple's
  notifications keep working. Students who made their account with a hidden Apple address cannot
  sign in meanwhile.
- **Removing Apple entirely:** also remove `APPLE_SERVICES_ID` and `APPLE_BUNDLE_ID`, but keep
  `APPLE_TEAM_ID`, `APPLE_KEY_ID` and the key file until **no account holds an Apple token and the
  revocation queue is empty**. The server warns by name at every start while that is not so
  ("Sign in with Apple tokens are waiting to be revoked: keep APPLE_TEAM_ID, APPLE_KEY_ID and
  APPLE_PRIVATE_KEY_FILE set"). To see the two counts (numbers only, nothing else):

  ```bash
  DB="$(grep '^DB_PATH=' ~/termtrail/termtrail.env | cut -d= -f2-)"
  sqlite3 "$DB" "SELECT (SELECT COUNT(*) FROM users WHERE apple_refresh_token IS NOT NULL), (SELECT COUNT(*) FROM apple_revocations);"
  ```

`set-env.sh` sets settings but does not remove them. To remove one, delete its line and restart:

```bash
sed -i '' '/^APPLE_SERVICES_ID=/d' ~/termtrail/termtrail.env
launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail
```

## 9. The App Review sign-in

App Review (Apple) and App access (Google Play) need an account that works at any time, from any
country, with no 2-step code. The review login is one fixed account with an email address and a
password, shown **only inside the apps** (a quiet "App Review sign-in" button at the very bottom of
the sign-in card; Thai "เข้าสู่ระบบสำหรับผู้ตรวจแอป (App Review)"). A browser never shows it.

**The address.** Choose a NEW address used for nothing else: never one of your own accounts,
never a student's. Never sign into it with Google or Apple (the server then refuses the review
login for it: "the address belongs to a real account"), and never list it in `ADMIN_EMAILS`,
`SHARED_LECTURE_USERS` or `OWN_COURSES_ONLY_USERS` (the server warns). It does not need to be on
`ALLOWED_EMAILS`, and it works while sign-ups are closed. The review account never sees the
university's lecture content, whatever `SHARED_LECTURE_USERS` says.

**Changing the address.** If you change `REVIEW_LOGIN_EMAIL` later, the next review sign-in makes
a new account; the earlier one stays marked as a review account (every account that was ever the
review account keeps its own `app_secrets` row), so it still never reads the lecture content, and
turning the review login off signs out all of them (review fix 2026-12-03). Delete the earlier account
with `npm run delete-account` if it is no longer needed.

**The password.** Make a long random one (16 characters or more) in your password manager. On the
Mac mini, make its hash:

```bash
cd ~/termtrail/app && npm run review-login-hash --workspace server
```

It asks for the password twice, shows nothing as you type, and prints only the hash and the line
`Set it with: bash deploy/set-env.sh REVIEW_LOGIN_PASSWORD_HASH`. The password itself is never
stored anywhere by Termtrail. Then:

```bash
bash ~/termtrail/app/deploy/set-env.sh REVIEW_LOGIN_EMAIL           # the new address
bash ~/termtrail/app/deploy/set-env.sh REVIEW_LOGIN_PASSWORD_HASH   # the hash just printed
```

`curl -s https://termtrail.com/api/auth/config` then shows `"review":true`. A hash in any other
form leaves the review login off, with a start-up warning.

**Where the email and password go**, and nowhere else:

- App Store Connect → the app → the version → **App Review Information** → tick "Sign-in
  required" → user name and password. The notes for the reviewer are in
  `native/ios/store/APP_STORE.md` (`review-notes`).
- Play Console → **App content** → **App access** ("Sign-in details") → user name and password,
  with the instructions in `native/android/store/PLAY_CONSOLE.md`, section 2.

Sign in once with it yourself in the iPhone or Android app before submitting: the privacy notice,
then onboarding. Wrong tries are limited per visitor (5 in 15 minutes, then "too many"), so a
stranger cannot lock the reviewers out.

**Reviewers may delete the account** (Settings → Delete account). Signing in again with the same
details makes a fresh, empty account; nothing needs doing.

**Turning it off** (after approval, if you want): remove both lines and restart.

```bash
sed -i '' '/^REVIEW_LOGIN_EMAIL=/d;/^REVIEW_LOGIN_PASSWORD_HASH=/d' ~/termtrail/termtrail.env
launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail
```

At start-up every review account is signed out everywhere (`review login off: review account signed
out` in the log). It can then be deleted like any account asked for by email, with the review
address (`npm run delete-account --workspace server -- <address>`, run on the Mac mini as
`docs/DEPLOY_SUBPATH.md`, "Deleting an account asked for by email", shows). Every update of the
apps goes through review again, so it will be needed again then.

## 10. Reading AI reports

"Report this AI result" stores the AI's output she reported and why, never her own text: for
combined lecture notes, the AI's summary lines and which of her passages went under each (by
reference), not the passages (once she has edited the summary, each line by its number instead of
its text); a summary she edited, or an ink reading she corrected, has no report
button (review fix 2026-12-03). Read them on the Mac mini, from time to time:

```bash
cd ~/termtrail/app/server
/opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/aiReportsCli.ts list
```

(`npm run ai-reports --workspace server -- list` is the same where the settings are in the
environment.) `list` shows id, date, kind, reason and the start of the text and comment; `show <id>`
one report in full; `done <id>` deletes it once looked at; `prune` deletes those older than 180
days (the server also does that every hour). It never prints an account id or email. Nobody is
answered from it: there is no reply to the student.

## 11. What is stored, and for how long

| What | Where | Kept until |
|---|---|---|
| Her Apple account ID (`sub`) | `users.apple_sub` | Her account is deleted (kept if she stops using Sign in with Apple for Termtrail: it is how her account is found again). Removed if Apple says her Apple Account itself was deleted. An account that only a hidden Apple address could reach is then deleted: only the token is cleared before the deletion, and `apple_sub` goes with the row, so if the deletion fails, Apple's retry of the notice still finds the account (review fix 2026-12-03). In her copy of her data. |
| The token Apple issues at sign-in, the client it was issued to (`com.patrick.termtrail` or `com.patrick.termtrail.signin`), and when it arrived | `users.apple_refresh_token`, `users.apple_client`, `users.apple_token_at` (the three are kept, replaced and cleared together) | Replaced at each Apple sign-in. When she stops using Sign in with Apple for Termtrail, the token is queued for revoking with its client, then the three are cleared (owner 2026-12-03 (Q20); a `consent-revoked` older than the token she holds now is ignored: it is about an authorization that already ended, such as our own revocation of a deleted account; `account-delete` has no such rule, review fix 2026-12-03); queued for revoking when the account is deleted. The token and client are never in her data copy, `/api/auth/me` or a log; the time the token arrived is in her data copy (not in `/api/auth/me` or a log). Not encrypted: useless without the `.p8`, which never enters the database. |
| Tokens waiting to be revoked: from a deleted account, a sign-in whose token is not kept, or a `consent-revoked` | `apple_revocations` (client id, token, times; no user id, no email) | Deleted when Apple confirms (or says the token is already dead), or 7 days after it was queued, never because of the number of tries. Tries back off: 1 minute, 5, 30, then hourly. |
| Her email address from Apple (possibly a Hide My Email address) | `users.email` (as for Google) | Her account. Apple never changes it later. |
| Apple's sign-in state | Nowhere: it travels inside the sign-in address itself, signed by the server | |
| One-time codes and used nonces | Server memory | 2 minutes (codes; an expired code can no longer be used and is cleared when the next code is made); until the token expires (nonces) |
| The id of each account that has been the review account | `app_secrets`, one row each (`review_account_id:<id>`) | Until that account is deleted; the row itself is removed at the next server start |
| The review password | Only its scrypt hash, in the env file | Until the line is removed |
| Wrong review tries (the visitor's internet address and a count) | Server memory, per visitor, never written or logged | Until that visitor's next try after 15 minutes, a correct sign-in, or the next server restart (15 minutes is the counting window, not a deletion time) |
| AI reports: kind, reason, the AI's output she reported (at most 2,000 characters; never her own text: for combined lecture notes, the AI's summary lines and which passage went under each, not the passages; once she has edited the summary, each line by its number instead of its text), her comment (at most 1,000), a reference to where it was shown | `ai_reports`, with her account | Until the owner closes it, at most 180 days. Reset and Delete account remove hers; her copy of her data includes them. Never sent to DeepSeek. |

Backups keep anything for up to 14 days, as for everything else. Apple's name for her is never
asked for (the scope is `email` only), and nothing from Apple is ever logged: the sign-in log lines
are fixed words with the time and the kind of device.

**Restoring an older copy of the database** (`docs/DEPLOY_SUBPATH.md`, "Restoring an older
database"). The deletion journal replays account deletions and AI withdrawals made since the copy,
and nothing else:

- Apple unlinks and sign-outs since the copy (`consent-revoked`, `account-delete` on an account
  that stays) are not replayed. A token she had ended comes back on her account, with no 7-day
  limit: it stays until her next Apple sign-in replaces it or her account is deleted; and her
  devices whose session had been ended are signed in again until each session expires.
- Tokens still waiting in `apple_revocations` (queued after the copy, while Apple was failing or
  the key was wrong) are lost unless carried over. Before starting the service on the restored
  file, copy them from the file that was moved aside. That step belongs in `DEPLOY_SUBPATH.md`,
  which the privacy work owns; until it is there, it is a hand-off in `docs/OPEN_ITEMS.md` ("Store
  launch") with the exact command.
- AI reports closed with `done`, or wiped by Reset, since the copy come back, until closed again or
  180 days after they were made.

## 12. The uptime check

`https://termtrail.com/api/up` answers `{"ok":true}` (200) while the server and its database work,
and `{"ok":false}` (503) when the database does not answer. It shows nothing else, sets no cookie,
and needs no sign-in. Point an uptime monitor at it. `/api/health` is unchanged.

## 13. Cloudflare

Apple's sign-in page posts back to `https://termtrail.com/api/auth/apple/callback`, and Apple's
servers post to `/api/auth/apple/notifications`. Neither can answer a challenge: no country block,
no Bot Fight Mode, Super Bot Fight Mode or JavaScript challenge on `termtrail.com/*`, or skip rules
for `/api/*`, `/cal/*`, `/support/*` and `/privacy/*`; and `/api/*` never cached. App Review signs
in from outside Thailand: check once from a non-Thai network or a VPN, in the TestFlight build,
with the review login.
