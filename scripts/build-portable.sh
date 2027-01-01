#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
if [ -z "${BLOOD_WASM_LD:-}" ] && ! command -v wasm-ld >/dev/null 2>&1; then
    for linker in /opt/homebrew/opt/lld@21/bin/wasm-ld "$PWD/target/android-tools/wasm-ld"; do
        if [ -x "$linker" ]; then
            export BLOOD_WASM_LD="$linker"
            break
        fi
    done
fi
mkdir -p target/mobile
blood build portable --target wasm32-unknown-unknown --emit cdylib --release -o target/mobile/noltz.wasm
