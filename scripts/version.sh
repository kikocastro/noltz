#!/bin/bash
# Prints the version of Noltz, which is kept in core/core.blood and nowhere else.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -nE 's/^pub const VERSION: str = "([0-9]+\.[0-9]+\.[0-9]+)"$/\1/p' core/core.blood)
[ -n "$version" ] || { echo "version: no VERSION like 1.2.3 in core/core.blood" >&2; exit 1; }
echo "$version"
