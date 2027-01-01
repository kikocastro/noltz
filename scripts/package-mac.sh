#!/bin/bash
# Builds target/Noltz.app. Without the variables below it is signed ad hoc, for this Mac only.
#
#   NOLTZ_SIGN_IDENTITY   a "Developer ID Application" certificate in a keychain: its name or SHA-1
# and, to notarise and make the zip for a release, one of
#   NOLTZ_NOTARY_PROFILE  a profile kept by `xcrun notarytool store-credentials`
#   NOLTZ_NOTARY_KEY, NOLTZ_NOTARY_KEY_ID, NOLTZ_NOTARY_ISSUER
#                         an App Store Connect API key: path of the .p8 file, its ID, the issuer's ID
#
# See docs/releasing.md.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
app=target/Noltz.app

die() { echo "package-mac: $*" >&2; exit 1; }

identity=${NOLTZ_SIGN_IDENTITY:-}
notary=()
if [ -n "${NOLTZ_NOTARY_PROFILE:-}" ]; then
    notary=(--keychain-profile "$NOLTZ_NOTARY_PROFILE")
elif [ -n "${NOLTZ_NOTARY_KEY:-}${NOLTZ_NOTARY_KEY_ID:-}${NOLTZ_NOTARY_ISSUER:-}" ]; then
    [ -n "${NOLTZ_NOTARY_KEY:-}" ] && [ -n "${NOLTZ_NOTARY_KEY_ID:-}" ] && [ -n "${NOLTZ_NOTARY_ISSUER:-}" ] ||
        die "NOLTZ_NOTARY_KEY, NOLTZ_NOTARY_KEY_ID and NOLTZ_NOTARY_ISSUER go together"
    [ -f "$NOLTZ_NOTARY_KEY" ] || die "NOLTZ_NOTARY_KEY is not a file"
    notary=(--key "$NOLTZ_NOTARY_KEY" --key-id "$NOLTZ_NOTARY_KEY_ID" --issuer "$NOLTZ_NOTARY_ISSUER")
fi
[ ${#notary[@]} -eq 0 ] || [ -n "$identity" ] || die "notarising needs NOLTZ_SIGN_IDENTITY too"

version=$(scripts/version.sh)
revision=$(scripts/revision.sh)
zip=target/Noltz-$version-macos-arm64.zip
rm -rf "$app" "$zip" "$zip.sha256"

blood --db .blood/release build app.main -o target/noltz
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp target/noltz "$app/Contents/MacOS/noltz"
cp assets/Noltz.icns "$app/Contents/Resources/Noltz.icns"
# Ship the notices from the same toolchain as the standard library and UI packages.
notices="$app/Contents/Resources/Licenses"
mkdir -p "$notices"
cp LICENSE "$notices/Noltz.txt"
toolchain=$(sed -nE 's/^[[:space:]]*toolchain: "([^"]+)"$/\1/p' workspace.blood)
blood_root="$HOME/.blood/toolchains/v$toolchain"
cp "$blood_root/LICENSE" "$notices/Blood.txt"
cp "$blood_root/THIRD-PARTY-NOTICES.md" "$blood_root/UNICODE-LICENSE.txt" "$notices/"
cat > "$app/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleDevelopmentRegion</key><string>en</string>
<key>CFBundleLocalizations</key><array><string>en</string></array>
<key>CFBundleName</key><string>Noltz</string>
<key>CFBundleIdentifier</key><string>dev.noltz.app</string>
<key>CFBundleExecutable</key><string>noltz</string>
<key>CFBundleDocumentTypes</key>
<array><dict>
  <key>CFBundleTypeName</key><string>Markdown</string>
  <key>CFBundleTypeRole</key><string>Viewer</string>
  <key>LSHandlerRank</key><string>Alternate</string>
  <key>LSItemContentTypes</key><array><string>net.daringfireball.markdown</string></array>
  <key>CFBundleTypeExtensions</key><array><string>md</string></array>
</dict></array>
<key>CFBundleIconFile</key><string>Noltz</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>CFBundleVersion</key><string>$version</string>
<key>NoltzRevision</key><string>$revision</string>
<key>LSMinimumSystemVersion</key><string>15.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
plutil -lint -s "$app/Contents/Info.plist"

# The hardened runtime is on in both cases, so that what it forbids fails here and not only in a release.
# There are no entitlements: Noltz makes no code at run time, loads only Apple's libraries, and is not sandboxed.
if [ -z "$identity" ]; then
    codesign --force --options runtime --sign - "$app"
    codesign --verify --strict "$app"
    echo "Built $app $version, signed for this Mac only"
    exit 0
fi

codesign --force --options runtime --timestamp --sign "$identity" "$app"
codesign --verify --strict --verbose=2 "$app"
signature=$(codesign --display --verbose=2 "$app" 2>&1)
grep -q '^Authority=Developer ID Application: ' <<<"$signature" || die "not signed with a Developer ID Application certificate"
grep -q '^CodeDirectory .*flags=.*runtime' <<<"$signature" || die "signed without the hardened runtime"
grep -q '^Timestamp=' <<<"$signature" || die "signed without a secure timestamp"

if [ ${#notary[@]} -eq 0 ]; then
    echo "Built $app $version, signed but NOT notarised: other Macs will refuse it. See docs/releasing.md."
    exit 0
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ditto -c -k --keepParent "$app" "$tmp/submit.zip"
echo "Waiting for Apple to notarise it"
# notarytool can end well for a rejected app, so what counts is the status it reports.
submitted=0
xcrun notarytool submit "$tmp/submit.zip" "${notary[@]}" --wait --timeout 45m --output-format json > "$tmp/result.json" || submitted=$?
status=$(plutil -extract status raw -o - "$tmp/result.json" 2>/dev/null) || status="no answer"
if [ "$submitted" -ne 0 ] || [ "$status" != Accepted ]; then
    cat "$tmp/result.json" >&2
    if id=$(plutil -extract id raw -o - "$tmp/result.json" 2>/dev/null); then
        xcrun notarytool log "$id" "${notary[@]}" >&2 || true
    fi
    die "notarisation failed: $status (notarytool ended with $submitted)"
fi

xcrun stapler staple "$app"

# Checks what people will download: the app as it comes out of the zip.
ditto -c -k --keepParent "$app" "$tmp/release.zip"
ditto -x -k "$tmp/release.zip" "$tmp/out"
codesign --verify --strict --check-notarization -R=notarized --verbose=2 "$tmp/out/Noltz.app"
xcrun stapler validate "$tmp/out/Noltz.app"
spctl --assess --type execute --verbose=2 "$tmp/out/Noltz.app"
mv "$tmp/release.zip" "$zip"
(cd target && shasum -a 256 "$(basename "$zip")" > "$(basename "$zip").sha256")
echo "Built $zip, signed and notarised"
