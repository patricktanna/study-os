#!/bin/bash
# Build the Android app for Google Play: a signed release bundle (AAB). It uploads nothing.
#
#   bash native/scripts/android-release.sh
#     -> native/build/android/termtrail-<version>-<versionCode>.aab
#
# The bundle is signed with the owner's UPLOAD KEY. Google Play keeps the key that signs the app
# phones install (Play App Signing) and only checks that each upload comes with this one. The
# key and its password never go in the repository and are never printed. Where they come from:
#   keystore  TERMTRAIL_UPLOAD_KEYSTORE   default ~/.termtrail/upload-keystore.jks
#   alias     TERMTRAIL_UPLOAD_KEY_ALIAS  default upload
#   password  TERMTRAIL_UPLOAD_PASSWORD, else the login keychain item "termtrail-android-upload",
#             else asked for here (not shown while typed)
# How the owner makes the key, once: docs/ANDROID_APP.md ("The upload key").
#
# Uploading is done by hand in Play Console (Testing → Internal testing), and only with the
# owner's go-ahead.
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
[ -x "$JAVA_HOME/bin/java" ] || { echo "No JDK 21 at $JAVA_HOME: brew install openjdk@21 (or set JAVA_HOME)."; exit 1; }
[ -d "$ANDROID_HOME/platform-tools" ] || { echo "No Android SDK at $ANDROID_HOME (or set ANDROID_HOME)."; exit 1; }

KEYSTORE="${TERMTRAIL_UPLOAD_KEYSTORE:-$HOME/.termtrail/upload-keystore.jks}"
ALIAS="${TERMTRAIL_UPLOAD_KEY_ALIAS:-upload}"
if [ ! -f "$KEYSTORE" ]; then
  echo "No upload key at $KEYSTORE."
  echo "The owner makes it once (docs/ANDROID_APP.md, \"The upload key\"), then runs this again."
  exit 1
fi

PASSWORD="${TERMTRAIL_UPLOAD_PASSWORD:-}"
if [ -z "$PASSWORD" ]; then
  PASSWORD="$(security find-generic-password -s termtrail-android-upload -a "$USER" -w 2>/dev/null || true)"
fi
if [ -z "$PASSWORD" ]; then
  read -rsp "Password of the upload key ($KEYSTORE): " PASSWORD; echo
fi
[ -n "$PASSWORD" ] || { echo "No password given."; exit 1; }

npm install --no-audit --no-fund >/dev/null
npx cap sync android >/dev/null

# Every upload needs a higher versionCode than the last: the UTC time as yyDDDHHmm.
CODE="$(date -u +%y%j%H%M)"
VERSION="$(sed -n 's/^ *versionName "\(.*\)"$/\1/p' android/app/build.gradle)"

# The password reaches only this one Gradle run (no daemon kept alive with it).
(cd android && TERMTRAIL_UPLOAD_KEYSTORE="$KEYSTORE" TERMTRAIL_UPLOAD_KEY_ALIAS="$ALIAS" \
  TERMTRAIL_UPLOAD_STORE_PASSWORD="$PASSWORD" TERMTRAIL_UPLOAD_KEY_PASSWORD="$PASSWORD" \
  ./gradlew --quiet --no-daemon testReleaseUnitTest bundleRelease -PversionCode="$CODE")
unset PASSWORD
# The privacy settings in what the phone really gets (MetricsOptOut, no backup, no plain http).
node scripts/check-android-manifest.mjs "$(find android/app/build/intermediates/merged_manifest/release -name AndroidManifest.xml | head -1)" release

AAB="build/android/termtrail-$VERSION-$CODE.aab"
mkdir -p build/android
cp android/app/build/outputs/bundle/release/app-release.aab "$AAB"
"$JAVA_HOME/bin/jarsigner" -verify "$AAB" | grep -q "jar verified" || { echo "The bundle is not signed."; exit 1; }
echo "Bundle: native/$AAB (version $VERSION, versionCode $CODE), signed with the upload key."
echo "Not uploaded. Play Console → Termtrail → Testing → Internal testing → Create new release."
