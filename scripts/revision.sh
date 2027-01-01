#!/bin/bash
# Identify the source inside both signed packages, even when the version stays the same.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -e .git ] || ! revision=$(git rev-parse --verify HEAD 2>/dev/null); then
    echo unknown
    exit 0
fi
changes=$(git --no-optional-locks status --porcelain --untracked-files=normal)
if [ -n "$changes" ]; then revision="$revision-dirty"; fi
echo "$revision"
