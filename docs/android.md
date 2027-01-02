# Noltz for Android

Personal, offline build for Android 13 and later. The interface is in English. No account, server, sync or Play Store setup. The app has no Internet permission.

## Using it

- **New note** starts a Markdown file. The same action is available by holding the launcher icon. Sharing plain text or Markdown to Noltz opens an unsaved draft.
- **On this device** is app-private storage. **Save** commits the note. Editing creates a separate local checkpoint after 250 ms of inactivity. A restart restores a pending draft for review. The last keystrokes can be lost if the process dies first.
- **Open folder** opens a directory in local device storage using Android's folder picker. Noltz remembers the selected tree. New files can go into an existing folder. **Save** replaces an existing file in place, so a sync tool on the same folder sees the edit. A cloud or virtual provider is unsupported.
- The provider has no compare-and-swap. Before a save Noltz checks that the file still matches what was opened, writes the new bytes beside it, moves the old file aside as `Recovered <id>.md`, checks it again and only then puts the new one in its place. A change by another app refuses the save and offers **Save a copy**. An interrupted save leaves the `Recovered` note in the folder.
- **Folders** lists one folder at a time with a path above it. Tap the screen title for the whole folder tree, and an open note's title for its actions, including **Go to folder**. **⋮** beside a folder offers **Open** and **Delete folder**, which asks first, takes everything in it and offers **Undo**. In a device folder a copy stays in the hidden `.trash` folder. **Recent** lists every note below the current folder by date. Search stays inside the folder and offers **Search all folders**.
- **⋮** beside a note offers **Open**, **Rename…**, **Duplicate**, **Copy link**, **Copy path**, **Share text** and **Delete**. Delete asks first, moves the note into a hidden `.trash` folder in the same workspace and offers **Undo**. Rename does not rewrite links to the note. It says how many point there.
- The eye opens a read-only preview. Back returns to editing. Tap a task in a saved private note to stage its change, then review and save it. A repeated task can require manual editing.
- Search ignores accents and case. The current folder limits the results and sets the destination for new notes. Refresh to see changes by other apps. Unresolved links create nothing.
- The share icon offers text sharing and **Export .md file**. Export creates a new file in a chosen local folder and keeps the current workspace. **Uninstalling deletes private notes and drafts.** Export copies you want to keep first.

The editor shows Markdown source, including unsupported syntax. The preview lays tables out in columns. Drag a column's right border to resize it and double-tap the border to fit it again. Widths last until the app closes and the note's bytes stay as they are. On a narrow screen tables use smaller text and keep the first column in view. No embedded images, Git review, graph or desktop workspace sync. The reader falls back to source for large documents. Maximum 2 MiB per file, 20,000 notes, 4,096 folders, 24 path segments and 60,000 directory entries. The content index has a 128 MiB input budget. Text read from a device folder is also kept in the app's private storage, so a later start reads only files whose size or date changed. Opening a note always reads the file. That copy holds one folder at a time, stays out of Android backups and goes away with the app. Private notes are not copied. These limits and the copy are Android only: the Mac app reads the folder directly. Search lists up to 100 matches. The UI flags partial listings and incomplete content search.

The preview shows front matter as **Properties**: names and values, which you can fold. Links in them open. Tap a checkbox, a value or a name to change it, **×** to remove a list item, **+** to add one and **Add property** for a new one. A note without properties has **Add property…** in its title's actions. Each change is staged in the editor: review it and save. The Mac app writes the same bytes in place. Values that need the editor, and an unclosed or unreadable block, stay as text.

### Dataview queries

The reader and the preview answer `dataview` blocks over the open folder, as the Obsidian plugin does. Tap a note in the result to open it. A query waits until the folder is indexed and follows later changes.

- `TABLE` and `LIST`, with `WITHOUT ID` and `AS`. `FROM` takes folders, notes and tags, with `AND`, `OR`, `-` and parentheses. Then any number of `WHERE`, `SORT` and `LIMIT`.
- Properties, and `file.name`, `path`, `folder`, `link`, `size`, `tags`, `ctime`, `cday`, `mtime` and `mday`.
- `date`, `dur`, `dateformat`, `striptime`, `contains`, `lower`, `upper`, `length` and `default`.

Anything else, such as `TASK`, `GROUP BY`, `FLATTEN`, `key:: value` fields and DataviewJS, is unsupported. An unsupported query says why and shows its text rather than part of an answer. A result shows up to 500 rows.

**Creation dates differ from Obsidian on a computer.** Android's folder access has none. `file.ctime` and `file.cday` are the note's `created` property (also `created_at`, `date created` or `creation date`), or else the earliest change that Noltz has seen. So a note edited just before Noltz first read the folder can look new, until that change is older than the query asks for. Later edits don't move the date. Noltz keeps these dates with the text it stores for a device folder: opening another folder starts them over, and for private notes they last until the app closes.

## Build and update

Use the Blood version pinned in `workspace.blood`, the Android Studio JDK, SDK platform 37 and build tools 37.0.0. Use a matching LLVM 21 WebAssembly linker. On a Mac with Homebrew's `lld@21` installed, run from the repository root.

```sh
export PATH="$HOME/.blood/bin:$HOME/Library/Android/sdk/platform-tools:$PATH"
export BLOOD_WASM_LD="$(brew --prefix lld@21)/bin/wasm-ld"
scripts/check-android.sh
./android/build-local.sh
adb devices -l
adb -s "$DEVICE" install --user 0 -r android/app/build/outputs/apk/release/app-release.apk
```

Set `DEVICE` to the intended paired device shown by ADB. A wrapper that runs `zig wasm-ld "$@"` with Zig 0.16.0 also works for `BLOOD_WASM_LD`. Gradle rebuilds the module when the core, adapter, build script, workspace or dependency lock changes. It consumes `target/mobile/noltz.wasm` and the files under `mobile/`.

Android reads the Mac version through `scripts/version.sh`. The numeric Android code is `major * 1000000 + minor * 1000 + patch`. A patch update increases the code by one. For a personal build of the same version, use `adb install -r` with the same signing key.

The first release build creates a private local key in `~/.android/noltz/`. Keep its keystore and password together and out of Git. Updates to the installed package require the same key. The debug application has a different package ID and storage.

## Check installed revisions

Both signed packages record the Git commit returned by `scripts/revision.sh`. For a local update, compare the two values with the intended commit. A source archive without Git metadata reports `unknown`. Uncommitted changes add `-dirty`. Neither identifies a reproducible build.

```sh
plutil -extract NoltzRevision raw /Applications/Noltz.app/Contents/Info.plist
remote=$(adb -s "$DEVICE" shell pm path --user 0 com.kikocastro.noltz | sed -n 's/^package://p' | tr -d '\r')
adb -s "$DEVICE" pull "$remote" target/installed-noltz.apk
"$ANDROID_HOME/build-tools/37.0.0/aapt" dump xmltree target/installed-noltz.apk AndroidManifest.xml | grep -A1 'dev.noltz.revision'
git rev-parse HEAD
```

## Tests

Use Node 22.14 or newer. Run `blood check`, `blood lint`, `blood test` and `blood test --release` with the [pinned toolchain](blood.md). From the repository root, `scripts/check-android.sh` builds the debug and test packages and runs Android lint, JVM tests and JavaScript tests against the compiled module. To run the device tests, use the following in `android/`.

```sh
adb -s "$DEVICE" install --user 0 -r -t app/build/outputs/apk/debug/app-debug.apk
adb -s "$DEVICE" install --user 0 -r -t app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb -s "$DEVICE" shell am instrument --user 0 -w com.kikocastro.noltz.debug.test/com.kikocastro.noltz.SandboxRunner
```

Check the instrumentation summary. The runner gives each test disposable private storage. For manual picker tests, choose a throwaway folder containing synthetic Markdown. Check that saving an edit keeps the file's name and folder and leaves no other file behind, that a change made elsewhere while the note is open refuses the save, that **Save a copy** refuses an existing destination, and that an export leaves the active folder unchanged.

## Port boundaries

| Part | Responsibility |
|---|---|
| `core/snapshot.blood` | Read-only index over supplied paths and text. Shares the Mac query engine and link parser. Returns paths and line numbers. |
| `core/dataview.blood` | Reads a `dataview` block and answers it from a snapshot. The host supplies dates as local time and today's. |
| `portable/` | Freestanding Blood exports for snapshots, formatted text runs, sections and task edits. No filesystem, DOM or native calls. |
| `mobile/engine.js`, `worker.js`, `catalog.js` | Call the Wasm ABI off the input thread. A replacement listing gets a fresh worker. |
| `mobile/notebook.js`, `edit.js`, `store.js` | Scope reads, checkpoints and saves. Keep read text between starts. Map textarea selections to edits while retaining BOM and original line separators. |
| `mobile/screen.js`, `library.js`, `files.js`, `reader.js`, `queries.js`, `tables.js`, `toolbar.js` | Navigation, search, preview, touch actions and keyboard interaction. Note content becomes text nodes. |
| `mobile/android.js`, `android/` | Local WebView origin, lifecycle, IME insets, intents, directory grants, verified file publication and recovery. |

For a browser host, pass a different adapter to `start` in `mobile/main.js`. Implement `listen(callback)` and asynchronous `request(op, args)`. A listing identifies one workspace and its capabilities. Read replies carry an opaque version. Save must check that version or use exclusive creation for a null version. Drafts are scoped by workspace. Keep provider access, permissions and persistence in the adapter. A browser file adapter is still needed.
