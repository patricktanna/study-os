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
#      midnight UTC; nothing older ever leaves this Mac. Every database copy the NAS can hold is newer
#      than that (they are deleted at 6 days, nas-backup.sh), so older lines are never needed; the one
#      exception, a last copy kept up to 12 days while no newer one arrives, is caught by the server at
#      start (it holds the notice emails: the journal begins after that copy). Reaching further back
#      would keep notes on the NAS past the policy's 15 days. The
#      first line says from when it holds every event ("since <time>", as the server writes it): the
#      later of the journal's own and that cut. A restore whose database is older than that is caught
#      by the server at start (RESTORE_HOLD_KEY).
#   2. If that differs from what was last sent, or what was sent is a day old: encrypts it (AES-256-CBC,
#      PBKDF2 600,000 rounds, the backup passphrase) with a SHA-256 line at the end, decrypts it back
#      to check, sends it as termtrail-journal-<UTC time>.enc (as .part, size checked, then renamed),
#      and only then deletes every other journal copy on the NAS: one copy, never none.
#   3. Looks again (a change made during the upload starts no new run), up to 5 times.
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
REFRESH=86400               # sent again at least once a day, so its age says this job is alive
ITER=600000

if [ "${1:-}" = "--take-over" ]; then
  [ -d "$CONF" ] || { echo "Not set up yet: run nas-backup-setup.sh first." >&2; exit 1; }
  [ -s "$SENT" ] || printf -- '- taken-over 0\n' > "$SENT"
  echo "This Mac now sends the journal copy; the next run replaces the one on the NAS."
  exit 0
fi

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

# Not set up yet (nas-backup.sh says so every night), or no journal yet: nothing to do.
[ -d "$CONF" ] && [ -s "$CONF/passphrase" ] && [ -s "$CONF/smb-auth" ] && [ -s "$CONF/share" ] || exit 0
[ -e "$JOURNAL" ] || exit 0
# One run at a time; the running one looks again after its upload.
exec 8>"$CONF/journal.lock"
lockf -t 0 8 2>/dev/null || exit 0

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
# 1. What goes to the NAS, in $work/plain; prints its SHA-256.
snapshot() {
  local cutoff since
  cutoff="$(date -u -v-"$KEEP_DAYS"d +%Y-%m-%dT00:00:00.000Z)"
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
listing=""; listed=""

for round in 1 2 3 4 5; do
  h="$(snapshot)" || fail "cannot read $JOURNAL"
  # Nothing new, sent less than a day ago, and not "sent" later than now (this Mac's clock was fast
  # then, so the copy's name is in the future and nas-backup.sh would delete it): nothing to do.
  t="$(date +%s)"
  [ "$h" != "$sent_sha" ] || [ $(( t - sent_at )) -ge "$REFRESH" ] || [ "$sent_at" -gt $(( t + 3600 )) ] || break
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
