#!/bin/bash
# Termtrail: keep an encrypted copy of the deletions journal on pat-nas, sent within minutes of each
# change (owner 2026-12-03, "Yes, journal too"). docs/NAS_BACKUP.md, "The journal copy".
#
# Why: ~/termtrail-data/deletions.journal (server/src/deletionJournal.ts) is what lets a restored
# backup redo deletions, "no" to AI, notice reads, notice-email states and calendar links turned off
# or replaced after the backup. If the Mac mini's disk is lost, that file goes with it, and a restore from the
# NAS copy of the database (nas-backup.sh) could redo none of them. With this copy on the NAS, only
# what happened in the last minutes before the loss (longer, while the NAS could not be reached) is
# not redone.
#
# Each run (launchd starts it when the journal changes, every 5 minutes, and at load):
#   1. Takes the journal's complete, well-formed lines from the last KEEP_DAYS (7) days, cut at
#      midnight UTC. Every database copy on the NAS is newer than that (they are deleted at 6 days,
#      nas-backup.sh), except a last copy kept up to 12 days while no newer one arrives. While it keeps
#      one, nas-backup.sh writes its date (YYYY-MM-DD, a Bangkok day) to journal-from, and the cut is
#      then midnight UTC the day before that date, 17 hours before the day began in Bangkok, so a
#      restore from that copy can redo everything too (review fix 2026-12-04, after the owner's "Yes,
#      fix it" to keeping 13 days; only while a copy is kept, so the deadlines in docs/NAS_BACKUP.md
#      "If the mini stops for good" stay as they were). Only while that copy is in the NAS folder:
#      while journal-from names a date, each run looks for termtrail-<date>.dmg there first, and
#      without it cuts at 7 days, so a journal-from naming a copy that is gone (deleted by hand, or in
#      a shared folder used before) never makes a journal copy that reaches back to nothing (review
#      fix 2026-12-04). Never more than LONGEST_DAYS (12) days before
#      today's midnight UTC, should that file be left behind: no copy the nightly job keeps needs more
#      (it deletes one at 12 days by its Bangkok date, which is never earlier than its UTC one). Nothing
#      older ever leaves this Mac: reaching further back would keep notes on the NAS past the policy's
#      15 days. The first line says from when it holds every event
#      ("since <time>", as the server writes it): the later of the journal's own and that cut. A
#      restore whose database is older than that is caught by the server at start (RESTORE_HOLD_KEY).
#   2. If that differs from what was last sent, or the last copy's name is from another UTC day (so a
#      new copy follows every midnight UTC, and nas-backup.sh can take a copy made before today, UTC,
#      as a sign that this job has stopped; the name, not the time the upload ended, because that is
#      what nas-backup.sh goes by): encrypts it (AES-256-CBC, PBKDF2 600,000 rounds, the
#      backup passphrase) with a SHA-256 line at the end, decrypts it back to check, sends it as
#      termtrail-journal-<UTC time>.enc (as .part, size checked, then renamed), and only then deletes
#      every other journal copy on the NAS: one copy, never none. So no note on the NAS is older than
#      8 days and a few minutes (13 days while a database copy is kept): the copy made on a UTC day
#      reaches back 7 days before that day's midnight (12 at most) and is replaced just after the next
#      midnight.
#      Also when the copy journal.sent names is no longer in the NAS folder (only checked in a run
#      that lists it for 1. above; nas-backup.sh resets journal.sent when it deletes every copy).
#   3. Looks again (a change made during the upload starts no new run), up to 5 times.
#
# nas-backup.sh runs it with --now before it deletes the database copy that journal-from named (and
# after it changes journal-from): then it waits for a run under way instead of leaving it to that
# one, sends a new copy even if nothing changed, and exits 0 only once that copy is on the NAS and
# every other journal copy is deleted. So a journal copy reaching back past 7 days is never on the
# NAS without the database copy it reaches back to (review fix 2026-12-04).
# With nothing new it does not touch the NAS. Nothing is logged but times, line counts and errors
# (~/termtrail/logs/nas-journal.log, 89 days); one error repeated every 5 minutes is logged once.
# Before the server writes a journal (the privacy update), or before nas-backup-setup.sh, it does
# nothing.
#
# A Mac that has never sent a journal copy does not replace one already on the NAS: that would be a
# new Mac whose own journal is still empty, about to delete the lost Mac's notes. Restore it first
# (nas-restore-journal.sh, which then lets this Mac send). If this Mac already has the old one's own
# deletions.journal in place, or there is no journal to restore, run `bash nas-journal.sh --take-over`.
set -euo pipefail
umask 077
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin

DATA="${TERMTRAIL_DATA:-$HOME/termtrail-data}"
CONF="${NAS_BACKUP_CONF:-$HOME/termtrail/nas-backup}"
LOG="${NAS_JOURNAL_LOG:-$HOME/termtrail/logs/nas-journal.log}"
REMOTE_DIR="${NAS_DIR:-termtrail-backups}"
JOURNAL="$DATA/deletions.journal"
SENT="$CONF/journal.sent"   # "<sha256 of what was sent> <its name on the NAS> <when, epoch seconds>"
KEEP_DAYS=7                 # see 1. above
LONGEST_DAYS=12             # UTC days: never further back than this, whatever journal-from says (1. above)
FROM="$CONF/journal-from"   # written by nas-backup.sh: the date of the database copy it keeps past 6 days
ITER=600000

if [ "${1:-}" = "--take-over" ]; then
  [ -d "$CONF" ] || { echo "Not set up yet: run nas-backup-setup.sh first." >&2; exit 1; }
  [ -s "$SENT" ] || printf -- '- taken-over 0\n' > "$SENT"
  echo "This Mac now sends the journal copy; the next run replaces the one on the NAS."
  exit 0
fi
NOW=""; [ "${1:-}" != "--now" ] || NOW=1   # see the end of the comment above

mkdir -p "$(dirname "$LOG")"
# Logs a line unless it is the same as the last one; says whether it wrote.
log() {
  local last; last="$(tail -n 1 "$LOG" 2>/dev/null | cut -d' ' -f2- || true)"
  [ "$last" != "$*" ] || return 1
  printf '%s %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*" >> "$LOG"
}
work=""
trap '[ -z "$work" ] || rm -rf "$work"' EXIT
fail() { if log "FAILED: $*"; then echo "nas-journal FAILED: $*" >&2; fi; exit 1; }

# Not set up yet (nas-backup.sh says so every night), or no journal yet: nothing to do. With --now
# that is a failure: nothing was sent.
if ! { [ -d "$CONF" ] && [ -s "$CONF/passphrase" ] && [ -s "$CONF/smb-auth" ] && [ -s "$CONF/share" ]; }; then
  [ -z "$NOW" ] || { echo "nas-journal: not set up" >&2; exit 1; }
  exit 0
fi
if [ ! -e "$JOURNAL" ]; then
  [ -z "$NOW" ] || { echo "nas-journal: no $JOURNAL" >&2; exit 1; }
  exit 0
fi
# One run at a time; the running one looks again after its upload. --now waits for it (10 minutes
# at most), since the caller deletes a database copy once this run has sent.
exec 8>"$CONF/journal.lock"
if [ -n "$NOW" ]; then
  lockf -t 600 8 2>/dev/null || { echo "nas-journal: another run held the lock for 10 minutes" >&2; exit 1; }
else
  lockf -t 0 8 2>/dev/null || exit 0
fi

keep="$(date -u -v-89d +%Y-%m-%d)"
if [ -f "$LOG" ] && [[ "$(head -c 10 "$LOG")" < "$keep" ]]; then
  awk -v k="$keep" 'substr($0, 1, 10) >= k' "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi
for old in "$CONF"/jwork.*; do [ ! -d "$old" ] || rm -rf "$old"; done

SHARE="${NAS_SHARE:-//pat-nas.local/$(head -n 1 "$CONF/share")}"
PROTECTION="$(head -n 1 "$CONF/protection" 2>/dev/null || echo encrypt)"
case "$PROTECTION" in encrypt|sign) ;; *) fail "unknown protection '$PROTECTION' in $CONF/protection";; esac
# One smbclient command per call (so its exit code is that command's), never longer than 2 minutes.
smb_once() {
  perl -e 'alarm shift; exec @ARGV' 120 \
    smbclient "$SHARE" -A "$CONF/smb-auth" -m SMB3 --client-protection="$PROTECTION" -D "$REMOTE_DIR" -c "$1" < /dev/null 2>&1
}
# pat-nas sometimes drops a connection when they come quickly one after another (seen 2026-12-03:
# "tree connect failed: NT_STATUS_CONNECTION_DISCONNECTED" right after an upload), so a dropped
# connection is tried once more after a pause. Every command here is safe to repeat: put writes
# the same .part again, and a delete or rename the first try did is checked for by the caller.
smb() {
  local out rc=0
  out="$(smb_once "$1")" || rc=$?
  if [ "$rc" -ne 0 ] && printf '%s\n' "$out" | grep -qE 'NT_STATUS_(CONNECTION_(DISCONNECTED|RESET|ABORTED|REFUSED)|IO_TIMEOUT|NETWORK_NAME_DELETED|PIPE_BROKEN)'; then
    sleep "${SMB_RETRY_PAUSE:-10}"; rc=0; out="$(smb_once "$1")" || rc=$?
  fi
  printf '%s\n' "$out"; return "$rc"
}
# Deletes one file; one already gone counts (a repeated delete whose first try worked).
smb_del() {
  local out
  out="$(smb "del \"$1\"")" && return 0
  printf '%s\n' "$out" | grep -qE 'NT_STATUS_(NO_SUCH_FILE|OBJECT_NAME_NOT_FOUND)' && return 0
  printf '%s\n' "$out"; return 1
}
smb_err() { printf '%s\n' "$1" | grep -m 1 'NT_STATUS' || printf '%s\n' "$1" | grep -v "^Can't load" | tail -n 1; }
# "name size" of the journal copies on the NAS (the size is the field before the 5-field date).
remote_journals() {
  local out
  out="$(smb "ls")" || { printf '%s\n' "$out" > "$work/list.err"; return 1; }
  printf '%s\n' "$out" | awk '$1 ~ /^termtrail-journal-[0-9]{8}T[0-9]{6}Z\.enc(\.part)?$/ && NF >= 7 { print $1, $(NF-5) }'
}
enc() { /usr/bin/openssl enc -aes-256-cbc -pbkdf2 -iter "$ITER" -md sha256 -salt -pass file:"$CONF/passphrase" "$@"; }
dec() { /usr/bin/openssl enc -d -aes-256-cbc -pbkdf2 -iter "$ITER" -md sha256 -pass file:"$CONF/passphrase" "$@"; }

work="$(mktemp -d "$CONF/jwork.XXXXXX")"
# While journal-from names a date, the copy reaches back to it only if that database copy is in the NAS
# folder (1. above). jfrom: that date, or "". there: every name in the folder, if it was listed.
jfrom=""; there=""; jf="$(head -n 1 "$FROM" 2>/dev/null || true)"
if [[ "$jf" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  raw="$(smb "ls")" || fail "cannot list the NAS folder: $(smb_err "$raw")"
  there="$(printf '%s\n' "$raw" | awk 'NF >= 7 { print $1 }')"
  if printf '%s\n' "$there" | awk -v n="termtrail-$jf.dmg" '$1 == n { f = 1 } END { exit !f }'; then jfrom="$jf"; fi
fi
# 1. What goes to the NAS, in $work/plain; prints its SHA-256.
snapshot() {
  local cutoff from floor since
  cutoff="$(date -u -v-"$KEEP_DAYS"d +%Y-%m-%dT00:00:00.000Z)"
  # While nas-backup.sh keeps a database copy past 6 days: from midnight UTC the day before its date.
  from="$jfrom"
  if [ -n "$from" ] && from="$(date -u -j -v-1d -f %Y-%m-%d "$from" +%Y-%m-%dT00:00:00.000Z 2>/dev/null)"; then
    floor="$(date -u -v-"$LONGEST_DAYS"d +%Y-%m-%dT00:00:00.000Z)"
    [[ "$from" > "$floor" ]] || from="$floor"
    [[ ! "$from" < "$cutoff" ]] || cutoff="$from"
  fi
  cp "$JOURNAL" "$work/raw" || return 1
  # A line still being written has no line break yet: it goes with the next run.
  if [ -s "$work/raw" ] && [ "$(tail -c 1 "$work/raw" | od -An -tx1 | tr -d ' \n')" != "0a" ]; then sed -i '' '$d' "$work/raw"; fi
  since="$(sed -n '1s/^since \([0-9][0-9T:.Z-]*\)$/\1/p' "$work/raw")"
  [[ -n "$since" && "$since" > "$cutoff" ]] || since="$cutoff"
  # Any kind of line the server writes (deleted, ai-off, notice-ack, notice-mail, feed-off, and any
  # it adds later): which kinds a restore acts on is the server's to decide (deletionJournal.ts).
  { printf 'since %s\n' "$since"
    awk -v c="$cutoff" '$1 ~ /^[a-z]+(-[a-z]+)*$/ && $2 ~ /^[0-9a-f]{64}$/ && $3 ~ /^[0-9]{4}-[0-9]{2}-[0-9]{2}T/ && $3 >= c' "$work/raw"
  } > "$work/plain"
  shasum -a 256 "$work/plain" | cut -c1-64
}

sent_sha=""; sent_name=""; sent_at=0
[ ! -s "$SENT" ] || read -r sent_sha sent_name sent_at < "$SENT" || true
[[ "$sent_at" =~ ^[0-9]+$ ]] || sent_at=0
listing=""; listed=""; force="$NOW"
# The copy journal.sent names is gone from the NAS (2. above): send one, whatever changed.
if [ -n "$there" ] && [[ "$sent_name" == termtrail-journal-*.enc ]] \
   && ! printf '%s\n' "$there" | awk -v n="$sent_name" '$1 == n { f = 1 } END { exit !f }'; then force=1; fi

for round in 1 2 3 4 5; do
  h="$(snapshot)" || fail "cannot read $JOURNAL"
  # Nothing new, the copy there is named for this UTC day (2. above), and it was not "sent" later than
  # now (this Mac's clock was fast then, so its name is in the future and nas-backup.sh would delete
  # it): nothing to do, unless --now asked for a new copy (the first round only).
  t="$(date +%s)"
  [ -n "$force" ] || [ "$h" != "$sent_sha" ] || [ "${sent_name:18:8}" != "$(date -u -r "$t" +%Y%m%d)" ] || [ "$sent_at" -gt $(( t + 3600 )) ] || break
  force=""
  if [ -z "$listed" ]; then
    listing="$(remote_journals)" || fail "cannot list the NAS folder: $(smb_err "$(cat "$work/list.err" 2>/dev/null)")"
    listed=1
    # See the top: a Mac that never sent one does not replace a journal copy already there.
    if [ ! -s "$SENT" ] && printf '%s\n' "$listing" | awk '$1 ~ /\.enc$/ { found = 1 } END { exit !found }'; then
      fail "the NAS already holds a journal copy that this Mac did not send. If this Mac replaces a lost one, restore that copy first (nas-restore-journal.sh); if this Mac already has the old one's own deletions.journal in place, or there is nothing to restore, run: bash ~/termtrail/bin/nas-journal.sh --take-over"
    fi
    [ -s "$SENT" ] || printf -- '- none 0\n' > "$SENT"
  fi
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"; name="termtrail-journal-$stamp.enc"
  if [ "$name" = "$sent_name" ]; then sleep 1; stamp="$(date -u +%Y%m%dT%H%M%SZ)"; name="termtrail-journal-$stamp.enc"; fi
  lines="$(( $(wc -l < "$work/plain") - 1 ))"
  { cat "$work/plain"; printf '# termtrail-journal sha256=%s lines=%s made=%s\n' "$h" "$lines" "$stamp"; } > "$work/body"
  enc -in "$work/body" -out "$work/$name" 2>/dev/null || fail "could not encrypt the journal copy"
  dec -in "$work/$name" 2>/dev/null | cmp -s - "$work/body" || fail "the encrypted journal copy does not decrypt back to the journal"
  size="$(stat -f %z "$work/$name")"
  if ! out="$(smb "put \"$work/$name\" \"$name.part\"")"; then
    smb_del "$name.part" >/dev/null || true
    fail "upload: $(smb_err "$out")"
  fi
  there="$(remote_journals | awk -v n="$name.part" '$1 == n { print $2 }')" || true
  if [ "$there" != "$size" ]; then
    smb_del "$name.part" >/dev/null || true
    fail "upload: the NAS has ${there:-no file} bytes for $name.part, not $size"
  fi
  if ! out="$(smb "rename \"$name.part\" \"$name\"")"; then
    # A repeated rename whose first try worked finds no .part: the copy under its name is what counts.
    if [ "$(remote_journals | awk -v n="$name" '$1 == n { print $2 }')" != "$size" ]; then
      smb_del "$name.part" >/dev/null || true
      fail "could not rename $name.part on the NAS: $(smb_err "$out")"
    fi
  fi
  listing="$(remote_journals)" || fail "cannot list the NAS folder after the upload: $(smb_err "$(cat "$work/list.err" 2>/dev/null)")"
  [ "$(printf '%s\n' "$listing" | awk -v n="$name" '$1 == n { print $2 }')" = "$size" ] || fail "after the rename the NAS has the wrong size for $name"
  printf '%s %s %s\n' "$h" "$name" "$(date +%s)" > "$SENT.tmp" && mv "$SENT.tmp" "$SENT"
  sent_sha="$h"; sent_name="$name"; sent_at="$(date +%s)"
  log "sent $name ($lines lines)" || true
done

# Only once the newest copy is there: every other journal copy goes (older ones, and .part files of
# a stopped run).
if [ -n "$listed" ]; then
  for f in $(printf '%s\n' "$listing" | awk -v n="$sent_name" 'NF && $1 != n { print $1 }'); do
    out="$(smb_del "$f")" || fail "could not delete the old journal copy $f from the NAS: $(smb_err "$out")"
  done
fi
exit 0
