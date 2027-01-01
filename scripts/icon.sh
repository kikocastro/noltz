#!/bin/bash
# Draws assets/Noltz.icns from assets/icon.swift. Run it after changing the drawing, and commit both.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/Noltz.iconset"
swift assets/icon.swift "$tmp/Noltz.iconset"
iconutil --convert icns --output assets/Noltz.icns "$tmp/Noltz.iconset"
echo "Drew assets/Noltz.icns"
