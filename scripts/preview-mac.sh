#!/bin/bash
# Build an ad hoc preview with synthetic notes, its own state and a real linked checkout.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mkdir -p target
root=$(mktemp -d "${NOLTZ_PREVIEW_PARENT:-$PWD/target}/preview.XXXXXX")
app=${1:-"$root/Noltz Preview.app"}
[[ "$app" == /* && "$app" == *.app && ! -e "$app" ]] || { echo "Use a fresh absolute .app destination" >&2; exit 1; }
home="$root/Field notes"
draft="$root/Agent draft"
state="$root/Support"
mkdir -p "$state" "$home/Projects/Garden" "$home/Projects/Studio" "$home/Library" "$home/Inbox"
cat > "$home/Start here.md" <<'NOTE'
# Field notes

A notebook for two weekend projects. Everything here is yours to edit.

> [!tip] Try the worktree
> Click **Worktrees** in the sidebar. Open **Garden plan** on the branch `agent/weekend` and compare it with the version here. The draft stays in its own folder.

## Find your way back

- Open [[Garden plan#Watering|Watering]] to jump straight to a heading.
- Press **⌘O** and type `index`. Use the preview to pick the right project.
- Try **⌘Return** to open it beside this note.
- Search for `Saturday` with **⇧⌘F**. Open a match and press **⌘[** to return.

## This weekend

- [ ] Pick up the soil for [[Garden plan]]
- [ ] Test the mic in [[Studio plan]]
- [x] Save the [[Shopping list]]

Pin a note or folder with a right-click. **Home** remembers where you stopped.
NOTE
cat > "$home/Projects/Garden/Index.md" <<'NOTE'
# Garden

The south wall gets morning sun. Keep the raised beds close to the tap.

- [[Garden plan#Watering|Watering schedule]]
- [[Shopping list]]
- [[Planting calendar]]
NOTE
cat > "$home/Projects/Garden/Garden plan.md" <<'NOTE'
# Garden plan

The first bed is for herbs. Leave enough room to walk between the beds.

## Watering

Water by hand on Saturday mornings. Check the soil before adding more.

## Materials

- [ ] Two bags of compost
- [ ] Cedar planks
- [x] Rain barrel

See the [[Planting calendar]] and [[Shopping list]].
NOTE
cat > "$home/Projects/Studio/Index.md" <<'NOTE'
# Studio

A quiet corner for recording. Start with the [[Studio plan]], then check the [[Shopping list]].
NOTE
cat > "$home/Projects/Studio/Studio plan.md" <<'NOTE'
# Studio plan

Put the desk by the window. Keep the monitors off the wall.

## Sound check

On Saturday, record a minute of room tone before testing the microphone.

- [ ] Close the curtains
- [ ] Listen for desk vibrations
- [ ] Try the pop filter

See [[Shopping list]].
NOTE
cat > "$home/Library/Shopping list.md" <<'NOTE'
# Shopping list

| Project | Item | Quantity |
| --- | --- | --- |
| [[Garden plan]] | Compost | 2 bags |
| [[Studio plan]] | Pop filter | 1 |

Pick up the compost on Saturday.
NOTE
cat > "$home/Library/Planting calendar.md" <<'NOTE'
# Planting calendar

Start basil indoors in March. Move it outside after the last frost.

## Summer

Harvest in the morning. See [[Garden plan#Watering|Watering]].
NOTE
cat > "$home/Inbox/Ideas.md" <<'NOTE'
# Ideas

- Record the rain on the studio roof.
- Build a cedar shelf for the herbs.
NOTE
# No network, hooks, user identity or signing. The only history belongs to this fixture.
fixture_git() {
    GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 git -c core.hooksPath=/dev/null \
        -c user.name=Noltz -c user.email=preview@example.invalid -c commit.gpgsign=false "$@"
}
fixture_git init -q -b main "$home"
fixture_git -C "$home" add .
fixture_git -C "$home" commit -qm "Start the notebook"
fixture_git -C "$home" worktree add -q -b agent/weekend "$draft"
sed -i '' 's/Water by hand on Saturday mornings. Check the soil before adding more./Use the rain barrel on Saturday mornings. Check the soil two fingers deep.\
\
If it is dry, run the drip line for ten minutes. See [[Drip line]]./;s/- \[ \] Cedar planks/- [x] Cedar planks/' "$draft/Projects/Garden/Garden plan.md"
fixture_git -C "$draft" commit -qam "Use the rain barrel and test the drip line"
cat > "$draft/Projects/Garden/Drip line.md" <<'NOTE'
# Drip line

This note exists only in the agent checkout. The updated [[Garden plan]] is already committed there.

## Test

Run the line for ten minutes. Check the far end of each bed.
NOTE
python3 - "$home" "$state" <<'PY'
import json, pathlib, sys
home, support = sys.argv[1:]
lines = ["workspace Field notes", "format 2", "root "+json.dumps(home), "mode edit",
         'capture-route "Inbox"', 'capture-field "status: inbox"', "look system",
         'pin "Projects/Garden/"', 'pin "Library/Shopping list.md"',
         'visit 0 0 0 "Start here.md"',
         'visit 4 0 0 "Projects/Garden/Garden plan.md"', 'visit 4 0 0 "Projects/Studio/Studio plan.md"',
         'unfolded "Projects/"', 'unfolded "Projects/Garden/"',
         'saved-search {"query":"Saturday","folder":"","omit":true}',
         "cur 0"]
(pathlib.Path(support)/"workspaces").write_text("\n".join(lines)+"\n")
PY
env -u NOLTZ_SIGN_IDENTITY -u NOLTZ_NOTARY_PROFILE -u NOLTZ_NOTARY_KEY \
    -u NOLTZ_NOTARY_KEY_ID -u NOLTZ_NOTARY_ISSUER scripts/package-mac.sh
ditto target/Noltz.app "$app"
python3 - "$app/Contents/Info.plist" "$state" <<'PY'
import pathlib, plistlib, sys
p = pathlib.Path(sys.argv[1])
info = plistlib.loads(p.read_bytes())
info.update(CFBundleName="Noltz Preview", CFBundleDisplayName="Noltz Preview",
            CFBundleIdentifier="dev.noltz.preview",
            LSEnvironment={"NOLTZ_DATA_DIR":sys.argv[2],"NOLTZ_PREVIEW":"1"})
p.write_bytes(plistlib.dumps(info))
PY
codesign --force --options runtime --sign - "$app"
codesign --verify --strict --deep "$app"
printf 'Preview %s\nState %s\nDraft %s\n' "$app" "$state" "$draft"
if [[ ${NOLTZ_NO_LAUNCH:-0} != 1 ]]; then
    open -n --env "NOLTZ_DATA_DIR=$state" --env NOLTZ_PREVIEW=1 "$app"
fi
