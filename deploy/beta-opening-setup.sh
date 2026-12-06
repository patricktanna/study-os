#!/bin/bash
# Install on the production Mac mini after deployment. The app opens access itself;
# this job deletes the expired invitation setting from the private environment file.
set -euo pipefail
if [ "$(date +%z)" != "+0700" ]; then
  echo "Refused: the launch host must use Bangkok time for this calendar job." >&2
  exit 1
fi
app_dir="$HOME/termtrail/app"
plist_path="$HOME/Library/LaunchAgents/com.termtrail.beta-opening.plist"
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs/Termtrail"
/usr/bin/python3 - "$app_dir" "$plist_path" <<'PY'
import pathlib,plistlib,sys
app=pathlib.Path(sys.argv[1]);target=pathlib.Path(sys.argv[2])
assert (app/'deploy/retire-beta-invitations.mjs').is_file()
job={'Label':'com.termtrail.beta-opening','ProgramArguments':['/opt/homebrew/bin/node',str(app/'deploy/retire-beta-invitations.mjs')],'RunAtLoad':True,'StartCalendarInterval':{'Month':12,'Day':7,'Hour':0,'Minute':0},'StandardOutPath':str(pathlib.Path.home()/'Library/Logs/Termtrail/beta-opening.log'),'StandardErrorPath':str(pathlib.Path.home()/'Library/Logs/Termtrail/beta-opening.log')}
with target.open('wb') as f:plistlib.dump(job,f)
target.chmod(0o600)
PY
launchctl bootout "gui/$(id -u)/com.termtrail.beta-opening" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$plist_path"
echo 'Midnight Bangkok invitation cleanup installed.'
