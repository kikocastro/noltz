# Open the exact draft

Keep your main notebook open. Click **Worktrees** or press ⌃⌘G. Select the repository if needed, then select a file. Typing filters names, paths and branches in the list. A text query handed to Worktrees also filters this list. It does not search the full contents of every checkout.

**Compare** opens [Changes](review.md) with the file here on the left and the draft on disk on the right. The worker reads both versions and the same five views are available. Esc returns to the draft. A dirty tab supplies the local version. **Open main** is a separate action. A draft can have no matching file in the main notebook. ⌘R refreshes a preview after the agent writes. Esc returns to the list or editor. No command in the reader merges, checks out or copies a file into main.

If a chat gives you a path, copy the absolute path and choose **Open copied path**. You can also use Finder’s **Open With** or the executable.

```sh
noltz open "/absolute/path/Projects/Garden/Garden plan.md" --heading "Watering"
```

An indexed note in the active vault opens in its editor. An external file opens in a separate read-only reader. Links and images resolve relative to the draft checkout. Only explicit handoffs enter the workspace’s recent drafts, up to 12. **Clear recent places and history** in ⌘P removes the list. A missing or replaced checkout must be reopened deliberately.

Git discovery runs locally on demand. It compares index and disk snapshots and reads the changes from the merge base with the local home checkout. Select Worktrees in Changes for one queue across checkouts. Overlap means a shared path in this repository. It does not predict merge conflicts. An unavailable base can leave committed files out of the list. Use the exact path in that case. The reader rejects binary files, symlink escapes, oversized notes above 2 MiB and extremely long line counts.

## Open a folder in two columns

Use `layout` to open a folder as its own workspace, including a folder inside an existing workspace. The left note gets keyboard focus. The right note stays visible with the optional `--tab` note behind it.

```sh
noltz layout --folder "/absolute/path/Garden" \
  --left "/absolute/path/Garden/Plan.md" \
  --right "/absolute/path/Garden/Field notes.md" \
  --tab "/absolute/path/Garden/Reference.md"
```

Use absolute paths to distinct, existing UTF-8 `.md` files under the folder. Symlinks and hidden notes are rejected. The workspace keeps its read-only setting. Running the command again reuses open notes and keeps unsaved text. Requested notes come first in each column. The sidebars close. Older tabs stay open under **+N** in each column. Click that count to reveal them. A dot flags unsaved edits. Extra panes fold into the two columns.

If Noltz is running, a successful command means the window received the request. Check the window for errors. Finish an active field edit or confirmation dialog first. Before changing workspaces, save outstanding edits and close Quick Capture, then repeat the command. Press ⌃⌘O and choose the previous workspace to return to its folder and tabs.

## Mac smoke test

Run `scripts/check-handoff-mac.sh target/noltz` after building. It checks the cold queue and delegate in a native test process, then verifies delivery from the actual executable to that process. The steps below cover the complete Mac app.

1. Run `scripts/preview-mac.sh`. It prints the app, private support directory and draft directory. Keep those paths together. All three are disposable.
2. Open **Start here** and press ⌘O. Type `index`. Check each project’s path and preview. Use ⌘Return to open one alongside the guide.
3. Open **Worktrees**. Check **Drip line.md** is new and **Garden plan.md** is committed. Read the latter, compare it and follow its new link in the draft. The main notebook should still be clean.
4. Use **Open With** on the exact draft file with the preview closed and again while it is running. Check there is one preview and the branch label matches. For a direct binary invocation, pass `NOLTZ_DATA_DIR` and `NOLTZ_PREVIEW=1` in the environment. Launch Services supplies those variables when starting the preview bundle.
5. In the preview use ⌘P to run Quick Capture. Confirm the Inbox path before saving. Quit with a pending capture and cancel. Check the draft remains. A separate live global shortcut test requires a build that registers the shortcut. The preview intentionally leaves it to the installed app.
6. Quit, reopen and check pins, history and handoffs. Run `git status --short` separately in each of the two test folders to inspect actual writes.
