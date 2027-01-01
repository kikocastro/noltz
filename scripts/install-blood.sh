#!/bin/bash
# Installs the Blood that workspace.blood asks for on a clean Mac, for CI. People use https://blood-lang.org/install.sh.
# The checksum is kept here, so an archive that is replaced later is refused.
set -euo pipefail
cd "$(dirname "$0")/.."
version=0.0.28
sha256=67037f4b13d6e8eacfd9f320dac2a02f9f6fe393263bed06d02ba281db2d9ee1

die() { echo "install-blood: $*" >&2; exit 1; }

grep -qF "toolchain: \"$version\"" workspace.blood || die "workspace.blood asks for another version than $version: update version and sha256 here"
[ "$(uname -sm)" = "Darwin arm64" ] || die "only for macOS on Apple silicon"
root=$HOME/.blood
[ ! -e "$root" ] || die "$root is already there"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl --fail --silent --show-error --location --proto '=https' --retry 3 --output "$tmp/blood.tar.gz" \
    "https://github.com/anomalyco/blood/releases/download/v$version/blood-$version-macos-arm64.tar.gz"
echo "$sha256  $tmp/blood.tar.gz" | shasum -a 256 --check --quiet || die "wrong checksum"
mkdir -p "$root/bin" "$root/toolchains/v$version"
tar -xzf "$tmp/blood.tar.gz" -C "$root/toolchains/v$version"
ln -s "toolchains/v$version" "$root/default"
ln -s ../default/blood "$root/bin/blood"
"$root/bin/blood" --version
