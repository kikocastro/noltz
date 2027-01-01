# Capture, recovery and local state

## Quick Capture

Press ⌃⌥⌘N and type your thought. The first Return asks where to keep captures for this workspace. Enter a relative folder, for example `Inbox`, to create one Markdown note per capture. Leave the field blank for daily notes. Return shows the destination. Check the workspace and path before pressing Return to save.

Use ⌘, in the capture window to change the destination. Esc cancels a destination change. Esc with text in the window asks before discarding it. Switching workspaces waits until the capture is saved or discarded.

- The daily route respects the vault's existing daily settings. If the date or settings change while typing, Return shows the new destination first.
- Inbox filenames use local time. If another writer takes the name, the capture stays open with a new proposed filename.
- Inbox notes start with `created`, `audience: private` and `source: quick-capture`. The audience field is a label. **Anyone with access to the destination may read the note.** Pick a private folder if the content is private.
- Additional one-line frontmatter fields are optional. Quit Noltz before editing the local `workspaces` file. Put one JSON string per `capture-field` line in the relevant workspace, for example `capture-field "status: inbox"`. These fields apply to new inbox notes only.

## Recovery

Unsaved text, including an active property edit and a Quick Capture draft, goes into one local checkpoint per vault. Noltz coalesces updates over 250 ms and keeps no edit history. A crash can lose the most recent keystrokes. The checkpoint is limited to 64 MiB after JSON encoding. A write failure leaves the last successful record in place and shows a warning.

On reopening the vault, recovered notes wait for a decision. **Compare** shows changed lines from disk and the local buffer. **Keep both** writes a new note, verifies the copy and leaves the original alone. If the original disappeared, the tab follows the copy. Choosing the disk version discards local changes only when the file still matches the reviewed version.

Saving, taking the disk version or explicitly discarding all unsaved changes on quit clears resolved drafts. Quitting again never implies consent to discard. If Noltz cannot read a checkpoint it leaves it in place. Quit the app before moving a damaged record out of the support folder for manual recovery.

## Storage and porting

The default Mac support folder is `~/Library/Application Support/Noltz`. For an isolated preview, set `NOLTZ_DATA_DIR` to an absolute path for a dedicated support folder outside the vault. The override changes app state only. Use a disposable vault as well. The support directory uses mode 0700 and private files use 0600, including their unpublished temporary copies. Files are plain text. File permissions do not encrypt them.

`workspaces` accepts the legacy line format. Version 2 uses a `format 2` marker inside each workspace and JSON strings for paths. `capture-route ""` means daily notes. `capture-route "Inbox"` selects a folder. An absent route asks first. Changing to a new vault resets capture preferences. Recovery uses its own versioned JSON file per vault. Do not copy these files into shared notes.

The domain code does not invoke platform APIs. `core.capture` validates relative folders and formats notes. `core.vault` checks paths and coordinates file changes. The desktop event loop supplies the exclusive move operation and the local clock, runs recovery and chooses the support folder. A new platform should implement `core.vault.ExclusiveMove` with a native no-replace operation and test a competing destination writer. macOS uses `renamex_np` with `RENAME_EXCL`. The portable fallback uses exclusive publication for new destinations. Neither approach guarantees protection against an existing open file descriptor changing the source during a write.
