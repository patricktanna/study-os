#!/bin/bash
# Termtrail: put the journal copy from pat-nas in place before a restored database's first start
# (docs/NAS_BACKUP.md, "Getting data back", step 6). On the Mac that will run Termtrail, in a terminal,
# with the NAS's shared folder open in Finder (the copy is read where it is, not copied to the Mac):
#   bash nas-restore-journal.sh /Volumes/<shared folder>/termtrail-backups/termtrail-journal-YYYYMMDDTHHMMSSZ.enc
# It asks for the backup passphrase (not shown, never saved), decrypts the copy, checks it against
# the SHA-256 line it carries, and writes ~/termtrail-data/deletions.journal. It refuses if a journal
# is there already (the server's own is always the better one). It then lets this Mac's journal job
# (nas-journal.sh) replace the copy on the NAS once it is set up. It deletes nothing; its last lines
# say when to delete the NAS journal copies by hand instead (notes dated after now, or no log to tell).
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin

src="${1:-}"
[ -n "$src" ] && [ -f "$src" ] || { echo "Usage: bash nas-restore-journal.sh /Volumes/<shared folder>/termtrail-backups/termtrail-journal-….enc (the copy on the NAS, used where it is)" >&2; exit 1; }
[ -t 0 ] && [ -t 2 ] || { echo "Run this in a terminal (over SSH: ssh -t), so the passphrase is not shown." >&2; exit 1; }
DATA="${TERMTRAIL_DATA:-$HOME/termtrail-data}"
CONF="${NAS_BACKUP_CONF:-$HOME/termtrail/nas-backup}"
dest="$DATA/deletions.journal"
if [ -e "$dest" ]; then
  if [ "$(wc -l < "$dest" | tr -d ' ')" -le 1 ] && grep -qE '^since [0-9]' "$dest"; then
    # One line, "since <time>": what a first start on this Mac writes, with no notes in it.
    echo "$dest is already there, made by Termtrail's own start on this Mac (it holds no notes): nothing changed. Move it into $DATA/before-restore/ (docs/NAS_BACKUP.md, Getting data back, step 4) and run this again." >&2
  else
    echo "$dest is already there: nothing changed. If it is the old Mac's own journal, keep it: it is better than the NAS copy (step 6). Otherwise move it into $DATA/before-restore/ and run this again." >&2
  fi
  exit 1
fi
mkdir -p "$DATA"
tmp="$(mktemp -d "$DATA/.journal-restore.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
bad() { echo "$*" >&2; exit 1; }

IFS= read -r -s -p "Backup passphrase from 1Password (not shown): " pass; echo >&2
[ -n "$pass" ] || bad "No passphrase typed: nothing changed."
printf '%s' "$pass" > "$tmp/pass"; unset pass
/usr/bin/openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass file:"$tmp/pass" -in "$src" -out "$tmp/body" 2>/dev/null \
  || bad "That passphrase does not open this copy (or the copy is damaged): nothing changed."
rm -f "$tmp/pass"

trailer="$(tail -n 1 "$tmp/body")"
re='^# termtrail-journal sha256=([0-9a-f]{64}) lines=([0-9]+) made=([0-9]{8}T[0-9]{6}Z)$'
[[ "$trailer" =~ $re ]] || bad "This copy has no check line at its end: it is not a journal copy, or it is damaged. Nothing changed."
want="${BASH_REMATCH[1]}"; lines="${BASH_REMATCH[2]}"; made="${BASH_REMATCH[3]}"
sed '$d' "$tmp/body" > "$tmp/journal"
[ "$(shasum -a 256 "$tmp/journal" | cut -c1-64)" = "$want" ] || bad "This copy does not match its check line: it is damaged. Nothing changed."
since="$(sed -n '1s/^since \([0-9][0-9T:.Z-]*\)$/\1/p' "$tmp/journal")"
[ -n "$since" ] || bad "This copy does not start with its 'since' line: nothing changed."
[ "$(( $(wc -l < "$tmp/journal") - 1 ))" = "$lines" ] || bad "This copy does not have the number of lines its check line says: nothing changed."

mv "$tmp/journal" "$dest"; chmod 600 "$dest"
# This Mac may now replace the journal copy on the NAS (nas-journal.sh refuses until then).
mkdir -p "$CONF"; chmod 700 "$CONF"
[ -s "$CONF/journal.sent" ] || printf -- '- restored 0\n' > "$CONF/journal.sent"

# Read the name's UTC time as seconds, then show those seconds in Bangkok time (with -u, date
# would print the UTC time itself, whatever TZ says).
made_local="$(made_s="$(date -j -u -f %Y%m%dT%H%M%SZ "$made" +%s 2>/dev/null)" && TZ=Asia/Bangkok date -r "$made_s" '+%Y-%m-%d %H:%M (Bangkok time)' 2>/dev/null || echo "$made (UTC, as in its name)")"
echo "Done: $dest is in place, with $lines notes (every event from $since on)."
echo "This copy was made at $made_local."
echo "What the old Mac did after that is not in it. So keep NOTICE_FOLLOW_UP=off in until docs/NAS_BACKUP.md step 11:"
echo "after the first start, run noticeFollowUpCli.ts hold BEFORE it comes out, then status, then resume."
case "$src" in
  /Volumes/*) echo "Leave $src on the NAS: this Mac's journal job replaces it once it is set up." ;;
  *) echo "Now delete $src from this Mac and empty the Trash (leave the one on the NAS: this Mac's journal job replaces it)." ;;
esac
echo "Except: if the old Mac's last nightly log said 'notes in deletions.journal are dated after now', or that log cannot be read,"
echo "delete every journal copy in termtrail-backups on the NAS now (termtrail-journal-….enc and any .part), the one just read included (docs/NAS_BACKUP.md step 6)."
