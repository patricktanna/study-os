#!/bin/bash
# Build the iOS app and send it to TestFlight (docs/IOS_APP.md).
#
#   bash native/scripts/testflight.sh              build, sign and upload (internal testers only)
#   bash native/scripts/testflight.sh --no-upload  build and sign only (the archive stays in native/build)
#   bash native/scripts/testflight.sh --app-store  build, sign and upload a build that may go to external
#                                                  testers and to App Review (ExportOptions-AppStore.plist)
# The two options can be combined; without --app-store the upload stays internal-only (ExportOptions.plist).
#
# Needs: Xcode with the owner's Apple account signed in (Xcode → Settings → Accounts), and, for
# the upload, the app already created in App Store Connect. Signing is automatic: the first run
# makes the signing certificate and registers the app's identifier on the developer account.
# The archive carries the Sign in with Apple entitlement: check it once with codesign (docs/IOS_APP.md).
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"

UPLOAD=1
EXPORT_OPTIONS=scripts/ExportOptions.plist
for arg in "$@"; do
  case "$arg" in
    --no-upload) UPLOAD=0 ;;
    --app-store) EXPORT_OPTIONS=scripts/ExportOptions-AppStore.plist ;;
    *) echo "Unknown option: $arg (use --no-upload and/or --app-store)" >&2; exit 2 ;;
  esac
done

npm install --no-audit --no-fund
npx cap sync ios

# Every upload needs a higher build number than the last: the time, to the minute (UTC).
BUILD="$(date -u +%Y%m%d%H%M)"
ARCHIVE="build/App-$BUILD.xcarchive"
mkdir -p build

xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" \
  -allowProvisioningUpdates CURRENT_PROJECT_VERSION="$BUILD" archive | tail -3

if [ "$UPLOAD" = 0 ]; then echo "Archive: native/$ARCHIVE (build $BUILD). Not uploaded."; exit 0; fi

if [ "$EXPORT_OPTIONS" = scripts/ExportOptions-AppStore.plist ]; then
  echo "App Store export: this build can go to external testers and App Review."
fi
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist "$EXPORT_OPTIONS" \
  -exportPath "build/export-$BUILD" -allowProvisioningUpdates | tail -5
echo "Build $BUILD is uploaded. It appears in App Store Connect → TestFlight after Apple has processed it (usually a few minutes)."
