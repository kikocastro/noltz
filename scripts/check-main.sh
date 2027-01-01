#!/bin/bash
# Run before pushing to main. Reuse a completed check only for the exact packages and commit.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
expected=${1:-$(git rev-parse HEAD)}
mac=target/Noltz.app
apk=android/app/build/outputs/apk/debug/app-debug.apk
receipt=target/checked-main

check_source() {
    if [ "$(scripts/revision.sh)" != "$expected" ]; then
        echo "Check main from a clean checkout of the commit being pushed ($expected)." >&2
        exit 1
    fi
}

fingerprint() {
    echo "$expected"
    shasum -a 256 "$mac/Contents/MacOS/noltz" "$mac/Contents/Info.plist" "$apk"
}

check_source
if [ -f "$receipt" ] && [ -f "$apk" ] && [ -d "$mac" ] &&
   fingerprint | cmp -s - "$receipt"; then
    scripts/verify-pair.sh "$expected" "$mac" "$apk"
    check_source
    echo "Reused local checks for $expected."
    exit 0
fi

unset NOLTZ_SIGN_IDENTITY NOLTZ_NOTARY_PROFILE NOLTZ_NOTARY_KEY NOLTZ_NOTARY_KEY_ID NOLTZ_NOTARY_ISSUER
blood check
blood lint
blood test
blood test --release
scripts/package-mac.sh
scripts/check-android.sh
scripts/verify-pair.sh "$expected" "$mac" "$apk"
check_source
fingerprint > "$receipt"
