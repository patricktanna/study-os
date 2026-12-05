#!/bin/bash
# Termtrail: an encrypted copy of the newest daily database backup on pat-nas, every night
# (owner 2026-12-03: "Yes, set it up", after being told every backup sits on the Mac mini's one disk).
# docs/NAS_BACKUP.md says what it does, how to set it up and how to restore from it.
#
# Each run, in this order:
#   1. Lists the NAS folder, then deletes from it every copy dated DELETE_AFTER_DAYS (6) or more
#      days ago, every copy dated after the day the NAS received it (made while this Mac's clock was
#      fast), and any .part a stopped upload left. This comes FIRST and needs only the NAS login, so
#      nothing that goes wrong later (a full NAS, a bad backup or passphrase file, a full disk here)
#      can keep an old copy on the NAS; one copy that cannot be deleted does not stop the others. (One
#      exception, up to 12 days: the copy journal-from names waits until the journal copy no longer
#      reaches back to it, 2. below.)
#      The NAS stamps every file with its own clock when it arrives (a rename keeps it), so its times
#      also show when THIS Mac's clock is behind: then nothing is deleted for being dated in the
#      future (it would be the newest good copies) until the clock is right. A shared folder used
#      before (nas-backup-setup.sh lists it in old-shares when the folder changes) is cleaned by the
#      same rules until none of its copies is left, except that its journal copies go at once (and
#      before its database copies): the one in the folder in use replaces them. While one is left
#      there, its database copies stay, up to 12 days (2. below).
#      Why 6: the server makes a backup at every start and every 24 hours after (backup.ts), so a
#      copy dated D can hold data from any time on D, and the privacy policy's "deleted after 14 days"
#      means gone by D+14 00:00. Deleting at D+6 leaves 8 days (16 runs) of margin.
#      One exception (owner 2026-12-03, "Yes, keep it"): while no newer copy has reached the NAS, the
#      newest copy stays past 6 days, so nights of failed copies never leave the NAS with none; never
#      once it is KEEP_LAST_DAYS (12) old (2 days, 4 runs, of margin), and it goes in the same run
#      that sends a newer one. Each night it is kept is a "FAILED:" line. Old shared folders get no
#      such exception. If this Mac stops for good and is not replaced, the owner deletes the NAS
#      folder by hand (deadline: docs/NAS_BACKUP.md, "If the mini stops for good").
#   2. Takes the newest daily backup the server made (~/termtrail-data/backups/studyos-YYYY-MM-DD.db,
#      never one dated after today), checks it (PRAGMA quick_check), and makes an AES-256 encrypted
#      compressed disk image of it under the passphrase in ~/termtrail/nas-backup/passphrase,
#      straight from the file: no unencrypted copy of the database is ever made. It opens the image
#      again with the passphrase and checks the database inside.
#      The deletions journal goes to the NAS by its own job, within minutes of each change and again
#      after every midnight UTC (nas-journal.sh). Its copy reaches back 7 days; while a copy is kept
#      past DELETE_AFTER_DAYS (1. above), this run writes that copy's date to journal-from, and the
#      journal copy then reaches back to midnight UTC the day before it, so a restore from the kept
#      copy can redo everything too (review fix 2026-12-04, after the owner's "Yes, fix it").
#      A journal copy reaching back that far is never on the NAS without the copy it reaches back to:
#      the deadlines in docs/NAS_BACKUP.md ("If the mini stops for good") count on that. The journal
#      job reaches back only to a copy it finds in the NAS folder, so a journal-from naming a copy that
#      is gone (deleted by hand, or in a shared folder used before) does no harm. And before this run
#      deletes the copy journal-from names (a newer copy has arrived, or it is 12 days old), it
#      narrows journal-from and has nas-journal.sh --now send a new journal copy and delete the
#      others. If that fails, the copy stays for a later run, under 12 days; at 12 days it goes all
#      the same, after this run has deleted every journal copy itself, holding the journal job's lock
#      so none is sent in between, and has reset journal.sent so that job sends a new one at its next
#      run. A shared folder used before keeps its database copies, up to 12 days, while one of its
#      journal copies could not be deleted. A Mac that has not sent a journal copy yet, with one from
#      another Mac on the NAS, keeps the copy until 12 days (Getting data back, step 10).
#      This run also checks that the journal copy there is fresh, and deletes any journal copy made
#      before today, UTC (from 01:00 UTC on), or made while this Mac's clock was fast, in case that job
#      has stopped. A copy made on UTC day d holds no note from before midnight UTC on d-12 (d-7 with
#      no copy kept), and the run at 14:15 UTC on d+1 deletes it, 13 days 14 hours 15 minutes after
#      that midnight; with three runs in a row missed, the fourth (20:15 UTC on d+2) does, at 14 days
#      20 hours 15 minutes: never past the policy's 15 days.
#   3. Sends the image to the NAS with smbclient (no mounted drive) as a .part file, checks its size
#      there, and only then renames it, so a copy under its final name is always a complete one.
#
# Only the encrypted image leaves this Mac. The log (~/termtrail/logs/nas-backup.log, lines older
# than 89 days dropped) holds only dates, sizes and errors. Anything wrong is a "FAILED:" line and a
# non-zero exit; the run still does every other step it can.
# Run by the LaunchAgent com.termtrail.nas-backup (deploy/com.termtrail.nas-backup.plist) at 21:15
# and 03:15. A copy already on the NAS is not sent again. Only one run at a time (a lock).
set -euo pipefail
umask 077
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
export TZ=Asia/Bangkok

DATA="${TERMTRAIL_DATA:-$HOME/termtrail-data}"
CONF="${NAS_BACKUP_CONF:-$HOME/termtrail/nas-backup}"
LOG="${NAS_BACKUP_LOG:-$HOME/termtrail/logs/nas-backup.log}"
REMOTE_DIR="${NAS_DIR:-termtrail-backups}"
DELETE_AFTER_DAYS=6                # see 1. above
KEEP_LAST_DAYS=12                  # the newest copy, while no newer one arrives, goes at this age (1. above)
JOURNAL_FROM="$CONF/journal-from"  # the date of the copy kept past DELETE_AFTER_DAYS, for nas-journal.sh (2. above)
CLOCK_SLACK=3600                   # seconds the NAS's clock may be ahead of this Mac's before this one counts as behind
RESERVE_KB=$((2 * 1024 * 1024))    # free disk left for the live server while the image is made

mkdir -p "$(dirname "$LOG")"
log() { printf '%s %s\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" "$*" >> "$LOG"; }
said=""; problems=0; work=""
# fail: nothing more can be done this run. trouble: logged, and the run goes on with the next step.
fail() { said=1; log "FAILED: $*"; echo "nas-backup FAILED: $*" >&2; exit 1; }
trouble() { problems=$((problems + 1)); log "FAILED: $*"; echo "nas-backup FAILED: $*" >&2; }
cleanup() {
  local rc=$?
  if [ -n "$work" ]; then hdiutil detach -quiet -force "$work/mnt" >/dev/null 2>&1 || true; rm -rf "$work"; fi
  rm -f "$CONF/list.err"
  if [ "$rc" -ne 0 ] && [ -z "$said" ]; then log "FAILED: stopped unexpectedly (exit $rc)"; fi
}
trap cleanup EXIT

[ -d "$CONF" ] || fail "not set up: no $CONF (run nas-backup-setup.sh)"
# One run at a time: the kernel drops this lock when the run ends, however it ends.
exec 9>"$CONF/run.lock"
if ! lockf -t 0 9 2>/dev/null; then said=1; log "another run is going on: this one stopped"; exit 0; fi

# Lines older than 89 days go (the policy keeps server logs at most 90 days).
if [ -f "$LOG" ]; then
  keep="$(date -v-89d +%Y-%m-%d)"
  awk -v k="$keep" 'substr($0, 1, 10) >= k' "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi

# A run stopped by a power cut, a crash or SIGKILL never ran its cleanup: with the lock held, any
# work folder is such a leftover (it holds only the encrypted image, or a mounted copy of it).
for old in "$CONF"/work.*; do
  [ -d "$old" ] || continue
  hdiutil detach -quiet -force "$old/mnt" >/dev/null 2>&1 || true
  if rm -rf "$old"; then log "removed what a stopped run left behind"
  else trouble "could not remove $old, which a stopped run left (it holds only an encrypted image): remove it by hand"; fi
done

# What the deletions need. The passphrase is needed only to make tonight's copy: it is checked
# after the deletions ("2-3." below), so a problem with it never keeps an old copy on the NAS.
[ -s "$CONF/smb-auth" ] || fail "not set up: no NAS login (run nas-backup-setup.sh)"
[ -s "$CONF/share" ] || fail "not set up: no NAS shared folder (run nas-backup-setup.sh)"
command -v smbclient >/dev/null || fail "smbclient is missing (brew install samba)"
SHARE_NAME="$(head -n 1 "$CONF/share")"
SHARE="${NAS_SHARE:-//pat-nas.local/$SHARE_NAME}"
PROTECTION="$(head -n 1 "$CONF/protection" 2>/dev/null || echo encrypt)"
case "$PROTECTION" in encrypt|sign) ;; *) fail "unknown protection '$PROTECTION' in $CONF/protection";; esac

# One smbclient command on the NAS folder (one per call, so its exit code is that command's), never
# longer than 15 minutes. stdin is /dev/null, so it never eats the list a loop is reading. A second
# argument names another shared folder (an old one) instead of the one set up.
smb_once() {
  perl -e 'alarm shift; exec @ARGV' 900 \
    smbclient "${2:-$SHARE}" -A "$CONF/smb-auth" -m SMB3 --client-protection="$PROTECTION" -D "$REMOTE_DIR" -c "$1" < /dev/null 2>&1
}
# pat-nas sometimes drops a connection when they come quickly one after another (seen 2026-12-03:
# "tree connect failed: NT_STATUS_CONNECTION_DISCONNECTED" right after an upload), so a dropped
# connection is tried once more after a pause. Every command here is safe to repeat: put writes
# the same .part again, and a delete or rename the first try did is checked for by the caller.
smb() {
  local out rc=0
  out="$(smb_once "$@")" || rc=$?
  if [ "$rc" -ne 0 ] && printf '%s\n' "$out" | grep -qE 'NT_STATUS_(CONNECTION_(DISCONNECTED|RESET|ABORTED|REFUSED)|IO_TIMEOUT|NETWORK_NAME_DELETED|PIPE_BROKEN)'; then
    sleep "${SMB_RETRY_PAUSE:-10}"; rc=0; out="$(smb_once "$@")" || rc=$?
  fi
  printf '%s\n' "$out"; return "$rc"
}
# Deletes one file; one already gone counts (a repeated delete whose first try worked).
smb_del() {
  local out
  out="$(smb "del \"$1\"" ${2:+"$2"})" && return 0
  printf '%s\n' "$out" | grep -qE 'NT_STATUS_(NO_SUCH_FILE|OBJECT_NAME_NOT_FOUND)' && return 0
  printf '%s\n' "$out"; return 1
}
smb_err() { printf '%s\n' "$1" | grep -m 1 'NT_STATUS' || printf '%s\n' "$1" | grep -v "^Can't load" | tail -n 1; }
ls_nas() {
  local out
  out="$(smb "ls" ${1:+"$1"})" || { printf '%s\n' "$out" > "$CONF/list.err"; return 1; }
  printf '%s\n' "$out"
}
# "name size month day time year" for our files in the NAS folder: the size is the field before the
# 5-field date (so a missing or longer attribute column does not matter), the time is the NAS's own.
db_copies() { awk '$1 ~ /^termtrail-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dmg(\.part)?$/ && NF >= 7 { print $1, $(NF-5), $(NF-3), $(NF-2), $(NF-1), $NF }'; }
journal_copies() { awk '$1 ~ /^termtrail-journal-[0-9]{8}T[0-9]{6}Z\.enc(\.part)?$/ && NF >= 7 { print $1, $(NF-5), $(NF-3), $(NF-2), $(NF-1), $NF }'; }
remote_list() { ls_nas | db_copies; }
# The NAS's time for a file (smbclient prints it in this run's time zone) as seconds since 1970.
nas_time() { LC_ALL=C date -j -f '%b %d %H:%M:%S %Y' "$*" +%s 2>/dev/null; }
check_db() { sqlite3 "file:$1?immutable=1" 'PRAGMA quick_check;' 2>&1 | head -n 1 || true; }

today="$(date +%Y-%m-%d)"; yesterday="$(date -v-1d +%Y-%m-%d)"; cutoff="$(date -v-"$DELETE_AFTER_DAYS"d +%Y-%m-%d)"
last_cutoff="$(date -v-"$KEEP_LAST_DAYS"d +%Y-%m-%d)"
for v in "$today" "$yesterday" "$cutoff" "$last_cutoff"; do [[ "$v" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || fail "could not work out today's date"; done
now="$(date +%s)"

# Tonight's source: the newest daily backup that is not dated after today.
newest=""; name=""; day=""; ahead=0
for f in $(ls "$DATA/backups" 2>/dev/null | grep -E '^studyos-[0-9]{4}-[0-9]{2}-[0-9]{2}\.db$' | sort -r || true); do
  d="${f#studyos-}"; d="${d%.db}"
  if [[ "$d" > "$today" ]]; then ahead=$((ahead + 1)); continue; fi
  newest="$f"; day="$d"; name="termtrail-$d.dmg"; break
done

raw="$(ls_nas)" || fail "cannot list the NAS folder: $(smb_err "$(cat "$CONF/list.err" 2>/dev/null)")"
listing="$(printf '%s\n' "$raw" | db_copies)"; journals="$(printf '%s\n' "$raw" | journal_copies)"

# Is this Mac's clock behind? The NAS's own time for the folder and our files in it must not be
# later than this Mac's now (with CLOCK_SLACK to spare).
nas_now=0
while read -r mon dd hms yr; do
  t="$(nas_time "$mon $dd $hms $yr")" || continue
  [ "$t" -le "$nas_now" ] || nas_now="$t"
done < <(printf '%s\n' "$raw" | awk '($1 == "." || $1 ~ /^termtrail-/) && NF >= 7 { print $(NF-3), $(NF-2), $(NF-1), $NF }')
behind=""
clock_wrong() {
  [ -z "$behind" ] || return 0
  behind=1
  trouble "this Mac's clock is behind: $1. Fix it (System Settings, General, Date & Time); until then no copy is deleted for being dated in the future, and no backup dated after today is sent"
}
if [ "$nas_now" -gt $(( now + CLOCK_SLACK )) ]; then
  clock_wrong "the NAS changed $REMOTE_DIR at $(date -r "$nas_now" '+%Y-%m-%d %H:%M'), which is $(( (nas_now - now + 1799) / 3600 )) hours after this Mac's time now"
fi

# 1. Deletions. These functions run in this shell, never in $(...) or a pipe, so what they count and
# find (problems, behind) is kept. db_why sets WHY to why a database copy goes ("" = it stays): $1
# its name, $2 the NAS's time for it, $3 tonight's file name on the NAS (its .part is the upload under
# way), $4 the copy kept past DELETE_AFTER_DAYS ("" for none).
# keep: the newest complete copy here, when it is DELETE_AFTER_DAYS or more days old but not yet
# KEEP_LAST_DAYS (see 1. above). Every copy older than it is older still, so it is the only one left.
keep="$(printf '%s\n' "$listing" | awk -v t="$today" '$1 ~ /\.dmg$/ { d = substr($1, 11, 10); if (d <= t && d > best) best = d } END { print best }')"
if [ -n "$keep" ] && [[ ! "$keep" > "$cutoff" ]] && [[ "$keep" > "$last_cutoff" ]]; then keep="termtrail-$keep.dmg"; else keep=""; fi
# How far back the journal copy reaches (2. above): journal-from holds the date of the copy kept past
# DELETE_AFTER_DAYS; no file means the usual 7 days. jfrom is what it says ("" too for a line that is
# not a date, which nas-journal.sh ignores as well).
jfrom="$(head -n 1 "$JOURNAL_FROM" 2>/dev/null || true)"
[[ "$jfrom" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || jfrom=""
jtouched=""; jwiped=""; jlocked=""; jstays=""; jwfail=""; RETIRED=""
# Writes journal-from ($1: a date, or "" for none). Never ends the run (a full disk here must not stop
# the deletions): a failure is a FAILED line (once a run), and it returns 1.
set_jfrom() {
  if [ -n "$1" ]; then
    { printf '%s\n' "$1" > "$JOURNAL_FROM.tmp" && mv "$JOURNAL_FROM.tmp" "$JOURNAL_FROM"; } 2>/dev/null || { jfrom_failed write; return 1; }
  else
    rm -f "$JOURNAL_FROM" 2>/dev/null || { jfrom_failed delete; return 1; }
  fi
  jfrom="$1"
}
jfrom_failed() {
  [ -z "$jwfail" ] || return 0
  jwfail=1
  trouble "could not $1 $JOURNAL_FROM: free disk space on this Mac or fix the permissions of $CONF; the next run tries again (until then the journal copy may not reach back to a copy kept on the NAS, and never reaches back to one that is gone)"
}
# Sends a new journal copy now and deletes every other one (nas-journal.sh --now, which waits for a
# run of it under way); says whether it did.
journal_now() {
  local j; j="$(dirname "$0")/nas-journal.sh"; jtouched=1
  [ -f "$j" ] && bash "$j" --now < /dev/null > /dev/null 2>&1
}
jrelease() { if [ -n "$jlocked" ]; then exec 7>&-; jlocked=""; fi; }
# Before the database copy journal-from names goes from the folder in use, the journal copy stops
# reaching back to it (2. above). $1 the copy's name; $2 what journal-from says after it ("" for none);
# $3 "must" when it goes whatever happens (KEEP_LAST_DAYS old). Returns 0 when it may be deleted now (if
# jlocked is set, the journal job's lock is held: jrelease after the delete), 1 when it stays for a
# later run (journal-from then names it again). RETIRED: what journal-from said before, so that a
# delete that fails can put it back.
retire() {
  local was="$jfrom" raw2 f out n
  RETIRED="$was"
  if [ ! -s "$CONF/journal.sent" ]; then
    # This Mac has not sent a journal copy. One on the NAS came from the Mac this one replaces: it may
    # reach back to this copy, and it is not this Mac's to replace or delete (nas-journal.sh, at the top).
    if ! printf '%s\n' "$journals" | awk '$1 ~ /\.enc$/ { f = 1 } END { exit !f }'; then set_jfrom "$2" || true; return 0; fi
    if [ -z "$3" ]; then
      trouble "kept $1 for a later run: the NAS has a journal copy this Mac did not send, which may reach back to it. Restore that journal copy or take it over (docs/NAS_BACKUP.md, Getting data back, steps 6 and 10). At $KEEP_LAST_DAYS days old it goes all the same"
      return 1
    fi
    set_jfrom "$2" || true
    trouble "$1 goes at $KEEP_LAST_DAYS days old although the NAS has a journal copy this Mac did not send, which may reach back to it: restore that journal copy or take it over today (docs/NAS_BACKUP.md, Getting data back, steps 6 and 10)"
    return 0
  fi
  if set_jfrom "$2" && journal_now; then
    log "the journal copy on the NAS no longer reaches back to $1: replaced first"
    return 0
  fi
  if [ -z "$3" ]; then
    set_jfrom "$was" || true
    trouble "kept $1 for a later run: the journal copy on the NAS reaches back to it and could not be replaced first (see ~/termtrail/logs/nas-journal.log). At $KEEP_LAST_DAYS days old it goes all the same"
    return 1
  fi
  # It goes now: every journal copy goes first, with the journal job's lock held so that it sends none
  # in between. (If journal-from could not be written and still names this copy, the journal job's
  # next copy does not reach back to it all the same: it looks for the copy on the NAS first.)
  exec 7>"$CONF/journal.lock"
  if ! lockf -t 600 7 2>/dev/null; then
    exec 7>&-; set_jfrom "$was" || true
    trouble "$1 stays although it is due to go: the journal copy on the NAS reaches back to it, could not be replaced, and the journal job's lock stayed busy for 10 minutes. Delete $1 by hand today, then run nas-journal.sh --now (docs/NAS_BACKUP.md, Checking it)"
    return 1
  fi
  jlocked=1
  if ! raw2="$(ls_nas)"; then
    jrelease; set_jfrom "$was" || true
    trouble "$1 stays although it is due to go: the NAS folder could not be listed to delete the journal copies that reach back to it first ($(smb_err "$(cat "$CONF/list.err" 2>/dev/null)")). Delete $1 by hand today, then run nas-journal.sh --now (docs/NAS_BACKUP.md, Checking it)"
    return 1
  fi
  for f in $(printf '%s\n' "$raw2" | journal_copies | awk '{ print $1 }'); do
    if ! out="$(smb_del "$f")"; then
      jrelease; set_jfrom "$was" || true
      trouble "$1 stays although it is due to go: the journal copy $f reaches back to it and could not be deleted first ($(smb_err "$out")). Delete $1 by hand today, then run nas-journal.sh --now (docs/NAS_BACKUP.md, Checking it)"
      return 1
    fi
  done
  jtouched=1; jwiped=1
  # The copy journal.sent names is gone: the journal job's next run sends one whatever changed (the
  # name is kept, so this Mac still counts as the one that sends).
  read -r _ n _ < "$CONF/journal.sent" 2>/dev/null || true
  printf -- '- %s 0\n' "${n:-none}" 2>/dev/null > "$CONF/journal.sent" \
    || trouble "could not write $CONF/journal.sent: the journal job sends its next copy only once the journal changes or after midnight UTC. Free disk space on this Mac or fix the permissions of $CONF"
  trouble "the journal copy on the NAS could not be replaced before $1 goes, so every journal copy was deleted first: there is none on the NAS until nas-journal.sh can send again, within 5 minutes once it can (see ~/termtrail/logs/nas-journal.log)"
  return 0
}
db_why() {
  local d="${1#termtrail-}" t received
  d="${d%%.dmg*}"; WHY=""
  if [[ "$d" > "$today" ]]; then
    [ -z "$behind" ] || return 0
    t="$(nas_time "$2")" || { trouble "cannot read the NAS's time for $1: not deleted"; return 0; }
    received="$(date -r "$t" +%Y-%m-%d)"
    if [[ "$d" > "$received" ]]; then WHY="dated after the day the NAS received it, $received (this Mac's clock was fast when it was made)"
    else clock_wrong "the NAS has $1, dated after today, which it received on $received"; fi
  elif [[ ! "$d" > "$cutoff" ]]; then [ "$1" = "${4:-}" ] || WHY="old"
  elif [[ "$1" == *.part && "$1" != "$3.part" ]]; then WHY="left by a stopped upload"
  fi
}
# Deletes from listing $1 what db_why says goes ($2: an old shared folder, or ""; $3 and $4 as for
# db_why; $5 "hold" in an old shared folder where a journal copy is left, which may reach back to its
# database copies: those under KEEP_LAST_DAYS old stay). Sets N (deleted), LEFT (of ours, still there)
# and HELD (of those, kept for $5).
delete_db_copies() {
  local file mon dd hms yr out must retiring d
  N=0; LEFT=0; HELD=0
  while read -r file _ mon dd hms yr; do
    [ -n "$file" ] || continue
    db_why "$file" "$mon $dd $hms $yr" "$3" "${4:-}"
    if [ -z "$WHY" ]; then LEFT=$((LEFT + 1)); continue; fi
    d="${file#termtrail-}"; d="${d%%.dmg*}"
    if [ -n "${5:-}" ] && [ "$WHY" = old ] && [[ "$file" == *.dmg ]] && [[ "$d" > "$last_cutoff" ]]; then
      LEFT=$((LEFT + 1)); HELD=$((HELD + 1)); continue
    fi
    case "$WHY" in old|"left by a stopped upload") ;; *) trouble "the NAS has $file${2:+ in the old shared folder $2}, $WHY: deleting it";; esac
    # The copy the journal copy reaches back to (2. above): that stops first.
    retiring=""
    if [ -z "$2" ] && [ -n "$jfrom" ] && [ "$file" = "termtrail-$jfrom.dmg" ] && [ "$WHY" = old ]; then
      must=""; [[ "$jfrom" > "$last_cutoff" ]] || must=must
      if ! retire "$file" "${4:10:10}" "$must"; then LEFT=$((LEFT + 1)); jstays=1; continue; fi
      retiring=1
    fi
    if out="$(smb_del "$file" "${2:+//pat-nas.local/$2}")"; then
      N=$((N + 1))
    else
      LEFT=$((LEFT + 1)); trouble "could not delete $file from the NAS${2:+ (old shared folder $2)} (delete it by hand today): $(smb_err "$out")"
      if [ -n "$retiring" ]; then set_jfrom "$RETIRED" || true; jstays=1; fi
    fi
    [ -z "$retiring" ] || jrelease
  done <<< "$1"
}
delete_db_copies "$listing" "" "$name" "$keep"; deleted="$N"
[ "$deleted" -eq 0 ] || log "deleted $deleted copies from the NAS (dated $cutoff or earlier, dated after the day the NAS received them, or left by a stopped upload)"

# journal-from for the copy kept now (2. above): its date, or none. Left as it is while the copy it
# names is still here because it could not go yet (jstays). Otherwise the copy it names, if any, is not
# in this folder any more (deleted above, by hand, or in a shared folder used before): the journal job
# does not reach back to a copy it cannot see there, so nothing needs to go first. The journal job
# sends at once when there is a journal to send (before the server writes one, it reads journal-from
# once there is).
want="${keep:10:10}"
if [ -z "$jstays" ] && [ "$want" != "$jfrom" ]; then
  was="$jfrom"
  if set_jfrom "$want" && [ -e "$DATA/deletions.journal" ] && [ -s "$CONF/journal.sent" ]; then
    if ! journal_now; then
      trouble "nas-journal.sh could not send a new journal copy at once${want:+, so the journal copy on the NAS does not reach back to the kept copy termtrail-$want.dmg yet} (see ~/termtrail/logs/nas-journal.log): it tries again within 5 minutes"
    elif [ -n "$want" ]; then
      log "the journal copy on the NAS now reaches back to midnight UTC the day before $want, the kept copy's date"
    else
      log "the journal copy on the NAS no longer reaches back to termtrail-$was.dmg, which is not in the NAS folder"
    fi
  fi
fi

# The journal copy (see 2. above). Only a Mac that sends journal copies deletes them: a new Mac that
# has not restored the lost one's journal yet must not delete it (nas-journal.sh, at the top).
# journal_why sets WHY to why a journal copy goes: "old", "future" or "" (it stays); $1 its name, $2
# the NAS's time for it; $3 "all" in a shared folder used before, where every one goes (1. above).
# Old: made (by the UTC time in its name) before today, UTC, once today is an hour old, so a run just
# after midnight leaves nas-journal.sh time to send the day's first copy.
jday="$(date -u -r $(( now - 3600 )) +%Y%m%d)"
journal_why() {
  local st="${1#termtrail-journal-}" made t
  st="${st%%.enc*}"; WHY=""
  made="$(date -j -u -f %Y%m%dT%H%M%SZ "$st" +%s 2>/dev/null)" || { trouble "cannot read the time in $1"; return 0; }
  if [ $(( made - now )) -gt 3600 ]; then
    [ -z "$behind" ] || return 0
    t="$(nas_time "$2")" || { trouble "cannot read the NAS's time for $1: not deleted"; return 0; }
    if [ "$made" -gt $(( t + 3600 )) ]; then WHY="future"
    else clock_wrong "the NAS has $1, made after this Mac's time now, which it received at $(date -r "$t" '+%Y-%m-%d %H:%M')"; fi
  elif [ -n "${3:-}" ] || [[ "${st:0:8}" < "$jday" ]]; then WHY="old"
  fi
}
# Deletes from listing $1 the journal copies journal_why says go ($2: an old shared folder, or "").
# Sets JOLD and JFUTURE (deleted for age, for being made in the future) and LEFT (of ours, still there).
delete_journal_copies() {
  local file mon dd hms yr out
  JOLD=0; JFUTURE=0; LEFT=0
  while read -r file _ mon dd hms yr; do
    [ -n "$file" ] || continue
    journal_why "$file" "$mon $dd $hms $yr" "${2:+all}"
    if [ -z "$WHY" ]; then LEFT=$((LEFT + 1)); continue; fi
    if [ ! -s "$CONF/journal.sent" ]; then
      LEFT=$((LEFT + 1)); trouble "the NAS has $file${2:+ in the old shared folder $2}, which this Mac did not send: restore it (docs/NAS_BACKUP.md, Getting data back, step 6); if this Mac already has the old one's own deletions.journal in place, or there is nothing to restore, run bash ~/termtrail/bin/nas-journal.sh --take-over"
    elif out="$(smb_del "$file" "${2:+//pat-nas.local/$2}")"; then
      if [ "$WHY" = old ]; then JOLD=$((JOLD + 1)); else JFUTURE=$((JFUTURE + 1)); fi
    else
      LEFT=$((LEFT + 1)); trouble "could not delete the old journal copy $file from the NAS${2:+ (old shared folder $2)} (delete it by hand today): $(smb_err "$out")"
    fi
  done <<< "$1"
}
# What the journal steps above changed on the NAS (they replace or delete journal copies). If the folder
# cannot be listed again, its journal copies are not checked this run (the next run does).
jlisted=1
if [ -n "$jtouched" ]; then
  if raw2="$(ls_nas)"; then journals="$(printf '%s\n' "$raw2" | journal_copies)"
  else jlisted=""; trouble "the journal copies on the NAS were not checked this run: the NAS folder could not be listed again after the journal steps above ($(smb_err "$(cat "$CONF/list.err" 2>/dev/null)"))"; fi
fi
if [ -n "$jlisted" ]; then
  delete_journal_copies "$journals" ""; jold="$JOLD"; jfuture="$JFUTURE"
  [ "$jold" -eq 0 ] || trouble "deleted $jold journal copies from the NAS made before today (UTC): nas-journal.sh has stopped (see ~/termtrail/logs/nas-journal.log)"
  [ "$jfuture" -eq 0 ] || trouble "deleted $jfuture journal copies from the NAS made while this Mac's clock was fast"
fi
if [ -e "$DATA/deletions.journal" ] && [ -n "$jlisted" ]; then
  fresh=""; fresh_age=0
  while read -r file _; do
    [[ "$file" == *.enc ]] || continue
    st="${file#termtrail-journal-}"; st="${st%.enc}"
    made="$(date -j -u -f %Y%m%dT%H%M%SZ "$st" +%s 2>/dev/null)" || continue
    [ "$(( made - now ))" -le 3600 ] || [ -n "$behind" ] || continue   # one that was just deleted
    if [ -z "$fresh" ] || [[ "$file" > "$fresh" ]]; then fresh="$file"; fresh_age=$(( (now - made) / 3600 )); fi
  done <<< "$journals"
  [ "$fresh_age" -ge 0 ] || fresh_age=0
  # An old one is still there only when this Mac did not send it (it was not deleted, above).
  fresh_old=""; [ -z "$fresh" ] || [[ ! "${fresh:18:8}" < "$jday" ]] || fresh_old=1
  if [ -z "$fresh" ] && [ -n "$jwiped" ]; then
    :   # this run deleted every journal copy itself, and said so above
  elif [ -z "$fresh" ] || { [ -n "$fresh_old" ] && [ -s "$CONF/journal.sent" ]; }; then
    trouble "no journal copy on the NAS: nas-journal.sh is not running (see ~/termtrail/logs/nas-journal.log)"
  elif [ -n "$fresh_old" ]; then
    trouble "the journal copy on the NAS, $fresh, was made before today (UTC): nas-journal.sh has stopped (see ~/termtrail/logs/nas-journal.log)"
  else
    log "journal copy on the NAS: $fresh ($fresh_age hours old)"
  fi
fi
if [ -e "$DATA/deletions.journal" ]; then
  # A note dated after now was written while this Mac's clock was fast (the server dates notes with
  # its own clock). Every age rule for the journal copy, and the deadlines in docs/NAS_BACKUP.md,
  # count from those dates: the copy keeps such a note until 7 days after its date (up to 12 while a
  # database copy is kept).
  ahead_notes="$(awk -v n="$(date -u -v+1H +%Y-%m-%dT%H:%M:%S)" 'NF >= 3 && $3 ~ /^[0-9]{4}-[0-9]{2}-[0-9]{2}T/ && substr($3, 1, 19) > n' "$DATA/deletions.journal" 2>/dev/null | wc -l | tr -d ' ')"
  [ "${ahead_notes:-0}" -eq 0 ] || trouble "$ahead_notes notes in deletions.journal are dated after now (this Mac's clock was fast when they were written; the server dates them now once its clock agrees with Cloudflare's): until then the NAS journal copy keeps each until 7 days (up to 12 while a database copy is kept) after its date, possibly past the policy's 15 days (docs/NAS_BACKUP.md, Checking it)"
fi

# Shared folders used before (see 1. above): the same rules, and a folder is forgotten once none of
# our copies is left in it (or its termtrail-backups is gone). A shared folder that does not open with
# NT_STATUS_BAD_NETWORK_NAME is NOT forgotten: pat-nas answers that both for a folder that is gone
# and for one this NAS user may not open (it hides such folders from it; checked 2026-12-03), and
# the second would leave copies there that nothing deletes.
if [ -s "$CONF/old-shares" ]; then
  : > "$CONF/old-shares.tmp"
  while read -r old; do
    [[ "$old" =~ ^[A-Za-z0-9._-]+$ ]] && [ "$old" != "$SHARE_NAME" ] || continue
    if ! out="$(ls_nas "//pat-nas.local/$old")"; then
      err="$(cat "$CONF/list.err" 2>/dev/null)"
      if printf '%s\n' "$err" | grep -qE 'NT_STATUS_(OBJECT_NAME_NOT_FOUND|OBJECT_PATH_NOT_FOUND)'; then
        log "the old shared folder $old has no $REMOTE_DIR any more: forgotten"
      elif printf '%s\n' "$err" | grep -q 'NT_STATUS_BAD_NETWORK_NAME'; then
        printf '%s\n' "$old" >> "$CONF/old-shares.tmp"
        trouble "the old shared folder $old does not open for the NAS user saved now (the NAS says the same when a folder is gone and when this user may not open it): its copies are not being deleted. In UGOS, if $old still exists, delete its $REMOTE_DIR folder by hand; then delete the line $old in $CONF/old-shares"
      else
        printf '%s\n' "$old" >> "$CONF/old-shares.tmp"
        trouble "cannot list the old shared folder $old ($(smb_err "$err")): its copies are not being deleted. Delete its $REMOTE_DIR folder by hand, then the line $old in $CONF/old-shares"
      fi
      continue
    fi
    # Its journal copies first; while one is left, which may reach back to them, its database copies
    # stay until KEEP_LAST_DAYS old (2. above).
    delete_journal_copies "$(printf '%s\n' "$out" | journal_copies)" "$old"; n=$(( JOLD + JFUTURE )); jleft="$LEFT"
    hold=""; [ "$jleft" -eq 0 ] || hold=hold
    delete_db_copies "$(printf '%s\n' "$out" | db_copies)" "$old" "" "" "$hold"; n=$(( n + N )); dleft="$LEFT"
    [ "$n" -eq 0 ] || log "deleted $n copies from the old shared folder $old"
    [ "$HELD" -eq 0 ] || trouble "kept $HELD database copies in the old shared folder $old past $DELETE_AFTER_DAYS days: a journal copy there, which may reach back to them, is still there (line above). They go once it is gone, or at $KEEP_LAST_DAYS days old"
    if [ $(( jleft + dleft )) -eq 0 ]; then
      log "the old shared folder $old has none of our copies left: forgotten"
    else
      printf '%s\n' "$old" >> "$CONF/old-shares.tmp"
      log "the old shared folder $old still has $dleft database copies and $jleft journal copies of ours: each run deletes its journal copies, and a database copy when it is $DELETE_AFTER_DAYS days old ($KEEP_LAST_DAYS while a journal copy is left there)"
    fi
  done < "$CONF/old-shares"
  if [ -s "$CONF/old-shares.tmp" ]; then mv "$CONF/old-shares.tmp" "$CONF/old-shares"; else rm -f "$CONF/old-shares" "$CONF/old-shares.tmp"; fi
fi

# A daily backup dated after today, while the NAS shows this Mac's clock is not behind: it was made
# while the clock was fast. The server deletes it once it has checked its clock (backup.ts
# backupsAhead); the owner is told, in case it does not.
[ "$ahead" -eq 0 ] || [ -n "$behind" ] || trouble "$ahead daily backup(s) in $DATA/backups are dated after today (this Mac's clock was fast when they were made): not sent; if still there tomorrow, delete them by hand (docs/NAS_BACKUP.md, Checking it)"

# 2-3. Tonight's copy. hdiutil -stdinpass keeps a line break as part of the passphrase, so an image
# made with one would pass the checks below but not open with the passphrase typed from 1Password.
pass_ok=""
if [ ! -s "$CONF/passphrase" ]; then
  trouble "no passphrase saved, so nothing can be sent: run nas-backup-setup.sh"
elif ! LC_ALL=C tr -d '\r\n' < "$CONF/passphrase" | cmp -s - "$CONF/passphrase"; then
  trouble "the passphrase file has a line break in it (a typed passphrase would not open the copies), so nothing is sent: run nas-backup-setup.sh and type the passphrase from 1Password"
else
  pass_ok=1
fi
send() {
  local src="$DATA/backups/$newest" size there out free_kb
  [ "$(check_db "$src")" = "ok" ] || { trouble "$newest does not pass quick_check: not sent"; return 0; }
  free_kb="$(df -k "$CONF" | awk 'NR == 2 { print $4 }')"
  if [ "$free_kb" -lt $(( $(stat -f %z "$src") / 1024 + RESERVE_KB )) ]; then
    trouble "not enough free disk on this Mac to make the image ($((free_kb / 1024)) MB free): not sent"; return 0
  fi
  work="$(mktemp -d "$CONF/work.XXXXXX")"; mkdir "$work/mnt"
  hdiutil create -quiet -encryption AES-256 -stdinpass -fs APFS -format UDZO \
    -volname "termtrail-$day" -srcfolder "$src" "$work/$name" < "$CONF/passphrase" \
    || { trouble "could not make the encrypted image: not sent"; return 0; }
  hdiutil attach -quiet -readonly -nobrowse -noautoopen -mountpoint "$work/mnt" -stdinpass "$work/$name" < "$CONF/passphrase" \
    || { trouble "the encrypted image does not open with the passphrase: not sent"; return 0; }
  out="$(check_db "$work/mnt/$newest")"
  hdiutil detach -quiet "$work/mnt" || hdiutil detach -quiet -force "$work/mnt" || true
  [ "$out" = "ok" ] || { trouble "the database inside the image does not pass quick_check: not sent"; return 0; }

  size="$(stat -f %z "$work/$name")"
  if ! out="$(smb "put \"$work/$name\" \"$name.part\"")"; then
    smb_del "$name.part" >/dev/null || true
    trouble "upload: $(smb_err "$out")"; return 0
  fi
  there="$(remote_list | awk -v n="$name.part" '$1 == n { print $2 }')" || true
  if [ "$there" != "$size" ]; then
    smb_del "$name.part" >/dev/null || true
    trouble "upload: the NAS has ${there:-no file} bytes for $name.part, not $size: deleted it"; return 0
  fi
  if ! out="$(smb "rename \"$name.part\" \"$name\"")"; then
    # A repeated rename whose first try worked finds no .part: the copy under its name is what counts.
    if [ "$(remote_list | awk -v n="$name" '$1 == n { print $2 }')" != "$size" ]; then
      smb_del "$name.part" >/dev/null || true
      trouble "could not rename $name.part on the NAS (deleted it): $(smb_err "$out")"; return 0
    fi
  fi
  there="$(remote_list | awk -v n="$name" '$1 == n { print $2 }')" || true
  [ "$there" = "$size" ] || { trouble "after the rename the NAS has ${there:-no file} bytes for $name, not $size"; return 0; }
  log "sent $name ($size bytes, from $newest)"
  rm -rf "$work"; work=""
  drop_kept
}
# A newer copy is on the NAS now, so the one kept past DELETE_AFTER_DAYS (1. above) goes in this run.
drop_kept() {
  local out retiring=""
  [ -n "$keep" ] && [ "$keep" != "$name" ] || return 0
  # The journal copy stops reaching back to it first (2. above); if it cannot, it stays for now.
  if [ -n "$jfrom" ] && [ "$keep" = "termtrail-$jfrom.dmg" ]; then
    if ! retire "$keep" "" ""; then keep=""; return 0; fi
    retiring=1
  fi
  if out="$(smb_del "$keep")"; then
    log "deleted $keep, kept until a newer copy reached the NAS"
  else
    trouble "could not delete $keep from the NAS (delete it by hand today): $(smb_err "$out")"
    if [ -n "$retiring" ]; then set_jfrom "$RETIRED" || true; fi
  fi
  [ -z "$retiring" ] || jrelease
  keep=""
}

if [ -z "$newest" ]; then
  trouble "no daily backup dated today or earlier in $DATA/backups: nothing sent"
elif [[ ! "$day" > "$cutoff" ]]; then
  trouble "the newest daily backup is $newest, $DELETE_AFTER_DAYS or more days old: the server's daily backups have stopped; nothing sent"
else
  [[ ! "$day" < "$yesterday" ]] || trouble "the newest daily backup is $newest: the server's daily backups have stopped"
  if printf '%s\n' "$listing" | awk '{ print $1 }' | grep -qx "$name"; then
    log "already on the NAS: $name"
  elif [ -n "$pass_ok" ]; then
    send
  fi
fi

if [ -n "$keep" ]; then
  kept_days=$(( ( $(date -j -f '%Y-%m-%d %H:%M:%S' "$today 12:00:00" +%s) - $(date -j -f '%Y-%m-%d %H:%M:%S' "${keep:10:10} 12:00:00" +%s) ) / 86400 ))
  trouble "kept $keep, $kept_days days old, on the NAS because no newer copy has reached it: fix what stops tonight's copy (the lines above). It is deleted when it is $KEEP_LAST_DAYS days old, newer copy or not"
fi

if [ "$problems" -gt 0 ]; then said=1; exit 1; fi
exit 0
