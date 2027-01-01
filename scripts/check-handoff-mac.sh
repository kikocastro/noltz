#!/bin/bash
# Pass a built executable. The receiver has no window and the app uses disposable state.
set -euo pipefail
binary=${1:-target/noltz}
[[ -x "$binary" ]] || { echo "Build the Mac binary first" >&2; exit 1; }
scratch=$(mktemp -d)
scratch=$(cd "$scratch" && pwd -P)
trap 'rm -rf "$scratch"' EXIT
export NOLTZ_DATA_DIR="$scratch/Support" NOLTZ_PREVIEW=1
mkdir -m 700 "$NOLTZ_DATA_DIR"
note="$scratch/Plan with spaces.md"
printf '# Garden\n## Watering\n' > "$note"
printf '# Schedule\n' > "$scratch/Right.md"
printf '# Appendix\n' > "$scratch/Behind.md"
src=$(cd "$(dirname "$0")/.." && pwd)
xcrun clang -framework AppKit -fobjc-arc -I"$src" "$src/tools/check_handoff.m" -o "$scratch/receiver"
"$scratch/receiver" "$NOLTZ_DATA_DIR" "$note" > "$scratch/ready" &
receiver=$!
for ((i=0;i<100;i++)); do
    if grep -q '^ready$' "$scratch/ready"; then break; fi
    if ! kill -0 "$receiver" 2>/dev/null; then wait "$receiver"; exit 1; fi
    sleep 0.04
done
grep -q '^ready$' "$scratch/ready"
"$binary" open "$note" --heading Watering
"$binary" diff "$note" --history
"$binary" layout --folder "$scratch" --left "$note" --right "$scratch/Right.md" --tab "$scratch/Behind.md"
wait "$receiver"
[[ ! -e "$NOLTZ_DATA_DIR/workspaces" ]]
echo "Cold queue, Finder delegate and queued open, review and layout requests from the built CLI passed."
