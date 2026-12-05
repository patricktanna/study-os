# Nightly encrypted copy on pat-nas

Asked for on 2026-12-03 ("Yes, set it up", then "Yes, journal too"). Before this, every backup sat
on the Mac mini's own disk, so if that disk died or the mini was wiped, everything was lost. Now one
encrypted copy of each night's backup also goes to pat-nas, the UGREEN NAS on the same home network,
and so does an encrypted copy of the deletions journal, within minutes of each change.

This protects against the mini's disk dying, or the mini being wiped. It does not protect against
anything that takes out the whole home, such as fire or theft of both machines.

## What it does

`deploy/nas-backup.sh` runs on the mini. The LaunchAgent `com.termtrail.nas-backup`
(`deploy/com.termtrail.nas-backup.plist`) starts it at 21:15 and again at 03:15. It runs the copy in
the app's checkout (`~/termtrail/app/deploy/`) when there is one, so `deploy/update.sh` updates it
too; otherwise it runs the copy in `~/termtrail/bin/`. Each run does these steps, in this order:

1. **Deletes from the NAS**:
   - every copy dated 6 or more days ago, except the newest while no newer one has arrived (below);
   - every copy dated after the day the NAS received it (made while the mini's clock was fast), once
     the clock is right again;
   - any `.part` file that a stopped upload left behind.

   This step comes first and needs only the NAS login, so nothing that goes wrong later (a full NAS,
   a bad backup or passphrase file, a full disk on the mini) can keep an old copy there.
   The NAS stamps every file with its own clock when it arrives, so the job can also tell when the
   **mini's** clock is behind. Then it deletes nothing for being dated in the future (that would be
   the newest good copies) and says so, until the clock is right.
   Why 6 days: the server makes a backup every time it starts and every 24 hours after that, so a
   copy dated D can hold data from any time on D. The privacy policy says backups are deleted after
   14 days, so the copy must be gone by D+14. Deleting at D+6 leaves 8 days (16 runs) of margin. The
   mini itself still keeps 14 days of backups for ordinary restores.
   **The last copy is kept** (asked for on 2026-12-03, "Yes, keep it"): if no newer copy has reached
   the NAS, the newest one stays past 6 days, so nights of failed copies never leave the NAS with
   none. It goes once it is 12 days old (2 days, 4 runs, of margin), newer copy or not, and in the
   same run that sends a newer one. Every night it is kept, the log says so (`FAILED: kept …`).
   Copies in an old shared folder get no such exception.
2. **Makes tonight's copy.** It takes the newest daily backup
   (`~/termtrail-data/backups/studyos-YYYY-MM-DD.db`) and checks it. It then makes a disk image
   encrypted with AES-256 (`termtrail-YYYY-MM-DD.dmg`) directly from that file, under the backup
   passphrase. No unencrypted copy is ever made. Finally it opens the image again and checks the
   database inside.
3. **Sends it.** The image goes to `termtrail-backups/` in the NAS shared folder chosen at setup,
   over encrypted SMB 3. It is sent as a `.part` file, its size on the NAS is checked, and only then
   is it renamed. So a copy under its final name is always a complete one.

The newest copy on the NAS is normally less than a day old, and can be up to about two days old: it
is the server's own daily backup, which the server makes when it starts and every 24 hours after
that, so at whatever time of day it last started. A copy already on the NAS is not sent again, even
if the server rewrote that day's backup later. (The journal copy is what covers the time since.)

It also checks the journal copy (next section): its age is logged, and a journal copy made before
today (UTC; from 01:00 UTC on), or made while the mini's clock was fast, is deleted. While it keeps a
last copy past 6 days, it writes that copy's date to `~/termtrail/nas-backup/journal-from`, so the
journal copy reaches back far enough for it, and has the journal job send one at once.

A journal copy that reaches back past 7 days is never left on the NAS without the database copy it
reaches back to ("If the mini stops for good" counts on that). The journal job reaches back only to
a copy it finds in the NAS folder. Before the nightly job deletes that copy (a newer one has
arrived, or it is 12 days old), it has the journal job send a new journal copy that no longer
reaches back to it and delete the others. If that fails, the copy stays for a later run, until it
is 12 days old. At 12 days it goes all the same, but first the nightly job deletes every journal
copy itself, holding the journal job's lock so that none is sent in between. There is then no
journal copy on the NAS until the journal job sends again, within 5 minutes once it can. Deleting
such a copy by hand takes one more step ("Checking it", `could not delete …`).

And if the shared folder was ever changed (setup, below), it deletes the copies left in the old one
by the same rules, then forgets that folder. The old folder's journal copies go at once, before its
database copies: the copy in the folder in use replaces them. While one of them cannot be deleted,
the database copies there stay, up to 12 days.

### The journal copy

`~/termtrail-data/deletions.journal` is what lets a restored backup redo what students did after it
was made: accounts deleted, AI turned off, the privacy notice read, the notice email's state, and
calendar links turned off or replaced (`server/src/deletionJournal.ts`). Without it, a restore brings those back. It changes during the
day, so a nightly copy is not enough: `deploy/nas-journal.sh`, run by the LaunchAgent
`com.termtrail.nas-journal` (`deploy/com.termtrail.nas-journal.plist`), sends it when it changes, every
5 minutes, and at load. Each run:

1. Takes the journal's lines from the last 7 days (cut at midnight UTC), of every kind the server
   writes, with a first line saying from when it holds everything. Every database copy on the NAS is
   newer than that, except a last copy kept past 6 days (above). While the nightly job keeps one, it
   names that copy's date in `journal-from`, and the cut is midnight UTC the day before that date
   (17 hours before the date began in Bangkok), so a restore from that copy can be redone in full
   too. Only while that copy is in the NAS folder: each run looks for it there first, so a
   `journal-from` naming a copy that is gone does no harm. Never more than 12 days before midnight
   UTC today. Older lines never leave the mini: sending
   more would keep notes on the NAS past the policy's 15 days.
2. If that is not what it last sent, or the copy on the NAS is named for another day (UTC), or (in a
   run that looked in the folder) is no longer there, it encrypts it under
   the backup passphrase (AES-256, `openssl` with PBKDF2, 600,000 rounds) with a check line at the
   end, decrypts it back to check, and sends it as `termtrail-journal-<UTC time>.enc` (as `.part`,
   size checked, then renamed). Only then does it delete every other journal copy on the NAS. So
   there is one copy, and never none, and a new one follows every midnight UTC: no note on the NAS is
   older than 8 days and a few minutes (13 days and a few minutes while a database copy is kept).
   If the journal job stops, the nightly job deletes its copy on the next UTC day: at most 13 days
   14¼ hours after its oldest note, or 14 days 20¼ hours if three nightly runs in a row are missed.
3. With nothing new, it does not touch the NAS.

Its log, `~/termtrail/logs/nas-journal.log`, holds only times, line counts and errors (89 days). Until
the server writes a journal (the privacy update), it does nothing.

A Mac that has never sent a journal copy does not replace one already on the NAS. That would be a new
Mac, its own journal still empty, deleting the lost mini's notes. `nas-restore-journal.sh` (in
"Getting data back") lets it send. If the old mini's own journal was put in place instead, or there
is nothing to restore, run `bash ~/termtrail/bin/nas-journal.sh --take-over`. The nightly job, too,
deletes only journal copies this Mac sent, and while such a copy from another Mac is there, it keeps
a database copy past 6 days (that copy may reach back to it), up to 12 days.

pat-nas sometimes drops a connection when they come quickly one after another. Both jobs try a
dropped connection once more after 10 seconds.

Only the encrypted image leaves the mini. Nobody, including the NAS's admin, can open it without the
passphrase. The log (`~/termtrail/logs/nas-backup.log`) holds only dates, sizes and errors, and drops
lines older than 89 days. Only one run happens at a time. A run that finds tonight's copy already on
the NAS does not send it again. A run that was killed leaves its work folder behind, and the next run
deletes it.

The NAS login, the shared folder's name and the passphrase are kept in `~/termtrail/nas-backup/` on
the mini (the folder is 700, the files 600). They are never in this repository.

## Setting it up

### 1. On the NAS (the owner, in the UGOS web page at http://pat-nas.local:9999)

- **A shared folder only for this**, for example `termtrail`:
  - **Turn its Recycle Bin off.** UGOS turns it on by default, and a copy the job "deletes" would
    otherwise just move there and stay, past the 14 days (and the journal job replaces its copy many
    times a day). For a folder that already exists, go to
    Files → Recycle Bin → Settings → Recycle Bin management, choose the folder, then empty the bin
    and disable it.
  - **Keep the folder out of every Snapshot plan, and out of every Sync & Backup or cloud backup
    task**, including any backup of the whole NAS. Each of these would keep copies the job cannot
    delete.
- **A user only for this**, for example `termtrail-backup`:
  - It must not be an admin.
  - Give it Read/Write on that folder and **No access** on every other folder, especially
    `personal_folder`. The mini keeps this login, so it should reach nothing else.
  - It needs no apps; file sharing (SMB) is enough.
  - Email is not needed. If UGOS insists on one, use one of your own.
  - Generate its password in 1Password. It must not start with a space.
- **The backup passphrase**: generate one in 1Password, at least 20 characters. **Without it, no copy
  can ever be opened.**

### 2. Installing the job on the mini (once, or on a new Mac)

First keep the data and the secrets out of Time Machine, before setup (step 3) writes the passphrase
and the NAS login (step 5 says why):

```bash
mkdir -p ~/termtrail-data ~/termtrail/nas-backup
tmutil addexclusion ~/termtrail-data ~/termtrail
tmutil isexcluded ~/termtrail-data ~/termtrail
```

An exclusion only keeps them off the backup disk. Time Machine's local snapshots on this Mac are of
the whole disk, exclusions or not (step 5). So also turn Time Machine's automatic backups OFF on
this Mac (the first line below, or System Settings → General → Time Machine), and delete its local
snapshots:

```bash
sudo tmutil disable
tmutil listlocalsnapshotdates /
sudo tmutil deletelocalsnapshots <date>
```

Run the last line for each date the list shows, until it is empty. The terminal needs Full Disk
Access (System Settings → Privacy & Security → Full Disk Access). Over SSH, turn on System Settings
→ General → Sharing → Remote Login (i) → Allow full disk access for remote users instead, or run
these lines in Terminal on the Mac itself. If this Mac's other work needs Time Machine, put both
folders on an APFS volume of their own that Time Machine leaves out instead
(`docs/DEPLOY_SUBPATH.md`, "Copies the server cannot delete").

Then install the jobs:

```bash
brew install samba
mkdir -p ~/termtrail/bin ~/termtrail/logs
cd ~/termtrail/app/deploy
install -m 700 nas-backup.sh nas-backup-setup.sh nas-journal.sh nas-restore-journal.sh ~/termtrail/bin/
for job in nas-backup nas-journal; do
  sed "s#__HOME__#$HOME#g" com.termtrail.$job.plist > ~/Library/LaunchAgents/com.termtrail.$job.plist
  launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.termtrail.$job.plist
done
```

Until the app's checkout on the mini contains these files, copy them from this repository instead.
The mini was set up that way on 2026-12-03 (the journal job the same day, before the server writes a
journal).

### 3. Setup (the owner)

On the mini, in a terminal. Over SSH, use `-t`, or what you type will not be hidden; the script
refuses to run without a terminal.

```bash
ssh -t patricktanna@pat-mac-mini.tail7378d8.ts.net 'bash ~/termtrail/bin/nas-backup-setup.sh'
```

It asks for:
- the shared folder's name;
- the NAS user and its password;
- the passphrase, twice.

None of the secrets are shown. It checks everything on the NAS first: the login, the
`termtrail-backups` folder (it makes it), and that a deleted file really goes (it puts a small file
there, deletes it, and warns if a recycle bin or snapshots show up in the shared folder). **It saves
nothing until all of that has worked**, so a run that stops part-way changes nothing.

It uses encrypted SMB. If the NAS takes the login only without encryption, it asks you to type
`sign` to accept a signed connection; the copies are encrypted either way, but their names and sizes
would cross the home network readable, so turning on SMB 3 encryption in UGOS is better. If the NAS
does not answer, it stops: try again in a minute.

Run it again to change any of these. A new passphrase only applies to new copies; older copies still
need the old one until they are deleted, within 6 days (12 for a last copy kept while no newer one
arrives). If the saved passphrase file has a line break
in it, it asks you to type the passphrase again. The journal copy is sent again at once, to the
folder and under the passphrase now saved. If you choose a different shared folder, the database
copies in the old one stay until each is 6 days old (its journal copies go at the next nightly run;
while one of them cannot be deleted, the database copies there stay, up to 12 days):
the nightly job goes on deleting them there, then forgets the
folder (`~/termtrail/nas-backup/old-shares` lists such folders). If the NAS user you use from then on
cannot reach the old folder, the job's log says so: delete its `termtrail-backups` by hand. Turn the
old folder's Recycle Bin off and empty it (as in step 1), or what is deleted there only moves into it.

### 4. The first copy

```bash
launchctl kickstart gui/$(id -u)/com.termtrail.nas-backup
```

Then read `~/termtrail/logs/nas-backup.log`.

### 5. Other backups of the mini

`~/termtrail/nas-backup/` holds the passphrase and the NAS login, and `~/termtrail/termtrail.env` the
server's secrets and the settings lists (`ALLOWED_EMAILS` among them). Keep all of `~/termtrail`, like
`~/termtrail-data`, out of Time Machine and any other backup of the mini. Step 2 excludes both
folders before setup writes anything; check that they still are with
`tmutil isexcluded ~/termtrail-data ~/termtrail`. The whole folder is excluded, not the env file on
its own: `set-env.sh` replaces that file, and an exclusion set on a file goes with it (the rest of
the folder is the app's checkout and scripts, which come back from git). An exclusion only applies to
backups made after it: if Time Machine backed up any of this before, delete those copies as
`docs/DEPLOY_SUBPATH.md` says ("Copies the server cannot delete").

An exclusion never reaches Time Machine's local snapshots either. They are APFS snapshots of the
whole disk, exclusions or not (`man tmutil`): one an hour while automatic backups are on, each kept
24 hours, and the one of the last backup kept until space is needed. They keep what the server
deletes past the 14-, 15- and 90-day promises, and a student's data copy past its `rm -r`. So keep
Time Machine's automatic backups OFF on the mini, with its local snapshots deleted (step 2), and
check that `tmutil listlocalsnapshotdates /` shows no date. Or put both folders on an APFS volume of
their own that Time Machine leaves out (it snapshots only the volumes it backs up).

## Checking it

- Run `tail ~/termtrail/logs/nas-backup.log` on the mini. A good night has a `sent termtrail-<date>…`
  or `already on the NAS: termtrail-<date>…` line, **with today's or yesterday's date**. Once copies
  are 6 days old, it also has a `deleted …` line. Once the server writes a journal, it also has
  `journal copy on the NAS: termtrail-journal-… (N hours old)`, with N under 21 (the copy is
  replaced after every midnight UTC, and the job runs at 14:15 and 20:15 UTC).
- Any `FAILED:` line means something needs you (the job also exits with an error). Some to look out
  for:
  - `could not delete …`: an old copy is still on the NAS. Delete it by hand today. If it is
    `termtrail-<date>.dmg` with the date in `~/termtrail/nas-backup/journal-from`, then run
    `bash ~/termtrail/bin/nas-journal.sh --now`: it ends without a message once the journal copy no
    longer reaches back to the deleted one. If it prints `FAILED`, delete every
    `termtrail-journal-…` in that folder by hand too (the journal job sends a new one once it can).
  - `the server's daily backups have stopped`: the server isn't making backups. Look at Termtrail
    itself.
  - `cannot list the NAS folder: …` (the run's first look at the NAS): nothing was sent and nothing
    was deleted. Fix the NAS or the login
    within a few days. The journal copy's deadline usually comes first: if the journal job cannot
    reach the NAS either, its copy there must be gone within 6 days of the time in its name. A
    database copy must be gone 14 days after its date; while one is kept past 6 days (next line),
    the journal copy reaches back to it and must be gone by then too.
  - `the journal copies on the NAS were not checked this run`: the NAS stopped answering during the
    run, after the steps before that line. The next run checks again; if it comes back night after
    night, treat it as the line above.
  - `kept termtrail-<date>.dmg, N days old`: tonight's copy has not reached the NAS for 6 days or
    more, so the last one is kept. Fix what the lines before it say. At 12 days it is deleted all the
    same, and the NAS has no copy.
  - `kept termtrail-<date>.dmg for a later run: the journal copy on the NAS reaches back to it`: a
    newer copy has arrived, but the journal job could not send a journal copy that no longer reaches
    back to the old one, so the old one stays. Read `~/termtrail/logs/nas-journal.log`. The next run
    tries again; at 12 days it goes all the same.
  - `kept termtrail-<date>.dmg for a later run: the NAS has a journal copy this Mac did not send`, or
    `… goes at 12 days old although the NAS has a journal copy this Mac did not send`: this Mac
    replaces a lost one and has not restored or taken over its journal copy yet. Finish "Getting data
    back", steps 6 and 10, today.
  - `every journal copy was deleted first`: the same as `kept … for a later run`, at 12 days: there is
    no journal copy on the NAS until the journal job sends again, within 5 minutes once it can. Read
    `~/termtrail/logs/nas-journal.log` today.
  - `stays although it is due to go`: a copy due to go stays because the journal copies that reach
    back to it could be neither replaced nor deleted first. Today, delete that `.dmg` by hand, then
    run `bash ~/termtrail/bin/nas-journal.sh --now`, as for `could not delete …` above.
  - `nas-journal.sh could not send a new journal copy at once`: read `~/termtrail/logs/nas-journal.log`;
    the journal job tries again within 5 minutes.
  - `could not write …journal-from`, `could not delete …journal-from` or `could not write
    …journal.sent`: the mini's disk is full, or `~/termtrail/nas-backup` cannot be written. Free disk
    space or fix that folder's permissions; the next nightly run writes the file again. Until then the
    journal copy may not reach back to a copy kept on the NAS (a restore from that copy is held by the
    server at its start), and it never reaches back to one that is gone.
  - `kept N database copies in the old shared folder …`: a journal copy there could not be deleted
    (the line before it). Delete that journal copy by hand today; the database copies then go at the
    next run.
  - `this Mac's clock is behind`: fix the mini's clock (System Settings → General → Date & Time).
    Until then, no copy is deleted for being dated in the future.
  - `dated after today (this Mac's clock was fast when they were made)`: the server made a daily
    backup while the clock was fast. Once the clock is right, the server deletes it within the hour
    (it checks its clock against the site from outside first). If it is still in
    `~/termtrail-data/backups/` a day later, delete it there by hand.
  - `no passphrase saved` or `the passphrase file has a line break`: nothing is sent (old copies
    are still deleted). Run setup again and type the passphrase from 1Password.
  - `cannot list the old shared folder …` or `the old shared folder … does not open`: if that folder
    still exists, delete its `termtrail-backups` by hand; then delete its line in
    `~/termtrail/nas-backup/old-shares`. (pat-nas gives the same answer for a folder that is gone and
    for one the backup user may not open, so the job never decides this by itself.)
  - `no journal copy on the NAS`, `the journal copy on the NAS … was made before today (UTC)`, or
    `deleted N journal copies from the NAS made before today (UTC)`: the journal job has stopped. Read
    `~/termtrail/logs/nas-journal.log`, and check it is loaded:
    `launchctl print gui/$(id -u)/com.termtrail.nas-journal`.
  - `deleted N journal copies from the NAS made while this Mac's clock was fast`: see the clock lines
    above.
  - `notes in deletions.journal are dated after now`: the server wrote them while the mini's clock was
    fast. Fix the clock if it still is. Once the server's hourly job finds its clock agreeing with
    Cloudflare's, it dates those notes now, and the line goes. Until then they stay in the NAS
    journal copy until 7 days (up to 12 while a database copy is kept) after their (wrong) date,
    which can be past the policy's 15 days, and
    the deadlines in "If the mini stops for good" are too late. Still there a day later: read the
    server's journal warnings (`grep -h 'deletions journal' ~/termtrail/logs/termtrail.*.log`).
  - `which this Mac did not send`: see "The journal copy" above.
- **Nothing alerts you on its own.** Look at the log after any change to the mini or the NAS, and
  once a week.
- **Once a month, check that the passphrase in 1Password opens the newest copy.** Do this without
  copying the copy anywhere:
  1. In Finder, choose Go → Connect to Server, enter `smb://pat-nas.local/<shared folder>`, and sign
     in as the backup user. **Untick "Remember this password in my keychain"** in that sign-in box:
     otherwise this Mac keeps a login that can delete every copy.
  2. Open `termtrail-backups` and double-click the newest `termtrail-YYYY-MM-DD.dmg` **there**. Don't
     copy it to the Mac: a copy, and that Mac's own backups of it, would outlive the 14 days.
  3. Type the passphrase from 1Password, and leave "Remember password in my keychain" unticked.
  4. Check that `studyos-YYYY-MM-DD.db` is inside, without opening or copying it, then eject the
     image and disconnect (eject the shared folder in Finder's sidebar).

## Getting data back from a copy

Use this only when the mini's own `~/termtrail-data/backups/` can't help, for example a dead disk, a
new machine, or the old mini once it was wiped or repaired (nothing on it carries over). Otherwise
follow "Restoring an older database" in `docs/DEPLOY_SUBPATH.md`.

**Mind the deadline.** Until both jobs run on the new Mac (step 10), nothing deletes the copies on
the NAS, and the new Mac's jobs never clean a shared folder the old mini used before. Reach step 10
by the deadline in "If the mini stops for good" (below), and clean those old folders by hand (same
section). If you can't reach step 10 in time, delete by hand:
- every journal copy by that deadline. If step 6 will use one, delete them only after
  `nas-restore-journal.sh` has read it: deleting it first loses everything it would redo. If you
  can't reach step 6 by then either, restore without a journal (step 5 keeps the notice job off).
- each `.dmg` within 13 days of its own date. Keep the older ones until step 2 has opened the newest
  (they are its fallback), then delete them.

**First, before any data reaches the Mac that will run Termtrail** (the opening of step 1 under
"If the mini's own backups are gone", in "Storage clean-up" of `docs/DEPLOY_SUBPATH.md`; the rest of
that step 1 is steps 1 to 4 below):
- FileVault on, and finished encrypting (System Settings → Privacy & Security → FileVault).
- The date and time set automatically (System Settings → General → Date & Time): until the site can
  be reached from outside, the server trims the journal by this clock.
- The data kept out of Time Machine and any other backup of that Mac:
  `mkdir -p ~/termtrail-data ~/termtrail`, then `tmutil addexclusion ~/termtrail-data ~/termtrail`,
  and check with `tmutil isexcluded ~/termtrail-data ~/termtrail` (the whole of `~/termtrail`, so
  the logs, `termtrail.env` and the NAS login are covered too: "Setting it up", step 5). Otherwise
  the restored database, `before-restore/` (step 4), the logs and the settings stay in that Mac's
  backups for weeks, past every promise in the policy.
- Time Machine's automatic backups OFF on that Mac (`sudo tmutil disable`), and its local snapshots
  deleted (`tmutil listlocalsnapshotdates /`, then `sudo tmutil deletelocalsnapshots <date>` for
  each, until the list is empty). The terminal needs Full Disk Access. Over SSH, turn on System
  Settings → General → Sharing → Remote Login (i) → Allow full disk access for remote users
  instead, or run these lines in Terminal on the Mac itself. The snapshots are of the whole disk,
  exclusions or not ("Setting it up", step 2). Or put both folders on an APFS volume of their own
  that Time Machine leaves out.

1. On the Mac that will run Termtrail, connect to the NAS as in the monthly check (step 1 there,
   keychain box unticked). Finder shows the shared folder at `/Volumes/<shared folder>`. **Don't copy
   the `.dmg` or the `.enc` to the Mac**: both are used where they are. Do all this before setting up
   the two jobs on that Mac (step 10).
2. In `termtrail-backups`, double-click the newest `termtrail-YYYY-MM-DD.dmg` and type the passphrase
   from 1Password (leave "Remember password in my keychain" unticked). Inside is
   `studyos-YYYY-MM-DD.db`. If it doesn't open, use the next-newest copy.
3. Set Termtrail up as in `docs/DEPLOY_SUBPATH.md`, including `termtrail.env`, from the copy of its
   other lines kept in 1Password (`docs/DEPLOY_SUBPATH.md`, "Settings": the NAS copies hold only the
   database and the journal). The four lists are not in that copy: they name people. Put back only
   `ALLOWED_EMAILS` and `ADMIN_EMAILS` here, as they were when the mini stopped. The two lists of
   account ids wait for step 5: their ids are only in the restored database. `ALLOWED_EMAILS` above
   all must come back the same, but once sign-ups have opened (`docs/DEPLOY_SUBPATH.md`, checklist
   item 17) it stays out: putting it back would sign out and refuse every account not on it.
   Then stop the service so that it stays stopped through a restart:
   ```bash
   launchctl bootout gui/$(id -u)/com.amsima.termtrail
   launchctl disable gui/$(id -u)/com.amsima.termtrail
   ```
   Ignore an error from `bootout` saying it isn't loaded. Setting Termtrail up can start it, and it
   must not start on the restored copy before step 7. `bootout` alone lasts only until the next
   restart or log-in, when the plist (RunAtLoad, KeepAlive) starts it again; a disabled service
   stays stopped, across restarts too, until step 7 enables it.
4. In `~/termtrail-data`, if any of `studyos.db`, `studyos.db-wal` and `studyos.db-shm` exist, move
   them into a new folder `~/termtrail-data/before-restore/`. They hold everyone's data, so delete
   that folder once Termtrail runs from the restored copy (step 10), and within 13 days at the
   latest. If Termtrail has already started on this Mac, it also made a `deletions.journal` with one
   `since …` line and nothing else (check with `cat`): move that into `before-restore/` too, or step
   6 cannot put the real journal in place. Then copy `studyos-YYYY-MM-DD.db` from the image to `~/termtrail-data/studyos.db` and
   check it:
   `sqlite3 "file:$HOME/termtrail-data/studyos.db?immutable=1" 'PRAGMA quick_check; SELECT COUNT(*) FROM users'`
5. Add `UPLOAD_SWEEP=off` to `~/termtrail/termtrail.env` by hand:
   ```bash
   printf '\nUPLOAD_SWEEP=off\n' >> ~/termtrail/termtrail.env
   ```
   The leading `\n` keeps it off the end of a last line saved without one. Don't use `set-env.sh`:
   it ends by restarting the service, which fails while step 3 has it disabled. Also add
   `NOTICE_FOLLOW_UP=off` the same way
   (`printf '\nNOTICE_FOLLOW_UP=off\n' >> ~/termtrail/termtrail.env`) unless you will use the old
   mini's own journal (step 6). Without a journal, or for the time after the NAS journal copy was
   made, the server doesn't know which notice emails went out or who read the notice, so it could
   send one twice or delete an account wrongly. Step 11 says when it can come out.
   Now that the restored database is in place, put `SHARED_LECTURE_USERS` and
   `OWN_COURSES_ONLY_USERS` back by hand too, as they were when the mini stopped (one line each; if
   setting up left a line for one, edit that line). Find each account's id in the restored database
   (`docs/DEPLOY_SUBPATH.md`, "Settings"):
   ```bash
   sqlite3 "file:$HOME/termtrail-data/studyos.db?immutable=1" "SELECT id, email FROM users WHERE lower(email) = lower('<address>')"
   ```
   List every id it shows: accounts whose addresses differ only in capitals are one person's. Use
   `immutable=1`, as in step 4, not `-readonly`: a copy made before the privacy update is in WAL
   mode, and with no `-shm` file beside it (there is none until the first start) `-readonly` cannot
   open it.
6. **The deletions journal must be in place before the first start.** The server redoes the journal
   only when it starts.
   - If the old mini's disk can still be read, its own `~/termtrail-data/deletions.journal` is the
     best one: put it beside `studyos.db`.
   - Otherwise, use the copy on the NAS, where it is. On the new Mac, in a terminal:
     `bash ~/termtrail/app/deploy/nas-restore-journal.sh /Volumes/<shared folder>/termtrail-backups/termtrail-journal-….enc`.
     It asks for the passphrase from 1Password, checks the copy, writes
     `~/termtrail-data/deletions.journal`, and says when the copy was made. Its last lines say to
     leave the copy on the NAS, with one exception, which it states too: if the old mini's last
     nightly log said `notes in deletions.journal are dated after now`, or that log cannot be read
     ("If the mini stops for good"), delete every journal copy in `termtrail-backups` now
     (`termtrail-journal-….enc` and any `.part`), the one just read included.
   - If neither exists, there is no journal: see step 9.
7. Only now start it. First check the off lines from step 5:
   ```bash
   grep -xE '(UPLOAD_SWEEP|NOTICE_FOLLOW_UP)=off' ~/termtrail/termtrail.env
   ```
   It must show both lines, or only the first if you used the old mini's own journal (step 6). If
   one is missing, look at the end of the file and fix it by hand: a line glued onto the one before
   it shows nothing here, and spoils that line too. Then enable the service (step 3 disabled it, and
   a disabled service won't load) and start it:
   ```bash
   launchctl enable gui/$(id -u)/com.amsima.termtrail
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.amsima.termtrail.plist
   ```
   Then check the start:
   `grep -hE 'server listening|restored data|HELD' ~/termtrail/logs/termtrail.*.log`
   (the server moves its live logs into dated files every hour, so this looks in all of them). A
   `restored data:` line shows only if the journal redid something. Whether the privacy-notice
   emails and deletions are held, step 11's `status` says for sure.
8. Uploaded files (photos, documents) are **not** in the copy. Notes and documents whose files are
   missing will show without them.
9. **What comes back.** Everything a student deleted after the copy was made comes back:
   - single notes, documents, reminders and the like;
   - a Reset account.

   Without a journal (neither the mini's nor the NAS copy), these come back too:
   - accounts deleted, or AI turned off;
   - notices read, and notice emails sent;
   - calendar links turned off or replaced.

   With the NAS journal copy, those from after the journal copy was made come back (step 6 says
   when that was): what the old mini did after it is not in it. The journal copy reaches back to
   every database copy the nightly job keeps, the last one kept past 6 days included. If the database
   copy is older than the journal reaches all the same (the start says the journal begins after the
   copy), those from the time in between come back too.

   Redo the deletions you know of by hand (for example email requests you handled), and tell
   students that anything they deleted after the copy's date may be back.
10. Eject the image and the shared folder. Delete `~/termtrail-data/before-restore/` (step 4) once
    Termtrail runs from the restored copy, and empty the Trash. Then install and set up both jobs on
    the new Mac (above, with the same shared folder), so the NAS copies keep being deleted. If you
    restored the journal with `nas-restore-journal.sh`, the new Mac's journal job replaces the NAS
    copy by itself. The exception is the one in step 6: if the old mini's last nightly log said
    `notes in deletions.journal are dated after now`, or that log cannot be read, every journal copy
    is deleted by hand straight after the script has read one, that one included: don't wait for
    the job. If you used the old mini's own journal, or there was none, run
    `bash ~/termtrail/bin/nas-journal.sh --take-over` once, right after setup step 3 and before the
    first copy (step 4) or the next 21:15 or 03:15: until then, neither job replaces or deletes the
    old journal copy on the NAS, and the nightly job keeps a database copy past 6 days while it is
    there (up to 12 days).
11. **Turn things back on.** The notice tool is run as
    `cd ~/termtrail/app/server && /opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/noticeFollowUpCli.ts <command>`.
    - If the journal came from the NAS copy, first run it with `hold`. The copy may lack the old
      mini's last minutes, and a student who read the notice then would count as not having read it
      and could be deleted; the server cannot see that by itself. (With the old mini's own journal,
      skip this; with no journal, the server held by itself at the start.)
    - Check who was emailed since the copy (Cloudflare's Email Sending activity) and redo the
      deletions you know of.
    - Take `UPLOAD_SWEEP=off` and `NOTICE_FOLLOW_UP=off` out of `~/termtrail/termtrail.env` (by hand)
      and restart: `launchctl kickstart -k gui/$(id -u)/com.amsima.termtrail`.
    - Run the tool with `status`. If it says the job is `HELD`, first run it with `kept <address>`
      once for each address Cloudflare's Email Sending activity shows the notice email was sent to
      after the copy was made (after the journal copy, with the NAS one; after the database copy,
      with no journal), delivered or still queued. It asks for the address again and prints counts
      only. This copy has no record of those emails, so without this step that student gets the
      notice email again, with a date no earlier than her first.
    - Then run it with `resume`, which KEEPS every account already emailed in this copy and every
      address you named with `kept` (never deleted or emailed again by this rule; the 2-year rule
      still applies). The hold does not lift by itself, even after the off-switch is gone.
      `docs/DEPLOY_SUBPATH.md` "Restoring an older database" says more.

## If the mini stops for good

That is, it is lost, stolen or given away, or its disk dies. The copies on the NAS are covered by
the policy's promises too (backups 14 days, journal notes 15), and once no Mac runs both jobs,
nothing deletes them. Look in `termtrail-backups` (connect as in the monthly check, step 1), and in
every other shared folder the old mini used: its `~/termtrail/nas-backup/old-shares` lists them, if
its disk can still be read; otherwise look in each shared folder in UGOS for a `termtrail-backups`.
For each file, go by the date or time in its name. If its Date Modified in Finder (the NAS's own
clock) is a day or more before that, the mini's clock was fast when it was made: go by Date
Modified instead. **The deadline** is whichever of these comes first:
- 6 days after the **oldest** journal copy (`termtrail-journal-<UTC time>.enc`, or a `.part` of
  one), in any of those folders. A journal copy holds notes from up to 8 days before it was made,
  or, while a database copy was being kept, from the day before that copy's date: the next deadline
  covers that one, as neither job leaves such a journal copy without that database copy. Only a hand
  deletion can: if no database copy is left in a folder, or you deleted one there by hand without the
  `nas-journal.sh --now` step in "Checking it", delete its journal copies at once. It can be days older than the day the mini stopped, if the journal job had stalled or the
  NAS could not be reached.
- 13 days after the date of the **oldest** database copy (`termtrail-YYYY-MM-DD.dmg`). Each copy must
  be gone 14 days after its date, and the oldest can be 11 days old already, if the last copy was
  being kept ("What it does").

If the old mini's last nightly log said `notes in deletions.journal are dated after now`, or that log
cannot be read (it is in the old mini's `~/termtrail/logs`, which no backup keeps), don't wait:
delete every journal copy (`termtrail-journal-….enc` and any `.part`) as soon as nothing needs it:
at once, unless step 6 of "Getting data back" will use one (you restore from the NAS and the old
mini's own journal can't be read). Then delete them all straight after `nas-restore-journal.sh` has
read the one used, that one included (the script's last lines say so too): deleting it first loses
everything it would redo. (The restored server dates those notes now once its clock agrees with
Cloudflare's.)

By then, either have Termtrail running with both jobs on another Mac ("Getting data back", step 10),
which deletes the old copies in `termtrail-backups` by date, or delete that folder by hand. Either
way, delete by hand the `termtrail-backups` in any other shared folder the old mini used: the new
Mac's jobs don't know about them. Check that each such folder's Recycle Bin is off and empty
("Setting it up", step 1), or the deletes only move the copies into it.

If the mini is given away or sent for repair, erase it first (System Settings → General → Transfer
or Reset → Erase All Content and Settings): it holds the database, its backups and the NAS login. If
it is lost or stolen, its disk is encrypted (FileVault), but change the backup user's password in
UGOS all the same, and type the new one into setup on the next Mac.

To stop the copies for good:
1. Run `launchctl bootout gui/$(id -u)/com.termtrail.nas-backup` and
   `launchctl bootout gui/$(id -u)/com.termtrail.nas-journal`.
2. Delete the `termtrail-backups` folder on the NAS, and the one in any shared folder listed in
   `~/termtrail/nas-backup/old-shares`. Check first that each of those folders' Recycle Bin is off
   and empty ("Setting it up", step 1), or the folders only move into it.
3. Delete `~/Library/LaunchAgents/com.termtrail.nas-backup.plist`,
   `~/Library/LaunchAgents/com.termtrail.nas-journal.plist` and `~/termtrail/nas-backup/`.
