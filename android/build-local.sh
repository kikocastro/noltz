#!/bin/sh
set -eu
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

for asset in ../mobile/index.html ../mobile/main.js ../mobile/style.css; do
    if [ ! -s "$asset" ]; then
        echo "Missing $asset. Check your Noltz checkout." >&2
        exit 1
    fi
done

# One private signing key per machine, independent of the Android debug key.
# If a file is missing, stop. A replacement key cannot update an installed app.
signing="$HOME/.android/noltz"
if [ ! -d "$signing" ]; then
    (
        umask 077
        mkdir -p "$HOME/.android"
        mkdir "$signing"
        openssl rand -hex 32 > "$signing/password"
        "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$signing/local.p12" \
            -storetype PKCS12 -storepass:file "$signing/password" -alias noltz \
            -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Noltz Local'
    )
fi
if [ ! -s "$signing/password" ] || [ ! -s "$signing/local.p12" ]; then
    echo "Restore the local Noltz key and password in $signing before building." >&2
    exit 1
fi
exec ./gradlew --no-configuration-cache :app:assembleRelease "$@"
