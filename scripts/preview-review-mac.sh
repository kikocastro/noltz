#!/bin/bash
# New preview bundle and state per run. It never writes to the installed application.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p target
parent=${NOLTZ_PREVIEW_PARENT:-$PWD/target}
root=$(mktemp -d "$parent/review.XXXXXX")
app="$root/Noltz Review.app"
python3 scripts/review-demo.py create "$root/Demo"
state="$root/Demo/Support"
env -u NOLTZ_SIGN_IDENTITY -u NOLTZ_NOTARY_PROFILE -u NOLTZ_NOTARY_KEY \
    -u NOLTZ_NOTARY_KEY_ID -u NOLTZ_NOTARY_ISSUER scripts/package-mac.sh
ditto target/Noltz.app "$app"
python3 - "$app/Contents/Info.plist" "$state" <<'PY'
import pathlib, plistlib, sys
p = pathlib.Path(sys.argv[1])
info = plistlib.loads(p.read_bytes())
info.pop("CFBundleDocumentTypes", None)
info.update(CFBundleName="Noltz Review", CFBundleDisplayName="Noltz Review",
            CFBundleIdentifier="dev.noltz.preview.review",
            LSEnvironment={"NOLTZ_DATA_DIR": sys.argv[2], "NOLTZ_PREVIEW": "1"})
p.write_bytes(plistlib.dumps(info))
PY
codesign --force --options runtime --sign - "$app"
codesign --verify --strict --deep "$app"
cat >"$root/noltz-preview" <<'SH'
#!/bin/bash
root=$(cd "$(dirname "$0")" && pwd -P)
export NOLTZ_DATA_DIR="$root/Demo/Support" NOLTZ_PREVIEW=1
exec "$root/Noltz Review.app/Contents/MacOS/noltz" "$@"
SH
chmod 700 "$root/noltz-preview"
printf 'Preview %s\nState %s\nCLI %s\n' "$app" "$state" "$root/noltz-preview"
if [[ ${NOLTZ_NO_LAUNCH:-0} != 1 ]]; then
    open -n --env "NOLTZ_DATA_DIR=$state" --env NOLTZ_PREVIEW=1 "$app" --args review "$root/Demo/Atlas"
fi
