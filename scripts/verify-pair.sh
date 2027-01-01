#!/bin/bash
# Check both signed manifests against one source commit. Works with debug and release APKs.
set -euo pipefail
expected=${1:?expected commit}
mac=${2:?Mac bundle}
apk=${3:?APK}
tools="${ANDROID_HOME:-$HOME/Library/Android/sdk}/build-tools/37.0.0"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
version=$("$(dirname "$0")/version.sh")
[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || { echo "Expected a full Git commit." >&2; exit 1; }

codesign --verify --strict "$mac"
"$tools/apksigner" verify "$apk"
plist="$mac/Contents/Info.plist"
mac_commit=$(plutil -extract NoltzRevision raw "$plist")
mac_version=$(plutil -extract CFBundleShortVersionString raw "$plist")
android_commit=$("$tools/aapt" dump xmltree "$apk" AndroidManifest.xml |
    awk -F'"' '/android:name.*="dev.noltz.revision"/ { getline; if (/android:value/) print $2 }')
android_version=$("$tools/aapt" dump badging "$apk" | sed -n "s/^package: .*versionName='\([^']*\)'.*/\1/p")

printf 'macOS %s %s\nAndroid %s %s\n' "$mac_version" "$mac_commit" "$android_version" "$android_commit"
if [ "$mac_commit" != "$expected" ] || [ "$android_commit" != "$expected" ] ||
   [ "$mac_version" != "$version" ] || [ "$android_version" != "$version" ]; then
    echo "Expected both packages at $version $expected." >&2
    exit 1
fi
