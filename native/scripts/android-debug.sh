#!/bin/bash
# Build the Android app for testing (docs/ANDROID_APP.md).
#
#   bash native/scripts/android-debug.sh         build a debug APK: native/build/android/termtrail-debug.apk
#   bash native/scripts/android-debug.sh --run   ... and open it on a connected phone or a running
#                                                emulator; with neither, start the emulator "Termtrail"
#                                                (made the first time from the installed system image)
#   ... --server http://localhost:5280/          show a local copy of the site instead of server.url,
#                                                to try web changes in the app before they are deployed.
#                                                With --run, the phone's localhost:5280 is connected to
#                                                this Mac's (adb reverse). Use localhost, not 10.0.2.2:
#                                                only a page from localhost (or https) may ask for the
#                                                location or the camera. Google sign-in needs https, so
#                                                it fails there: use the local dev login.
#
# A debug build is signed with Android's own debug key, made on this Mac by the build tools. It
# installs on an emulator or on any phone with "Install unknown apps" allowed; Google Play does
# not take it (android-release.sh makes the bundle for Play).
#
# Needs: JDK 21 and the Android SDK (platform 36, build tools, platform-tools; for --run also the
# emulator and a system image). The paths below are where Homebrew and Android Studio put them.
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
[ -x "$JAVA_HOME/bin/java" ] || { echo "No JDK 21 at $JAVA_HOME: brew install openjdk@21 (or set JAVA_HOME)."; exit 1; }
[ -d "$ANDROID_HOME/platform-tools" ] || { echo "No Android SDK at $ANDROID_HOME (or set ANDROID_HOME)."; exit 1; }
ADB="$ANDROID_HOME/platform-tools/adb"
APP_ID=$(node -p "require('./capacitor.config.json').appId")

RUN=""; SERVER=""
while [ $# -gt 0 ]; do
  case "$1" in
    --run) RUN=1 ;;
    --server) SERVER="${2:?--server needs an address}"; shift ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
  shift
done

npm install --no-audit --no-fund >/dev/null
npx cap sync android >/dev/null

LOCAL=()
if [ -n "$SERVER" ]; then
  # Only the copy inside this build changes (the next sync puts server.url back).
  node -e 'const f=process.argv[1],c=JSON.parse(require("fs").readFileSync(f));c.server.url=process.argv[2];require("fs").writeFileSync(f,JSON.stringify(c,null,"\t"))' \
    android/app/src/main/assets/capacitor.config.json "$SERVER"
  case "$SERVER" in http:*) LOCAL=(-PlocalServer) ;; esac
  echo "This build shows $SERVER"
fi

(cd android && ./gradlew --quiet testDebugUnitTest assembleDebug ${LOCAL[@]+"${LOCAL[@]}"})
# The privacy settings in what the phone really gets (MetricsOptOut, no backup): check-android-manifest.mjs.
node scripts/check-android-manifest.mjs "$(find android/app/build/intermediates/merged_manifest/debug -name AndroidManifest.xml | head -1)" debug
mkdir -p build/android
cp android/app/build/outputs/apk/debug/app-debug.apk build/android/termtrail-debug.apk
echo "APK: native/build/android/termtrail-debug.apk"

[ -n "$RUN" ] || exit 0

if ! "$ADB" devices | grep -qE $'\t(device)$'; then
  AVD=Termtrail
  if ! "$ANDROID_HOME/emulator/emulator" -list-avds | grep -qx "$AVD"; then
    IMAGE=$(ls -d "$ANDROID_HOME"/system-images/android-*/google_apis*/arm64-v8a 2>/dev/null | sort -V | tail -1)
    [ -n "$IMAGE" ] || { echo "No emulator system image. Install one: sdkmanager \"system-images;android-36;google_apis;arm64-v8a\""; exit 1; }
    PACKAGE=$(echo "${IMAGE#"$ANDROID_HOME"/}" | tr '/' ';')
    echo "Making the emulator $AVD from $PACKAGE"
    echo no | "$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager" create avd -n "$AVD" -k "$PACKAGE" -d pixel_7 >/dev/null
  fi
  echo "Starting the emulator $AVD"
  nohup "$ANDROID_HOME/emulator/emulator" -avd "$AVD" -no-snapshot-save >/dev/null 2>&1 &
  "$ADB" wait-for-device
  until [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; do sleep 2; done
fi

# A local copy on this Mac: the phone's localhost:<port> reaches this Mac's.
if [ -n "$SERVER" ]; then
  HOSTPORT="${SERVER#*://}"; HOSTPORT="${HOSTPORT%%/*}"
  case "$HOSTPORT" in localhost:*|127.0.0.1:*) "$ADB" reverse "tcp:${HOSTPORT##*:}" "tcp:${HOSTPORT##*:}" >/dev/null ;; esac
fi

"$ADB" install -r build/android/termtrail-debug.apk >/dev/null
"$ADB" shell am start -n "$APP_ID/.MainActivity" >/dev/null
echo "Opened $APP_ID"
