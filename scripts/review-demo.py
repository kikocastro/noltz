#!/usr/bin/env python3
"""Build a disposable review notebook. Never point this at your own notes.

    scripts/review-demo.py create target/review-demo
    # Open the preview with NOLTZ_DATA_DIR set to the absolute Support directory.
    scripts/review-demo.py check target/review-demo
    scripts/review-demo.py bench target/review-bench

create and bench require a new destination. check only reads the fixture.
"""
import argparse
from datetime import datetime, timedelta
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys

TITLE = "A night on the ferry.md"
CHECKOUTS = ("Atlas", "Signals", "Tides")
NOW = datetime.now()


def git(repo, *args, days=0, author="Luz"):
    # Whitelist the environment. Even GIT_DIR, hooks, templates, signing and
    # inherited author information must stay out of these synthetic repositories.
    date = (NOW - timedelta(days=days)).astimezone().isoformat(timespec="seconds")
    env = dict(PATH="/usr/bin:/bin", GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1",
               GIT_TERMINAL_PROMPT="0", GIT_ALLOW_PROTOCOL="", GIT_AUTHOR_DATE=date,
               GIT_COMMITTER_DATE=date, GIT_OPTIONAL_LOCKS="0")
    subprocess.run(["git", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false",
                    "-c", "gc.auto=0", "-c", "commit.gpgSign=false", "-c", f"user.name={author}",
                    "-c", f"user.email={author.lower()}@example.invalid", *args],
                   cwd=repo, env=env, check=True)


def init(repo):
    repo.mkdir()
    git(repo, "init", "--template=", "-q", "-b", "main")


def commit(repo, message, days=0, author="Luz"):
    git(repo, "add", "-A")
    git(repo, "commit", "-qm", message, days=days, author=author)


def write(repo, name, data):
    path = repo / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data.encode() if isinstance(data, str) else data)


FERRY = """# A night on the ferry

The last ferry leaves just before midnight. From the upper deck, the city looks like a strip of orange peel.

## Crossing the sound

We count seven lights between the piers. The eighth is a window in the keeper’s house.

> The engine goes quiet near the island. For a moment we can hear the rain.

## Field notes

- [ ] Record the bell at the east pier
- [x] Confirm the tide with the keeper
- Pack the recorder
  - Windshield
  - Two spare batteries

## On the chart

| Stop | Arrival | Sound |
| :--- | ---: | :--- |
| East pier | 23:40 | Bell |
| The narrows | 23:52 | Wake |
| Lantern island | 00:11 | Terns |

Take the [[East channel|blue route]] on the [night chart](charts/east.md).

> [!note] Last boat
> A blue lamp marks the return crossing.
"""

STAGED = (FERRY.replace("just before midnight", "at 23:40")
          .replace("orange peel", "tangerine peel")
          .replace("Crossing the sound", "Lights on the water")
          .replace("seven lights", "six lights").replace("eighth", "seventh")
          .replace("[ ] Record", "[x] Record"))

DISK = (STAGED.replace("hear the rain", "hear rain on the cabin roof")
        .replace("[x] Confirm", "[ ] Confirm").replace("Two spare", "Four spare")
        .replace("23:52", "23:55").replace("Terns", "Gulls")
        .replace("East channel|", "West channel|").replace("charts/east", "charts/west")
        .replace("[!note]", "[!tip]").replace("blue lamp", "white lamp"))

CHART = """---
edition: 2
status: draft
ports: [east, harbour]
public: false
---
# Soundings

## Recording kit

Keep the microphone dry. Pack a towel.

## Route

```mermaid
flowchart LR
    Pier --> Narrows
    Narrows --> Island
```

### Recorder settings

```python
def delay(distance):
    speed = 343
    return round(distance / speed, 1)
```

## Swatch

![[attachments/ink.gif|120]]

## Sources

- [[East channel]]
- [[Night watch]]
"""

TINY = """# The keeper’s notebook

The fog takes the far shore first. Then the tip of the breakwater disappears.
The last thing to go is the ladder at the end of the pier.

## Typography

Be here before the bell.

Meet me at the quay.

## In the margin

Café, pão de queijo e um mapa.
O mar ficou calmo.
水面に月。 🌒
"""

GUIDE = """# Atlas of night crossings

A notebook for a radio piece about the last boat home. All the places, recordings and people here are fictional.

## Start with the crossing

Open [[A night on the ferry]]. Compare the staged edit with the copy on disk. Check where the blue route now points. The earlier title was *Crossings*.

## Read the fine print

- [[Soundings]] moves the kit list and revises the route diagram, recording settings and properties.
- [[The keeper’s notebook]] has a rewrapped paragraph, a new line break and an invisible character. Compare the source.
- [[Print/A night on the ferry|The print proof]] lives in its own repository. Same name, different story.

## Two crews, one passage

The sound crew on `agent/signals` annotated 28 recordings. The chart crew on `agent/tides` took a different route. Both edited the crossing. Look for their work under **Worktrees**.
"""


def take(i, annotated=False):
    place = ["East pier", "The narrows", "Lantern island", "West channel"][i % 4]
    sound = ["a gull", "the anchor chain", "ripples", "footsteps", "a bell", "the wind", "rain"][i % 7]
    duration = 14 + i * 7 % 89
    level = "approved" if annotated else "unrated"
    note = f"Keep the first {duration // 2} seconds. Cut before the horn." if annotated else "Awaiting a listen."
    return f"""---
take: {i}
status: {level}
---
# Take {i:02} · {place}

At {duration} seconds, {sound} is audible over the motor.

## Edit

{note}

Part of [[A night on the ferry]].
"""


def history(atlas):
    init(atlas)
    write(atlas, ".gitignore", "/Print/\n")
    write(atlas, "Crossings.md", FERRY.replace("upper deck", "engine room")
          .replace("A blue lamp marks the return crossing.", "Wait by the red marker."))
    write(atlas, "Soundings.md", CHART)
    write(atlas, "The keeper’s notebook.md", TINY)
    write(atlas, "Night watch.md", "# Night watch\n\nThe red marker was retired in August.\n")
    write(atlas, "Harbour log.md", "# Harbour log\n\nThe keeper turned the lamp on at 23:19.\n")
    write(atlas, "charts/east.md", "# Night chart · east\n\nTake the first channel.\n")
    write(atlas, "charts/west.md", "# Night chart · west\n\nTake the second channel.\n")
    # Two palette entries and one pixel. A change to this binary stays off the text path.
    write(atlas, "attachments/ink.gif", bytes.fromhex(
        "47494638396101000100800000" "223C58FFFFFF" "2C00000000010001000002024401003B"))
    commit(atlas, "Write down the keeper’s account", 12)

    (atlas / "Crossings.md").rename(atlas / TITLE)
    commit(atlas, "Give the radio piece its title", 6)
    write(atlas, TITLE, FERRY.replace("A blue lamp marks the return crossing.", "Wait by the red marker."))
    for i in range(1, 29):
        write(atlas, f"Recordings/Take {i:02}.md", take(i))
    commit(atlas, "Move to the top deck and catalogue the recordings", 3, "Sora")

    write(atlas, "East channel.md", "# East channel\n\nMarked by a pair of white buoys.\n")
    write(atlas, "West channel.md", "# West channel\n\nMarked by a pair of blue buoys.\n")
    commit(atlas, "Name the two channels in the glossary", 1, "Pip")
    git(atlas, "branch", "agent/glossary")
    write(atlas, TITLE, FERRY)
    write(atlas, "Old timetable.md", "# Old timetable\n\nLast departure at 23:50.\n")
    commit(atlas, "Replace the red marker with a blue lamp", 1)


def crews(root):
    atlas, signals, tides = (root / name for name in CHECKOUTS)
    git(atlas, "worktree", "add", "-qb", "agent/signals", str(signals))
    git(atlas, "worktree", "add", "-qb", "agent/tides", str(tides))
    for i in range(1, 29):
        write(signals, f"Recordings/Take {i:02}.md", take(i, True))
    write(signals, TITLE, FERRY.replace("seven lights", "five bells"))
    write(signals, "Mix notes.md", "# Mix notes\n\nOpen with [[Take 03]]. Close with [[Take 12]].\n")
    commit(signals, "Choose cues for the night crossing", author="Sora")
    write(signals, "Mix notes.md", "# Mix notes\n\nOpen with [[Take 03]]. Close with [[Take 19]].\n")

    write(tides, TITLE, FERRY.replace("seven lights", "nine lights").replace("eighth", "tenth"))
    commit(tides, "Count both lights on the outer breakwater", author="Pip")
    write(tides, "Tide clock.md", "# Tide clock\n\nHigh water at 00:15. Check against [[Take 01]].\n")

    # Diverge from both crews so comparing tips and comparing from a merge base differ.
    (atlas / "Old timetable.md").unlink()
    write(atlas, "Start here.md", GUIDE)
    write(atlas, TITLE, FERRY.replace("just before midnight", "ten minutes before midnight"))
    commit(atlas, "Retire last season’s timetable and add the guide")


def working_tree(atlas):
    write(atlas, TITLE, STAGED)
    (atlas / "Harbour log.md").rename(atlas / "Keeper’s log.md")
    git(atlas, "add", "-A")
    write(atlas, TITLE, DISK)
    (atlas / "Night watch.md").unlink()
    write(atlas, "Inbox/Cafe\u0301 & chá [1].md", "# Chá ou café?\n\nCafé até as onze. Chá na volta.\n")
    kit = "## Recording kit\n\nKeep the microphone dry. Pack a towel.\n\n"
    write(atlas, "Soundings.md", CHART.replace(kit, "").replace("## Sources", kit + "## Sources")
          .replace("edition: 2", "edition: 3").replace("status: draft", "status: mixing")
          .replace("ports: [east", "ports: [west").replace("Narrows --> Island", "Narrows --> Cove --> Island")
          .replace("speed = 343", "speed = 340").replace("ink.gif", "sea.gif"))
    write(atlas, "attachments/sea.gif", bytes.fromhex(
        "47494638396101000100800000" "238885FFFFFF" "2C00000000010001000002024401003B"))
    write(atlas, "The keeper’s notebook.md", TINY.replace("shore first. Then", "shore first.\nThen")
          .replace("disappears.\nThe", "disappears. The").replace("before", "**before**")
          .replace("the quay.", "the\u00a0quay!").replace("mapa.\n", "mapa.  \n")
          .replace("calmo", "cal\u200bmo").replace("🌒", "🌓").rstrip("\n"))
    write(atlas, "tools/cues.py", "def cue(seconds):\n    return round(seconds * 48_000)\n")
    write(atlas, "generated/cues.json", '{"rate": 48000, "channels": 2}\n')

    proof = atlas / "Print"
    init(proof)
    write(proof, TITLE, "# A night on the ferry\n\nCover proof. Use a single ink.\n")
    commit(proof, "Set the cover in one colour", 1, "Pip")
    write(proof, TITLE, "# A night on the ferry\n\nCover proof. Use two inks.\n")
    write(proof, "Spec.md", "# Print run\n\nTwelve proofs on uncoated stock.\n")


def snapshot(root):
    """Include every .git directory, linked .git file, index, object, ref and untracked file."""
    entries = {}
    for name in CHECKOUTS:
        checkout = root / name
        if checkout.is_symlink() or not checkout.is_dir():
            sys.exit(f"Missing or replaced checkout {name}")
        for path in [checkout, *checkout.rglob("*")]:
            meta = path.lstat()
            if stat.S_ISREG(meta.st_mode):
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
            elif stat.S_ISDIR(meta.st_mode):
                digest = None
            else:
                sys.exit(f"Unexpected file type at {str(path)!r}")
            entries[str(path.relative_to(root))] = [meta.st_ino, meta.st_mode, meta.st_mtime_ns, digest]
    return entries


def create(root):
    root.mkdir(parents=True)
    atlas = root / "Atlas"
    history(atlas)
    crews(root)
    working_tree(atlas)
    session = ["workspace Night crossings", "format 2", "root " + json.dumps(str(atlas)),
               "mode read-only", "look system", 'unfolded "Print/"', 'pin "Soundings.md"',
               f'pin "{TITLE}"', 'pin "Recordings/"', f'tab "{TITLE}"', 'at 0 0 front',
               'tab "Start here.md"', 'at 0 0', 'cur 0']
    write(root, "Support/workspaces", "\n".join(session) + "\n")
    write(root, "baseline.json", json.dumps(snapshot(root), sort_keys=True))
    for name in (*CHECKOUTS, "Support"):
        print(root / name)


def check(root):
    before = json.loads((root / "baseline.json").read_bytes())
    after = snapshot(root)
    changed = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
    if changed:
        for path in sorted(changed)[:20]:
            print(repr(path), file=sys.stderr)
        sys.exit(f"{len(changed)} changed entries")
    print(f"Unchanged across {len(after)} entries, including Git metadata")


def bench(root):
    root.mkdir(parents=True)
    generator = Path(__file__).resolve().parents[1] / "tools/gen_vault.py"
    subprocess.run([sys.executable, str(generator), str(root)], check=True)
    git(root, "init", "--template=", "-q", "-b", "main")
    paths = [f"Logbook/Pier {i:03}/Index.md" for i in range(500)]
    for i, path in enumerate(paths):
        write(root, path, take(i))
    lines = [f"### Minute {i}\n\nTake {i}. A bell at the pier.\n\n" for i in range(5000)]
    write(root, "Crossing.md", "".join(lines))
    commit(root, "Index the original logbook", 1)
    for i, path in enumerate(paths):
        write(root, path, take(i, True))
    for i in range(0, len(lines), 50):
        lines[i] = lines[i].replace("A bell", "An echo")
    write(root, "Crossing.md", "".join(lines))
    print("4,501 notes including 501 modified files and a 20,000-line crossing")


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("action", choices=["create", "check", "bench"])
    parser.add_argument("root", type=Path)
    args = parser.parse_args()
    if args.action != "check" and (args.root.is_symlink() or args.root.exists()):
        parser.error("Choose a fresh destination")
    {"create": create, "check": check, "bench": bench}[args.action](args.root.resolve())
