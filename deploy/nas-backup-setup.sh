#!/bin/bash
# Termtrail: set up the nightly encrypted copy on pat-nas (deploy/nas-backup.sh, docs/NAS_BACKUP.md).
# The owner runs this on the Mac mini, in a terminal (over SSH: ssh -t), and types the answers
# himself: nothing he types is shown, printed, logged or passed on a command line. It writes, in
# ~/termtrail/nas-backup (only his account can read it):
#   share       the NAS shared folder the copies go into (one only the backup user can reach)
#   smb-auth    the NAS login of the backup user (smbclient's authentication file)
#   passphrase  the passphrase the copies are encrypted with (the same one goes in 1Password: without
#               it no copy can be opened, by anyone)
#   protection  encrypt (SMB 3 encryption) or, only if the NAS cannot do that and the owner agrees, sign
#   old-shares  shared folders used before, when the folder is changed: the nightly job goes on
#               deleting the copies there as they expire, then forgets the folder
# It checks everything on the NAS first (the login, the folder for the copies, and whether a deleted
# file really goes: a recycle bin or snapshots would keep it), and saves nothing until all of that
# has worked: a run that stops part-way changes nothing.
# Run it again to change any of these; press Return at a question to keep what is saved.
set -euo pipefail
umask 077
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
# Without a terminal, read -s would neither hide what is typed nor show the questions.
[ -t 0 ] && [ -t 2 ] || { echo "Run this in a terminal on the Mac mini. Over SSH: ssh -t <mini> 'bash ~/termtrail/bin/nas-backup-setup.sh'" >&2; exit 1; }

CONF="${NAS_BACKUP_CONF:-$HOME/termtrail/nas-backup}"
REMOTE_DIR="${NAS_DIR:-termtrail-backups}"
mkdir -p "$CONF"; chmod 700 "$CONF"
command -v smbclient >/dev/null || { echo "smbclient is missing: brew install samba" >&2; exit 1; }
ERR="$CONF/check.err"; NEWAUTH=""; NEWPASS=""; PROBE=""
trap 'rm -f "$ERR"; [ -z "$NEWAUTH" ] || rm -f "$NEWAUTH"; [ -z "$NEWPASS" ] || rm -f "$NEWPASS"; [ -z "$PROBE" ] || rm -f "$PROBE"' EXIT
stop() { echo "$* Nothing changed." >&2; exit 1; }

ask() { local v; IFS= read -r -s -p "$1" v; echo >&2; printf '%s' "$v"; }
# One smbclient command with a given login file and protection; its output (never the password)
# goes to $ERR.
check() { smbclient "$SHARE" -A "$1" -m SMB3 --client-protection="$2" -c "$3" < /dev/null > "$ERR" 2>&1; }
# The NAS did not answer (asleep, off, or the network), as opposed to answering no.
NO_ANSWER='NT_STATUS_(CONNECTION_[A-Z_]+|IO_TIMEOUT|HOST_UNREACHABLE|NETWORK_UNREACHABLE|PIPE_BROKEN|NETWORK_NAME_DELETED)|Connection to [^ ]+ failed'
why() {
  if grep -q -E "$NO_ANSWER" "$ERR"; then echo "the NAS did not answer ($(grep -m 1 -o -E 'NT_STATUS_[A-Z_]+' "$ERR" || echo 'no connection')): is it on and awake? Try again in a minute."
  elif grep -q 'LOGON_FAILURE\|WRONG_PASSWORD\|NO_SUCH_USER' "$ERR"; then echo "the NAS refused the user name or password."
  elif grep -q 'tree connect failed\|BAD_NETWORK_NAME\|ACCESS_DENIED' "$ERR"; then echo "the login works, but that user cannot open the shared folder '$share' (check its permissions in UGOS)."
  else grep -v -i 'password' "$ERR" | grep -v "^Can't load" | tail -n 3; fi
}
pass_ok() { LC_ALL=C tr -d '\r\n' < "$1" | cmp -s - "$1"; }

# 1. The shared folder. No default the first time: it must be the dedicated one.
saved_share="$(head -n 1 "$CONF/share" 2>/dev/null || true)"
if [ "$saved_share" = "personal_folder" ]; then
  echo "The saved folder is personal_folder, which is no longer used: type the shared folder made only for this (docs/NAS_BACKUP.md, step 1)."
  IFS= read -r -p "NAS shared folder for the copies: " share
elif [ -n "$saved_share" ]; then
  IFS= read -r -p "NAS shared folder for the copies [$saved_share]: " share; share="${share:-$saved_share}"
else
  IFS= read -r -p "NAS shared folder for the copies (the one made only for this, e.g. termtrail): " share
fi
[[ "$share" =~ ^[A-Za-z0-9._-]+$ ]] || stop "That folder name is empty or has characters this script does not expect (letters, numbers, . - _ only)."
[ "$share" != "personal_folder" ] || stop "Not personal_folder: make a shared folder only the backup user can reach (docs/NAS_BACKUP.md, step 1)."
SHARE="${NAS_SHARE:-//pat-nas.local/$share}"
echo "NAS: $SHARE, folder $REMOTE_DIR"
if [ -n "$saved_share" ] && [ "$saved_share" != "$share" ]; then
  echo "The copies already in '$saved_share' stay there until each is 6 days old: the nightly job keeps deleting them there, then forgets that folder. If the NAS user you use from now on cannot reach '$saved_share', the job's log says so, and you delete its $REMOTE_DIR folder by hand. In UGOS, turn '$saved_share''s Recycle Bin off and empty it, or what is deleted there only moves into it."
fi

# 2. The login. A new one is tried on the NAS first.
AUTH="$CONF/smb-auth"
[ ! -s "$AUTH" ] || echo "(A NAS login is saved already: press Return to keep it.)"
IFS= read -r -p "NAS user name for the backups (e.g. termtrail-backup): " user
if [ -n "$user" ]; then
  [[ "$user" =~ ^[A-Za-z0-9._-]+$ ]] || stop "That user name has characters this script does not expect."
  pass="$(ask "Its password (not shown): ")"
  [ -n "$pass" ] || stop "No password typed."
  # smbclient's login file drops spaces at the start of a password and ends it at a line break.
  case "$pass" in [[:blank:]]*|*$'\r'*|*$'\n'*) stop "The NAS login file cannot hold a password that starts with a space or tab, or has a line break: choose another.";; esac
  NEWAUTH="$(mktemp "$CONF/smb-auth.XXXXXX")"
  { printf 'username = %s\n' "$user"; printf 'password = %s\n' "$pass"; } > "$NEWAUTH"
  unset pass
  AUTH="$NEWAUTH"
fi
[ -s "$AUTH" ] || stop "No NAS login saved."

# Encrypted SMB (tried 3 times while the NAS does not answer: it may be waking up). Signed only when
# the NAS answers, accepts this login and folder signed, and refuses them encrypted, and only if the
# owner agrees: the copy itself is encrypted either way, but its name and size would cross the home
# network readable.
protection=""
for try in 1 2 3; do
  if check "$AUTH" encrypt "ls"; then protection=encrypt; break; fi
  grep -q -E "$NO_ANSWER" "$ERR" || break
  [ "$try" = 3 ] || sleep "${SETUP_RETRY_PAUSE:-10}"
done
if [ -z "$protection" ]; then
  ! grep -q -E "$NO_ANSWER" "$ERR" || stop "$(why)"
  reason="$(why)"
  check "$AUTH" sign "ls" || stop "$(why)"
  echo "The NAS takes this login and folder only without SMB encryption (encrypted, it answered: $reason)."
  echo "The copies are encrypted either way, and signing stops them being changed on the way, but their names and sizes would cross the home network readable. Better: turn on SMB 3 encryption for the NAS in UGOS and run this again."
  IFS= read -r -p "Type sign to use signed SMB anyway, or press Return to stop: " agreed
  [ "$agreed" = "sign" ] || stop "Stopped."
  protection=sign
fi

# 3. The passphrase. Written with printf '%s', no line break at the end: hdiutil -stdinpass would
# count one as part of the passphrase, and a passphrase typed from 1Password would then not open
# the copies (the nightly job refuses to use such a file).
if [ -s "$CONF/passphrase" ]; then
  if pass_ok "$CONF/passphrase"; then
    echo "(A passphrase is saved already: press Return to keep it. A new one does not re-encrypt the copies already on the NAS.)"
  else
    echo "The saved passphrase has a line break in it, so the nightly job will not use it: type the passphrase from 1Password."
  fi
fi
p1="$(ask "Backup passphrase, at least 20 characters (not shown): ")"
if [ -n "$p1" ]; then
  [ "${#p1}" -ge 20 ] || stop "Shorter than 20 characters."
  case "$p1" in *$'\r'*|*$'\n'*) stop "The passphrase has a line break in it.";; esac
  p2="$(ask "The same passphrase again: ")"
  [ "$p1" = "$p2" ] || stop "The two do not match."
  NEWPASS="$(mktemp "$CONF/passphrase.XXXXXX")"
  printf '%s' "$p1" > "$NEWPASS"
  unset p1 p2
elif [ ! -s "$CONF/passphrase" ]; then
  stop "No passphrase saved."
elif ! pass_ok "$CONF/passphrase"; then
  stop "The saved passphrase has a line break in it: run this again and type it."
fi

# 4. The folder for the copies, and whether a deleted file really goes. A recycle bin (UGOS's, or
# Samba's) often appears only with the first deletion, so a file is put there and deleted, then the
# shared folder is looked at: a recycle bin or snapshots would keep every copy the job "deletes",
# past the 14 days the privacy policy promises.
check "$AUTH" "$protection" "cd \"$REMOTE_DIR\"" || check "$AUTH" "$protection" "mkdir \"$REMOTE_DIR\"" \
  || stop "Could not make the folder $REMOTE_DIR on the NAS: $(why)"
PROBE="$(mktemp "$CONF/probe.XXXXXX")"; echo "Termtrail setup: checking that a deleted file goes" > "$PROBE"
probe_name="termtrail-setup-check-$(date +%s).tmp"
check "$AUTH" "$protection" "cd \"$REMOTE_DIR\"; put \"$PROBE\" \"$probe_name\"" \
  || stop "Could not write to $REMOTE_DIR on the NAS: $(why)"
check "$AUTH" "$protection" "cd \"$REMOTE_DIR\"; del \"$probe_name\"" \
  || stop "Could not delete a file in $REMOTE_DIR on the NAS (delete $probe_name there by hand): $(why)"
check "$AUTH" "$protection" "ls" || stop "Could not list the shared folder '$share': $(why)"
bin="$(awk 'NF >= 7 && $2 ~ /D/ && tolower($1) ~ /recycle|snapshot/ { print $1 }' "$ERR" | tr '\n' ' ')"
if [ -n "$bin" ]; then
  echo "WARNING: the shared folder '$share' has ${bin% }: a recycle bin or snapshots. Turn them off for it in UGOS and empty them (docs/NAS_BACKUP.md, step 1): copies this job deletes would stay there."
fi

# Everything has worked: save it all now.
if [ -n "$NEWAUTH" ]; then mv "$NEWAUTH" "$CONF/smb-auth"; NEWAUTH=""; fi
if [ -n "$NEWPASS" ]; then mv "$NEWPASS" "$CONF/passphrase"; NEWPASS=""; fi
chmod 600 "$CONF/smb-auth" "$CONF/passphrase"
printf '%s\n' "$protection" > "$CONF/protection"
if [ -n "$saved_share" ] && [ "$saved_share" != "$share" ] && ! grep -q -x -F "$saved_share" "$CONF/old-shares" 2>/dev/null; then
  printf '%s\n' "$saved_share" >> "$CONF/old-shares"
fi
if [ -s "$CONF/old-shares" ]; then   # the folder in use is never an old one
  grep -v -x -F "$share" "$CONF/old-shares" > "$CONF/old-shares.tmp" || true
  if [ -s "$CONF/old-shares.tmp" ]; then mv "$CONF/old-shares.tmp" "$CONF/old-shares"; else rm -f "$CONF/old-shares" "$CONF/old-shares.tmp"; fi
fi
printf '%s\n' "$share" > "$CONF/share"
# 5. The journal copy (nas-journal.sh) goes again now: to the folder and under the passphrase now
# saved. (journal.sent keeps its name so this Mac still counts as the one that sends it.)
if [ -s "$CONF/journal.sent" ]; then
  read -r _ jname _ < "$CONF/journal.sent" || true
  printf -- '- %s 0\n' "${jname:-none}" > "$CONF/journal.sent"
  launchctl kickstart "gui/$(id -u)/com.termtrail.nas-journal" >/dev/null 2>&1 || true
fi
echo "Done: the NAS accepts the login (SMB 3, $protection), the folder $REMOTE_DIR is there, the passphrase is saved."
echo "Keep the passphrase in 1Password: the copies cannot be opened without it."
