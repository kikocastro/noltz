#!/bin/sh
# Local checks only. Device testing uses the isolated runner in docs/android.md.
set -eu
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
android/gradlew -p android :app:assembleDebug :app:assembleDebugAndroidTest \
    :app:testDebugUnitTest :app:lintDebug "$@"
node --test tests/mobile/*.test.js
