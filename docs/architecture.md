# Architecture

| Package | Namespaces | Holds | Must not |
|---|---|---|---|
| `core` | `core.catalog`, `core.checkouts`, `core.capture`, `core.md`, `core.rich`, `core.buffer`, `core.link`, `core.vault`, `core.daily`, `core.props`, `core.outline`, `core.sections`, `core.table`, `core.blocks`, `core.mindmap`, `core.tasks`, `core.dataview`, `core.graph`, `core.git`, `core.review_git`, `core.review` | Markdown, editing, tables, notes, links, search, properties, headings, daily notes, templates, mind maps, tasks and queries over them, the graph of links, what Git says of a folder | depend on `ui`, or any OS other than through `std.sys` |
| `app` | `app` | window, drawing, input, themes, commands | parse Markdown or touch note files directly |

[Android](android.md) compiles `core` and the `portable` adapter to freestanding WebAssembly. A worker owns one in-memory `core.vault.Snapshot` per listing. The same worker and touch UI can be embedded in a web host. Only `mobile/main.js` selects a host. The Kotlin adapter owns Android permissions, file publication, recovery and system events.

## Platform boundaries

| Responsibility | Shared code | Adapter on this Mac |
|---|---|---|
| Markdown and navigation targets | `core.sections`, `core.vault` and `core.catalog` resolve sections, links, folder membership and file identity | `app/navigation.blood` coordinates tabs. `app/home.blood` renders places and paths |
| Scoped search | `core/discovery.blood` builds excerpts and previews in memory | `app/discovery.blood` manages queries. `app/discovery_draw.blood` handles layout and keyboard input |
| Git worktrees | `core.git` and `core.checkouts` interpret repository facts, paths and differences | `app/git_worktrees.blood` starts Git on the existing worker. `app/mac/open_mac.m` receives exact paths |
| Persistence | `core/vault_index.blood` maintains indexes. `core/vault_storage.blood` implements filesystem operations. `core.capture` validates routes | `ExclusiveOnMac` supplies exclusive rename. `app/private_store.blood` and `app/recovery.blood` manage local state |

A new host supplies filesystem, process, clock, window, text, menu and event services. Keep paths and heading names as data at the boundary. Resolve a path within a checkout before following links. Rebuild numeric result IDs after an index change. The desktop renderer, shortcuts, macOS integration and native tests are specific to this app. The Android app has its own integration tests. A browser file adapter remains future work.

See [Review](review.md), [Worktrees](worktrees.md), [Search](search.md) and [Capture and recovery](persistence.md).

## Rules

1. **Never lose a note.** Saves are atomic. A save refuses if the file changed on disk since it was read. A file that may hold what another program wrote is removed only after its bytes were compared.
2. **Text is UTF-8.** Offsets are byte offsets on character boundaries. The caret moves by grapheme cluster.
3. **Keystrokes do no work proportional to the vault or the whole document**, apart from cheap per-line bookkeeping.
4. **No other note is written without showing it first.** Rename and move make a `MovePlan`; the app lists it before applying it. Ticking a task in a list is allowed without that: the person sees the exact line that changes, only that line does, and it can be undone.
5. Every public function in `core` has tests in a sibling `*_tests.blood`.

## How the app fits together

| File | Holds |
|---|---|
| `state.blood` | `State`, everything the window shows, and `Msg`, everything that can change it |
| `update.blood` | Dispatches messages, applies edits, coordinates saves and settles layout |
| `navigation.blood`, `places.blood` | Open tabs, navigation history, pins and recent positions |
| `panels.blood`, `follow.blood` | Picker actions, link insertion and opening links |
| `review.blood`, `review_actions.blood`, `review_store.blood` | Comparison scope, queue, reader actions, local progress and feedback |
| `review_worker.blood`, `review_git*.blood` | Worker messages, acquisition and checkout guards |
| `review_page.blood`, `review_layout.blood`, `review_draw.blood` | Read-only projections, aligned scrolling and drawing |
| `drafts.blood`, `draft_draw.blood` | Separate reader for worktree and external documents |
| `fields.blood` | Properties as fields: which value has the keyboard, and putting it in the note |
| `paste.blood` | What a paste or a drop puts in the note: a link, saved images, cells of a table or plain text |
| `menu.blood` | The `/` menu: one table of what it offers, when it opens, what picking does |
| `toolbar.blood` | The toolbar over selected text and the link box: when and where they show, what they change |
| `context.blood` | The menus of the right mouse button: one table of what they offer, what can be picked now, what picking does; showing a note in the file list |
| `outline.blood` | The outline panel: which headings it lists and which one it starts on |
| `contents.blood` | The panel beside the page and its two tabs: the table of contents, kept current, marked and collapsed; the frame around the backlinks |
| `panes.blood` | Columns of panes and the tabs in each; which tabs to save and restore |
| `layout.blood` | Lines to measured, wrapped rows. Lays out only lines near the screen |
| `grid.blood` | Tables as cells: column widths, the words in each cell, the caret, clicks and selections in them |
| `tables.blood` | Editing tables: which cells the selection means, what keys, typing and commands do there |
| `handles.blood` | The grips beside rows, columns and blocks: where they are, when they show, what a click on one does |
| `picked.blood` | Whole blocks selected: what Escape, keys and commands do then, and putting a change of blocks in the note |
| `carry.blood` | The handle of a block, its clicks, and dragging: where the blocks would land, the room others make, painting them under the mouse |
| `callouts.blood` | Callouts as coloured boxes: their icons, names, room and painting |
| `blocks.blood` | What is behind blocks of several lines: code panels, table frames, quote bars |
| `folds.blood` | Folded sections and list items: what they hide, how the caret and edits treat them, remembering them |
| `code.blood` | Colours for the fenced code on screen, over rows already laid out |
| `pictures.blood` | Images: sizes from file headers, decoding on another thread, textures under a byte budget |
| `slide.blood` | The movement when a fold opens or closes, and when blocks trade places |
| `embeds.blood` | Notes shown inside a page: asking for them, building, cutting, clicks and painting |
| `rich.blood` | Editing with Markdown out of sight: where the caret can be, what typing, deleting and styles do there, the language of code |
| `reading.blood` | Read mode: turning it on and off for a tab, what keys do then, which commands it stops |
| `drawings.blood` | Fenced blocks that show a drawing instead of their source: when, how high, clicks, the larger view and copying |
| `diagrams.blood` | The drawings of `mermaid` blocks: measuring, colours, reasons and painting |
| `mindmap.blood` | Mind maps: finding the state of each block, reading the notes, the camera, clicks, sizing, and writing keys back |
| `tasks.blood` | What the character in a task's box means, from the settings of the Tasks plugin, and how each kind of status looks |
| `tasks_list.blood` | The list that a `tasks` block shows: asking for it, making it, clicks, painting, and ticking a task in its own note |
| `mindmap_draw.blood` | Painting a mind map and the list of a card's links, and what the mouse does on it |
| `causalmap_draw.blood` | What is a causal map's own: arrows, variables, loops in the panel, and what stands out |
| `mindmap_rail.blood` | The panel of a mind map: search, filters, saved views |
| `mindmap_keys.blood` | The keyboard on a mind map in the whole window |
| `graph.blood` | The graph of links in the whole window: which notes it shows, the camera, the mouse and the keyboard |
| `graph_draw.blood` | Painting the graph and choosing which notes get their name |
| `type.blood` | `Ruler`, a cache of text widths |
| `fonts.blood` | The font of the page: sans, serif or mono, and the faces of macOS behind each |
| `draw.blood` | Paints `State`. Never measures and never touches files |
| `commands.blood` | One table behind the shortcuts, the palette and the ⌘/ sheet |
| `palette.blood` | ⌘P: which commands it offers and in what order, and the recent ones |
| `chords.blood` | Keys typed as text, such as `cmd shift f`, and the commands that have them |
| `sheet.blood` | The ⌘/ sheet: every shortcut at a glance, and what a search in it lists |
| `lists.blood` | The keyboard outside the page: the lists beside it, going back one step, which note a command is about, and where the keyboard goes when something closes |
| `tips.blood` | The name and shortcut of the button under the mouse |
| `undo.blood` | Undo for the last rename, move, delete or tick in a list |
| `capture.blood` | The shortcut that works in every app, its small window, and adding the line to today's note |
| `mac.blood`, `mac/` | The macOS calls the toolkit lacks: a title bar's double-click, whether the system is dark or asks for less motion, whether a folder is on a local disk, loading the system's symbols and the GPU early, two fingers moving apart, and files dropped on the window |
| `git.blood` | Which repositories are on screen, when to ask Git about them, and asking it on another thread |
| `watcher.blood` | Decides when to reread the folder, from file events or by polling |
| `workspaces.blood` | The list of workspaces and its file, going from one to another, and the panels to switch, make, rename, duplicate, delete and find one |
| `subtree.blood` | The file list with one folder as its top, and the path over it that leads back |
| `session.blood` | How one workspace was left, as text: folder, tabs, panes, carets, scroll, folds, whether properties start open, the file list and the folder on top of it, the side panel, chosen theme, text size, page width, font and whether Markdown shows |

The toolkit draws the first frame before it shows the window, so whatever that frame loads delays the window. The first system symbol a process uses takes about 30 ms to load, so `main` starts that on another thread before it reads the folder. The first use of the GPU takes a few ms more, and starts there too. The shaders can't be: the toolkit builds them itself, on the main thread. macOS keeps them built, so that costs about 1 ms, except in the first launch after an install or a macOS update, where it takes over 100 ms.

Each turn runs `update`, then `State.settle` (autosave, layout, caret and selection), then `draw`. Every tab of every pane is in `State.docs`, and a note is open in one tab at most. `cur` is the tab with the keyboard; `settle` lays out the front tab of each pane. Each page is one node with painted marks, plus one node per image, so a frame costs what is visible.

An image's size is read from its header when its line is first laid out, so the line has its final height before the pixels exist. `Layout` lists the image targets it meets in `unknown`; `settle` looks them up in the vault and lays those lines out again. One thread decodes what is on screen, scaled to the page, and the main loop moves the result into textures. `settle` also lays out a little above the page and keeps what is on screen still when lines there change height.

**Embedded notes.** `![[Note]]` becomes an `Embed` on its `LineBox`: a copy of the text it shows, with a `Layout` of its own, painted by the same functions as the page. Like images, `Layout` lists what it is missing in `wanted` and `settle` builds it, from the note's tab if it is open and else from the text `core.vault` keeps in memory, so no file is read. `State.stir` counts up when an edit or the list of notes may matter to an embed; once edits have rested for 200 ms, `check_embeds` compares what each embed was built from (`Origin`) and marks the ones that differ. A change on disk marks them all. A marked embed keeps its old text and height until the new one replaces it, and `settle` then puts the caret's line, or the first line that starts on screen, back where it was. An embed that contains the line it is on, directly or through others, shows a message instead; embeds go three deep, at most 30 inside one, and each is cut at 30 rows or 20 kB. Nothing in `embeds.blood` can write: a click only opens the note.

**Drawings.** A closed fenced block whose language has a `Drawer` shows a drawing. The three loops that scan lines pass each one to a `Framer`, which finds the blocks (`Layout.framed`), and every line of a block has a `Role`. With the caret elsewhere, the opening fence is `Shown`, as high as the drawing, and the rest are `Hidden`, without height but with their numbers. With the caret or the selection inside, or if the text can't be drawn, the lines are `Source` and the closing fence, the `Foot`, makes room below itself for the drawing or the reason.

The `Drawing` is kept on the box of the opening fence, so it moves with the block. `Layout.renew` makes it when a line of the block is laid out, which only happens near the screen, and makes it again only if its `Brief` (text, width, text size, theme) differs. It is made at once, on the main thread, so its height is known before the first frame, and a drawer must be quick or refuse: Mermaid stops at 200 boxes, 400 lines and 20 kB, which take up to about 2.5 ms. Blocks over 1.5 kB wait for a pause in typing. When the text can't be drawn, the last good drawing stays for as long as the caret is inside. When a block opens or closes, `settle` puts the caret's line, or the first line that starts on screen, back where it was. Drawings in embedded notes work the same, except that a click opens the note.

To draw another language, add a variant to `Drawer` and `Art` and answer the `match`es under "The kinds" in `drawings.blood`:

| Function | Answers |
|---|---|
| `drawer_of` | which language of a fence it draws |
| `make_art` | a `Brief` turned into an `Art`, or why not (`Undrawn`) |
| `Art.extent` | its size beside text of a given size; the page shrinks it to fit |
| `paint_art` | paints it into the open box, skipping what is out of view |
| `Art.svg`, `Art.name` | the copy as SVG, and its name for VoiceOver |

Clicks on a drawing go to `State.press_drawing`, which has the point in the drawing; one that reacts to clicks takes them there, before the larger view opens. What it remembers between frames, such as a branch that is closed, must not be in the `Art`, which is replaced at every change. The larger view (`Viewer`) holds a copy of the art and covers the window. It pans but does not zoom. Its buttons are the table `BAR`, and `Viewer.mark` is the one ⇥ went to. The right-click menu of a drawing is `Menu.Drawing` in `context.blood`; a row that suits only some drawers needs an arm in `State.can`. An image is copied by painting the art in a window that is never shown.

**Changes by other apps.** `Watcher.turn` coalesces absolute paths. `Vault.refresh_paths` stages up to 64 existing indexed files totalling at most 8 MiB. It compares actual text even on a coarse clock. Unknown paths, membership changes, overflow, wake and periodic repair use a full walk. That walk compares identity, size, change time and modification time. A failed stage leaves the index intact until the full scan succeeds. `Watcher.last_refresh_ns` measures the refresh. Save checks remain independent of notifications.

**Properties.** `Layout.props` holds what the front matter says, read again only when an edit touches those lines. A line that is understood is laid out as `Spot`s, places to click; anything else shows its text as before, and so does the line with the caret. The value being edited is `State.field`: a text field of the toolkit over the page, with text of its own. The note does not change until the field is left, and then by one `Buffer.splice`, so it is one step to undo and `Buffer.locked` stops it. `update` leaves the field before any message that is not for it, so switching tabs, quitting or read-only mode can't lose what was typed; a change on disk meanwhile is a conflict, as with any unsaved edit.

**Folded properties.** `State.props_open` decides for each tab. `State.show_props` is how properties start in all notes (⌃⌘P), a setting of the workspace like the font. `Doc.props` is what someone chose in one note (⇧⌘P or a click on the header), also if that is the same as the setting now. It is kept with the folds of the note, in `NoteFolds`, so it goes the same way when a tab closes, a note is renamed or comes back from the Trash, and a workspace is switched or duplicated; a new workspace starts without. As with folds, 300 closed notes are remembered. `Doc.peek` opens properties for now, when a search, a field or a new property leads there; it is not saved, and ends with the tab or the next choice.

**Pasting and dropping.** `State.paste` looks at the clipboard in this order: image files, then an image, then text. Text wins over an image unless it is only a web address, because office apps add a picture of the text they copy. The image is saved first and the note changes after, by one `Buffer.paste`, so a failure leaves the note alone. The toolkit reads files and images from the clipboard, but only reserves a name for file drops (`CAP_FILE_DROP`), so `mac/drop_mac.m` adds the drag methods to the window's delegate. The main loop moves a drop into `State.dropped`, and the next tick puts it in. A paste or drop that would change folded lines unfolds them and stops, before any image is written. Several images in a quote or callout each get a line with its marks. Tests set `State.held_text`, so none touches the real clipboard.

`Vault.add_picture` writes a hidden `.noltz-*.part` and publishes it with a hard link, or by exclusive creation where there are none, so it never replaces a file. It refuses an `attachments` folder that is a symbolic link. A crash can leave the hidden file behind; it is only a copy, so it is not listed.

**Where the keyboard is.** One thing has it: a menu, the field of a panel, a field on the page, a list beside the page (`State.beside`) or the page. Whatever closes sets `want_page`; at the end of `update`, `State.rest_keys` gives the keyboard to `rest_id`: the list, else the page, else the file list or the empty pane, where typing opens ⌘O. Never focus the page directly. A message that may leave the keyboard in a list is in `Msg.keeps_beside`; anything else ends it.

**Panels** open one another. `update` notes where each came from in `State.steps`, and Escape (`.Dismiss`) brings that back as it was; a click beside the card closes all (`.ClosePanel`). A panel hides the shortcuts declared behind it, so those that should work there are in `Cmd.in_panels`.

**Git.** Noltz reads source repositories in place. `State.want_git` queues the folders on screen and those around the note in use, one thread asks (`ask_all`), and `GitShelf.finish` takes in the answer, as with images. A folder is a repository if it has `.git`, which is a file in a worktree; the vault itself may also lie inside one. The sidebar, Worktrees and review share a local runner and raw file comparison. Read the index and committed objects with Git, then compare disk bytes in Blood. Even a read through status or diff-files can start a configured clean filter. The runner disables optional locks, hooks, fsmonitor, lazy fetching, protocols and object replacement, uses literal paths and bounds time and output. `find_git` leaves out `/usr/bin/git`: without the developer tools it opens a window that offers to install them. If Git is missing, fails or takes over 5 s, nothing is shown, rather than a branch that may be wrong. The watcher skips hidden folders, so no event tells of a commit or another branch: the repository of the note in use is asked every 5 s, others in sight every 60 s, and all of them when files change or the window comes to the front. Behind other windows only folders not seen before are asked about. A slow repository is asked less often.

### Reading revisions

`core.review_git` parses NUL-delimited records. `app.review_git` resolves local tips and merge bases, confirms reciprocal worktree registration and identifies a checkout by canonical path and directory identities. A list item has both a location and a version. The latter includes the inspected snapshots. Recheck mutable inputs before and after a read. A changed checkout invalidates the displayed comparison. Refresh to discover changes elsewhere.

The former worktree comparison allocated a line-pair matrix. `core/review_text.blood` trims common ends, anchors on unique lines in order and runs bounded Myers searches in gaps. A histogram could find additional repeated anchors but risks matching unrelated boilerplate. An exhausted budget leaves a visible replacement. Token comparison uses grapheme boundaries. `core/review.blood` scans each document separately with `core.md`. It matches compatible blocks and flags exact section moves, task state and changed destinations. Ambiguous changes retain both source lines.

`review_worker` owns one current comparison. Each new selection replaces the pending request. Only the matching generation can update an active reader. In-flight Git calls run to completion or timeout. Changing display mode reuses aligned rows. The worker builds locked buffers and layouts. The window measures visible text and aligns split rows to the taller side. Anchoring to aligned rows preserves selected changes across wrapping and folds. The review view has no path to save, run a query or edit a task.

`reviews.json` lives under private application support. An explicit mark uses both location and version. Keep one resume position, per-branch checkpoints and local comments with excerpts. A changed storage file stops saves, and a damaged file is backed up before recovery. The Mac adapter forwards a versioned request to the same support directory's window. Neither the parser nor the comparison engine depends on AppKit.

**Folder grouping.** Sort the filtered file list by canonical checkout root and exact relative parent, using the original ordinal to break ties. Store group start and size alongside each visible file. Navigation and scroll use the same height budget for headers and rows. The leading group repeats its header when clipped. A group change reselects the same file by its stable identifier.

**Workspace visits.** The branch picker runs on the review worker. A comparison only reads local objects. An explicit, confirmed visit rechecks checkout and revision before and after acquisition. A worktree visit opens the registered folder. A branch visit bundles a single local ref into a fresh private repository and creates an independent checkout with no remote. Only a fresh directory can receive Git writes. The worker opens the vault and hands it to the workspace switcher. A stale generation, pending edit or unfinished capture keeps the original window in place.

**Split.** Project both sides independently, padding missing rows and retaining a common row index. Rendered Split preserves full document context. Only Mermaid can replace its source in a historical projection. Each column has a clipped drawing surface. Measure the same row range on both sides, apply syntax colouring, then use the larger line height. Both pages share one scroll offset. Split source makes all delimiters and fenced content visible.

The editor tree keeps a per-workspace focused folder and width. A folder result in Quick Open reuses the existing folder focus action. Page context menus resolve the document from the clicked pane, including in read-only mode.


**Workspaces.** `State.spaces.list` has them all, the one in use first and the rest by when they were last used. Each is a name and a `Session`, which is only current after `keep_space`. `go_to_space` saves every note and stays if one can't be saved, or if the small window for today's note holds a line; opens the other folder, and stays if it is missing; and then `enter` builds a new `State`. It names the few fields that belong to the window or the Mac and are carried over, so whatever is not named there starts empty: undo of files, menus, drops, images being decoded (`Gallery.emptied` starts a new epoch). Ids go on counting, so none means something else afterwards, and the watcher sees by itself that the folder changed. Never replace the folder of a `State` in another way.

A folder is read-only if any workspace has it on for that folder or one around it (`Spaces.locks`), however its path is spelled. ⌥⌘R only turns it off for the workspace in use, so going away and back turns it on again while another still has it.

The file is `workspaces`, beside the `session` file of before: a `workspace NAME` line, then the lines of its `Session`. If it is not there, `session` is read and becomes the first workspace; it is never written, so an older Noltz still finds it. A damaged file is copied to `workspaces.damaged`, and what can be read is used. It is written at once when the list or read-only mode changes, and on quitting. To remember one more thing, see the top of `session.blood`. `SavedTab.view` is a line and where it was on the page, not a distance from the top, because lines out of sight only have a guessed height; `Doc.back_at` holds it until the page is laid out.

**What a command is about.** `.Run` goes through `State.run_at` with `State.chosen`, the note or folder picked in a list or panel. A command about notes has an arm in `Cmd.on_notes` and does what the note's menu does; others run as they are. The palette keeps what was picked in `State.on_note`. To find a command by other words, add them to `Entry.also`; a new name for a key goes in `KEY_WORDS`. The ⌘/ sheet searches with the same `find_commands`, but leaves none out.

**Names on hover.** `tip`, `tip_cmd` or `on_press_named` after a node. They take mouse moves, so not on what paints by the mouse of the page behind it.

**Menu, toolbar and link box.** `MENU` and `TOOLS` are tables: a new row needs an entry and, if it does something new, one arm. The menu shares `State.complete`, the list beside the caret, with `[[`; `State.slash` is the `/` it belongs to, set only when one is typed. `settle` places the toolbar from the rectangles of the selection and reads which tools are lit once per selection or edit (`State.bar`). A press on either gives the keyboard back to the page (`want_page`). The link box has text fields of its own, so it has the keyboard; the note changes only on Return, by one `Buffer.splice`, and only if its line still reads as when the box opened. Any message that is not its own closes it. All of them ask `fold_stops_cmd`, `fold_stops_msg` or `fold_stops_selection` before an edit.

**Hidden Markdown.** `core.rich` knows which bytes of a line show. `area` says what part of a line can be typed in and how: `Rich` text after its marker, a `Cell`, or `Plain`, where every byte shows, as in code and front matter. `read` gives the `Stop`s in it, one for each place a person can tell apart. A stop covers bytes `lo..hi`, with hidden marks between them, and `rest` is the one byte where the caret is kept, which decides the style of what is typed: that of the character before, or of the one after at the start of the text. `replace` changes what shows between two stops: it takes the line apart into text and pairs of marks, edits the text, drops pairs with nothing in them, moves marks off blanks, and reads the result back; if other apps would not read it the same, it tries `_` for `*` and then a `\` before what was typed. `core.buffer.put`, `enter`, `paint` and `copied` do the same over several lines. A `Range` is always between stops.

In `app`, every caret goes through `Layout.rested`, and `Layout.tidy` moves one that came from elsewhere (undo, a saved caret, a jump) in `reveal` and `settle_doc`. `State.rich_msg` and `State.rich_cmd` see each message and command before the arms that work on bytes, and pass on what they don't know; a new command that edits text at the caret should go through `put_text` or `put_rich`. `Doc.brush` is the style that ⌘B chose, for as long as the text and the caret stay. `Layout.is_source` says which lines show Markdown: all that the caret is on if `State.markdown` is on (⌃⌘M), and else only what is unfinished or has no other way in, such as front matter and a line of ```` ``` ```` being typed. With `State.markdown` on, everything works on bytes, as `core.buffer` alone does. A drawing opens its source for the caret either way.

**Read mode.** `Doc.reading` (⌘R) is about how one tab looks; `Vault.read_only` (⌥⌘R) is about what may be written in the folder. Ask `State.is_shut`, or `shut` for the note in use, whether a page can be edited, and `why_shut` for what to say. Four places stop edits, so a new command or key needs nothing but a place in `Cmd.edits` or `Action.edits`: `State.run` refuses commands that edit, `State.can` dims them in menus, `State.read_msg` sees every message to the page before `edit_msg` and lets only selecting and copying through, and `Buffer.locked` refuses whatever gets past them. What writes a file before it changes the note, as a pasted image, has to ask first. Saving does not look at the lock, so earlier edits are saved as usual. Changes that are not made by editing the page, such as a ticked task or a line added to today's note, call `State.unlock` first.

There is still a caret, out of sight: it is where a selection starts and what Fold or Find next go from. `settle_doc` shows no source for it, `reveal` does not scroll to it unless something is selected or a jump asked for it, and `seat_in_sight` moves it to the page before a command and when editing goes on. `SavedTab.reading` is the line `page reading` of the session.

**Tasks.** Any one character in the box makes a task, and `Block.Task` carries it. `core.tasks.Settings` says what it means: a symbol, a name, a kind and the next symbol, from `.obsidian/plugins/obsidian-tasks-plugin/data.json`, or the plugin's defaults without that file. `State.settle_tasks` reads it when the vault opens and after each change on disk. The page paints by kind, so other settings need no new layout.

A `tasks` block is a drawing whose `Art` is a `TaskList`: made-up Markdown lines with a `Layout` of their own, painted by the functions of the page, and for each line where its task is. The answer is in other notes, so `Layout.ask_tasks` only puts the block in `asked` and `State.look_up_tasks` makes the list in the same turn, as embeds are made. `core.tasks.Index` holds the tasks of each note with what they were read from (tab and revision, or time and size) and reads again only what differs. The first list builds it, so a vault without `tasks` blocks pays nothing. `check_tasks` runs once edits rested for 200 ms, and when the day changes. What the plugin would refuse, what Noltz can't do yet and damaged settings all give a reason in place of the list, never a part of it. Lists stop at 500 rows and say so.

`State.tick_found` writes. `core.tasks.ticked` makes the new line, which differs only in the box and its own done or cancelled date. For a closed note the text on disk has to be byte for byte what the list was made from, and `Vault.save` checks once more. An open note is changed through its tab. A task that repeats is refused when it would be done, since the next one can't be written yet, and so is one marked `🏁 delete`. A tick on the page itself moves to the next status and writes no date.

The keyboard way is a panel, `Panel.TaskList`, that `enlarge` opens in place of a larger drawing. Its rows are `tasks.picks`, a copy of the list, so a ticked row stays and can be unticked.

**Mind maps.** `core.mindmap` is a port of the core of the Obsidian plugin, with its tests, so that a block gives the same picture in both. The `Art` of such a block is only its settings, which say how big it is without looking at any note. All else is a `MapView` in `State.maps`: the notes found, their places, what is closed, picked and focused, and two cameras, for the page and for the whole window. `settle_maps` pairs the blocks on screen, also those in embeds, with their views by number, then by text, then by order in the note, so a view survives edits of its block and lasts as long as its tab. A `Drawing` can be painted twice in a frame, or not at all, without harm to its view.

`State.facts` holds the properties of every note in the folders of a map, from the note's tab if it is open and else from the text `core.vault` keeps. When `State.news` went up and edits have rested, as for embeds, `look_at_notes` reads those whose revision, date or size differ. Only if some property changed does `facts_no` go up, and then the maps are made again. `Config.base` says where the folders of a block start: at the vault, as in the plugin, or at a folder around the note of the block that has notes for more of the levels. So typing never makes a map, and typing in the body of a note does not do so after the pause either. A map is laid out at its end at once; `Shuffle` has where its cards come from, for the movement after a branch closes or opens. Cards and lines out of sight are not painted.

A map is a node of its own over the page and takes the mouse, except for a plain scroll, which it passes on. The right button opens `Menu.Card` or `Menu.MindMap` by `Under.Map`, also in the whole window; `State.act_on_map` does what they offer, mostly by the messages that the buttons send. The toolkit has no event for a pinch: `noltz_take_pinch` collects it and the main loop hands it to the map under the mouse. Its buttons and panels are in one tree, because of two nodes over each other the toolkit only asks the upper one, even where that is empty. `State.write_map` is the only thing that writes: `core.mindmap.set_keys` changes the lines of the given keys, checks that the block then reads the same but for them, and the lines that differ go in by one `Buffer.splice`. It asks `fold_stops` itself, as the messages of a map mostly do not edit. A map in an embed can be looked at but not worked with.

`MapView.mode` says which picture `MapView.arrange` lays out. A board is a `Placed` like a map, without lines. A chart is a `Chart`, and each of its rows is also a spot in `placed`, so the camera, clicks, hovering and the movement of a branch are the same code for all three; only `paint_chart` differs. Without lines, what stands out under the mouse follows the primary parents. The line of today comes from `State.clock`, and `settle_maps` lays the chart out again when the day changes. `map_png` paints all of a map in a window that never shows, as for other drawings, and refuses one too large to read.

A causal map (```` ```causalmap ````, `Drawer.Causal`) is a `MapView` as well, with `Config.causal` set and `Mode.Causal`. Its levels are only the folders to read, so finding notes, the folder they start at and following changes are shared. `core.mindmap.collect_causes` makes a `Graph` without parents or kids, so nothing folds, and `Causes`: the arrows, and the loops found among them. `Graph.settle` places the variables by pushing and pulling, always with the same result, and each group that hangs together by itself (in the plugin, one without arrows drifts far away); that is slow, so it runs only when a note has changed (`MapView.settled`), with fewer rounds beyond some 500 variables.

The keyboard works on a map only in the whole window (`mindmap_keys.blood`); on the page it stays in the text. `MapView.keys` says which part has it (cards, panel or links) and what is marked there. `wide_key` turns keys into `MapMsg.Key`, and pressing what is marked sends the message that a click on it would, so nothing is done in two ways. Any message of the mouse goes through `by_mouse`, which takes the mark away. Escape comes to `map_back` by `close_card`. The panel's items are not nodes to focus: the view has the keyboard, but for the two text fields.

**Graph.** `core.graph` picks the notes and lays them out; `State.graph` is there only while `Panel.Graph` is open, so a closed graph costs nothing but the check that it is closed. Links come from `Vault.links`, out of the index that backlinks use, so nothing is parsed again. Links to notes that don't exist are left out: there is nothing to open, and a vault can have thousands. A layout is springs along the links, a push between all notes through a quadtree (Barnes and Hut), and a weak pull to the middle. Each step cools it, and after 219 steps it rests. The seed is fixed, so the same vault gives the same picture; how many steps fit in a turn changes only how soon.

`settle_graph` takes a step or two per turn, at most about 3 ms beyond the first, and the main loop asks for turns every 16 ms only while `graph_moves`. At rest the graph asks for none, and what redraws the window is the app's own tick, four times a second, as over a page. With Reduce Motion the steps run out of sight, 10 ms at a time, and only a dragged note moves. When `State.news` went up and edits have rested, the graph is made again, notes keep their places by path, a new one starts beside a note it is linked to, and if nothing about the links changed nothing moves.

A frame is two kinds of instances: a round `paint_rect` for each note and thin triangles for links, all in `View.tri`, since a canvas holds only 256 strokes. The graphics card fills the box around each triangle, so lines are cut at the window's sides and into short pieces. `MOST_FILL` limits what all links take to fill; past it the longest fade out, but never those of the note that is lit. Names go to the notes with most links first, on a grid that says where there is room. A click or ↩ goes through `State.visit`, so Go back works.

**Right-click menus.** `CHOICES` in `context.blood` is the table behind all of them: a new item is a row, plus an `Action` with an arm in `State.act` if it does something new, and one in `State.can` if it is not always possible; `Action.writes` dims it in read-only mode. `State.right_press` picks the `Menu`s for a point on the page, and several can stand below each other: a new kind of place is a new `Menu` pushed there, as `Drawing` is for diagrams and `Table` for tables. `State.context` holds a `Thing`, what was clicked, by names that last (`Doc.id`, path), because tabs and note ids can shift while the menu is open; `State.act` asks `can` again. The menu is an overlay with the keyboard, so no other key gets through, and any message outside `Msg.keeps_context` closes it. Items call what the shortcuts call, so folds, `Pen` and `MovePlan` apply. `ui.kit.menu_with` was not used: it hangs from a widget, not from the pointer, does not scroll and has its own colours. `State.close_tabs` saves each tab before closing any, and drops them in one step, so the tabs in between never come to the front.

**Tables.** `core.table` finds the cells of a row and makes every change; `app` never looks for a `|`. Lines that start with `|` are a table if the second is a `|---|` line with as many cells as the first (`core.table.read`); if not, they show as text. How a row is split depends on the number of columns: as other apps do, at each `|` without a `\` before it, if that gives a full row, and else with a `|` in code or in `[[ ]]` as part of the text. A change takes a row to pieces, changes some and joins the rest byte for byte. `put` and `plan` read the row again afterwards and escape a `|` in a cell if it would now end it. Rows may be shorter or longer than the heading and stay so.

A row stays a row of `CellBox`es while it is edited. The caret is always in the text of a cell (`Layout.seat`), and that cell, `Layout.live`, shows its Markdown if `State.markdown` is on. `State.cell_spot` reads the selection as cells: inside one it is text, from one to another it is a block of cells, and one that comes from outside is widened to whole rows (`Layout.snapped`) for painting, copying and replacing alike. `Doc.held` says which cells are meant where bytes can't, as in a row that ends before the cell; nothing is written there until something is typed. `State.table_msg` and `State.table_cmd` see each message and command first. Typing goes through `State.put_in`, which uses `Buffer.insert` when the bytes come out the same, so words are undo steps as elsewhere; everything else is one `Buffer.set_lines`. A row typed from its first `|` on is `Layout.by_hand` and shows as text until the caret leaves it. Columns are measured from the first 400 rows and always fit the page. Tables in quotes and callouts show as text.

**Handles.** `State.handles` lists what has a grip now: the row and column under the mouse, else those of the caret, and none while someone types, in a read-only vault, in embeds or while a fold moves. Painting, hit tests and the right button all use that list. To put a handle on something else, add a `Grip`, list it there (`Layout.beside` gives its place in the margin beside a line), and say in `State.take_grip` what it selects and which `Menu`s it opens. A press on one of a row or column opens the menu at once. The handle of a block is a node of its own (`draw_block_handle`), so that it keeps the mouse during a drag and can be reached beside a map; its messages are `Msg.Grab`. In the margin the arrows of folds and the handles of rows come first, then the handles of blocks; in narrow panes these are thinner, and above the `##` of a heading that is being edited if there is no room beside it.

**Blocks.** `core.blocks.read` finds the blocks of a note, and everything that is done to them gives a `Plan`: the new lines, and for each the line it was. A plan that would change what another block is, is not made (`.None`). `State.picked` is the selected run of blocks. The caret stays inside it, unseen, and `settle_picked` drops the selection when the text or the caret changes in any other way, so nothing else has to know about it. While it is there, `blocks_msg` and `blocks_cmd` come before what edits text: a new command that should act on blocks needs an arm there. `State.put_plan` is the only way a plan gets into the note. It moves each line's box along with it, so nothing is measured again or decoded again, and folds again only what hides nothing new.

A drag is `State.carry`. `find_spot` picks the nearest place in sight and the level, and asks `move_to` whether that works, when either changes; the line only shows if it does. The note does not change before the drop. The rooms that others make are `Strip`s, as in a fold, opened by `Msg.Tick` every 16 ms. At a drop, a drag that is given up, and a move with the keys, `State.shown` holds where every line was seen, and `settle_slide` moves them from there.

**The file list and the current note.** `after_switch` calls `follow_note`, which goes to the note in the tree only if another one came to the front, and only if `State.follow`. `State.reveal_note` (⇧⌘J) also opens the list and marks the row for a moment.

**One folder in the file list.** `State.top` (`subtree.blood`) is the folder that the tree grows from, empty for the whole vault. Home shows this folder’s recent notes and overview. Links and tabs keep their scope. Search can opt into this folder. A new note starts there. `show_path` does nothing for a note outside it, so following the current note never leaves the folder; `reveal_note` does leave it, as it was asked for. `plant` goes up while the folder has no notes. Rows start at `State.tree_top`, as the path over them takes room. Folds are kept by full path, so the whole list comes back as it was.

**Callouts.** `Carry` remembers which callouts a line is in, so changing `[!tip]` to `[!danger]` changes the `kind` of every line of the box, and only those near the screen are laid out again. A box is one rectangle over its lines in sight, and past the page where it goes on; folded lines have none. The bytes of the title line are read by `callout_head`; the fold mark, `-` or `+`, is read there but not used yet.

**Folds.** A fold is layout only; `core` does not know about it. The box of a folded line holds `fold_to`, one past the last line it hides, and hidden lines are `away` with no height, so they keep their numbers. Boxes move with their lines, and `Layout.refold` runs after each edit: it reads line kinds only, never text, and returns at once if nothing is folded. A fold that would hide a line in sight opens instead. The caret is never on an `away` line: `State.move_caret` steps over them, and `State.show_caret`, which `reveal` and `settle` call, opens the fold for anything else that goes there, so new ways to jump need nothing of their own. New commands that change text at the selection must be listed in `State.fold_stops_cmd` or `fold_stops_msg`, which refuse an edit of lines the person can't see and show them instead. The session file keeps line numbers and hashes of the folded lines, no text. On opening or rereading a note, a fold needs the same line at the same place, or the only one that reads the same; otherwise it stays open.

**Outline.** The headings are read from the whole note when the panel opens and as its filter changes, never while typing in the note. Picking one goes through `State.visit`, as a search result does, so Go back returns.

**The page's design.** The scale of sizes and spaces and all colours are in `theme.blood`. Drawing code only has the proportions of single marks, such as a bullet, also as multiples of the text. Text has the size of the zoom (16 to start with), and the rest is a multiple of it, so a page keeps its shape at every size:

| | Size | Weight | Room |
|---|---|---|---|
| Note's name | 2.0 | bold | 0.7 below |
| Heading 1, 2 | 1.75, 1.4 | bold | 0.6 above |
| Heading 3 | 1.2 | semibold | 0.4 above |
| Heading 4, 5, 6 | 1.06, 1.0, 0.9 (muted) | semibold | 0.2 above |
| Text | 1.0 | regular | rows of 1.62 |
| Tables; code and properties; captions | 0.94; 0.88; 0.78 | | |
| Blank line | 1.0, or 0.6 below a heading | | |

Blocks share one corner (`RADIUS`, 8) and one inset (`INSET`, the size of the text): quotes, callouts, code and embeds; the cells of a table have 0.75. Menus and boxes that float over the page have `CARD_RADIUS`. There is one accent, for links, tags, the caret and what is ticked, and three greys: `text`, `muted` and `faint`. The other colours mean something: a callout's kind, syntax, an error. Tests hold text, muted text and links to a contrast of 4.5 in both themes, and `faint` to 3.

- A block of several lines is painted as one shape by `paint_blocks`, from the kinds of its lines, and past the page where it goes on. Lines paint only what is their own.
- A fence that starts a block of code has `Line.starts`. Right below another block (`Layout.is_joined`) it has some room above it, `CODE_GAP`, and a panel of its own.
- The note's name is not a line. `Layout.set_title` puts it in `lead`, the room above line 0, unless the text starts with a heading of level 1. So `tops[0]` is not always 0.
- The height of a blank line depends on the line above, so `apply` lays out the one after a change again.
- While someone types, the file list, tabs and status bar fade to `QUIET`, and a fold's arrow shows only on the line of the caret or the mouse (`State.typing`, `State.pointed`).

**Page width.** `State.page_width` is a percentage, 50 to 100, of what a pane has between its margins; `.None` is up to 740 points. `State.text_w` is the only place that reads it, and never goes below 360 points if the pane has them. Before a width or text size changes, `settle_doc` notes the caret's line, or else the first on the page, and puts it back at the same height afterwards; a page at its top stays there. A step changes the width once, without a movement, so diagrams are made once per step.

**Page font.** `State.font` is sans (SF, the default), serif (New York) or mono (SF Mono), and is saved in the session. All come with macOS, and every choice has its own regular, medium, semibold, bold, italic and bold italic, registered in `fonts.blood` by the names macOS gives its system fonts. Layout code goes on choosing among the sans faces; `Font.face` turns one into its match and `Font.size` evens out how large the fonts look (`SERIF_SIZE`, `PAGE_MONO_SIZE`), both right before text is measured. Rows and spaces do not change with the font, so marks stay in place. Code, properties and diagrams keep theirs, and so does everything around the page. `Layout.set_font` has every line and embed laid out again, and `settle_doc` keeps the page still as for a new width. Each face has its own widths in `Ruler`, so nothing there has to be forgotten.

**Movement of folds.** The layout goes to its end at once, and only the drawing moves, so input never waits. `before_slide` copies the lines on screen before the folds change; `settle_slide` compares them with the new layout and makes `Strip`s, lines that slide together, and `Fade`s, lines that come or go, cut off where their neighbours are by then. Lines from far away start just past the page. So the cost depends on what is on screen, not on the note. A second fold starts from where things are drawn. Typing, scrolling, a jump or anything else that changes the page ends the movement, and only the fold commands and clicks start one. Lines that trade places, as blocks, by ⌥↑ ⌥↓ or as rows of a table, slide the same way, from what `shown_now` noted before. Whatever is painted over lines must add `drift`. With Reduce Motion on, `State.still` is set, no movement starts, and the toolkit's own are off.

**Table of contents.** `State.aside` says the side panel is wanted, and `links_w` gives it room only if a page keeps 440 points, or 260 when there are columns. Its headings are `Layout.headings`. They are read from the whole note when the list comes into view, and `Layout.listed` is on from then until it goes out of view. While it is, `Layout.apply`, which goes through the kinds of all lines anyway, passes the lines that were edited or changed kind to `core.outline.follow`. Only those are read; for the headings below, only the line number changes. `State.settle_contents` runs last in `settle`: it lists the rows and finds the section on screen, and scrolls the list only when that changed. Only rows in sight are drawn. The spot on the page that decides the section goes from the first line, at the top of the note, to the last, at its end, so that every section gets its turn; after a click, `Went` keeps the heading clicked until the page moves. Collapsing is `Heading.shut`: it only shortens the list, is not saved, and has nothing to do with folds.

**Daily notes.** The main loop keeps `State.clock` at the local date and time; `core` never asks for them. Settings belong to a vault and are read from disk whenever a command needs them: `.noltz.json`, else Obsidian's files, else defaults. A damaged file stops the command, because guessing would put notes in the wrong folder. Only the Settings panel writes `.noltz.json`, and only if there is none.

**Saving.** The new text goes to a hidden `.noltz-*.tmp` beside the note, and `Fs.exchange` swaps the two in one step. What came out is compared with what was read: if it differs, the files are swapped back and the save is a conflict. If a third write lands between the two swaps, it is kept as `Name (kept copy).md`. After a crash in between, the `.tmp` file is listed as `Unfinished` and `Vault.recover` makes it a note. Disks that can't swap take the note away first and publish the new one only if the name is still free; there the note is missing for a moment. One gap remains everywhere: a program that opened the note before the swap without emptying it, and writes only after the comparison, writes to a removed file. macOS has no call that closes it. The event loop calls `State.commit_move` with the host exclusive rename service.

**Undoing a move or Trash.** `State.undo` holds the last one. `Vault.made` lists the folders that `apply_move` had to make, with their file ids. Once the way back is done, `remove_made` removes those that are still the same folder, by a plain `rmdir`, which the system refuses if anything is inside. For Trash, `Traces` keeps the folds, with the choice for properties, and the places in Go back. The way back of a move is planned anew by `Vault.plan_back`, from what is on disk now, so it goes through Review and `apply_move` like any move and fails if the old name is taken. A note that still holds what the move wrote gets its old bytes again, if its links then lead to the same notes. For Trash, `Vault.mark` remembers the file's identity and a hash of its bytes. `trash -v` prints where the file went, which can be another name; `trash_place` reads that, and undo is offered only if the marked file is really there. `Vault.bring_back` checks it again and moves that file, by a hard link that can't replace anything. On disks without hard links an empty file takes the name first and the note is renamed over it. macOS does not let apps list the Trash, but does let them move a file whose path they know. A folder goes the same way: `Vault.mark_folder` remembers which folder it is and `Vault.bring_folder_back` returns it only to a name that is still free. On Android, `deleteFolder` and `restoreFolder` move it to `.trash` and back.

**Quick capture.** The toolkit's `Window.register_hotkey` uses `RegisterEventHotKey`, which needs no permission. The shortcut arrives as the key `Hotkey` of the main window, so everything that covers the window declares `capture_key`. The small window is a second window of the `Runner`, a panel that takes the keyboard without activating the app. Its messages leave `State.update` before anything about the main window. `core.daily.below` says what to add. If today's note is open the line goes into its buffer by `Buffer.splice`, as one undo step, and is saved with the edits that wait; otherwise it is a normal `Vault.save` that fails if the file changed.

**Read-only mode.** `Vault.read_only` is the only switch. Whatever writes needs a `Pen`, which `Vault.pen` refuses in a read-only vault; code outside `core.vault` that changes a file (the Trash, `.noltz.json`) asks `Vault.path_to_change`. New code that writes in the vault must do the same. The buffers of open notes are locked too, so no edit can wait unsaved, and turning the mode on saves pending edits first or refuses.

The shared harness in `app/rig_tests.blood` drives real keyboard and mouse events. Feature suites live beside their code.

## Interfaces

### `core.md`: Markdown, one line at a time

```blood
@derive(Copy, Eq, Show) pub enum Block { Blank, Para, Heading(u8), Quote(u8), Bullet, Ordered, Task(u32), Fence, Code, Rule, Table, Front }
/// What one line needs to know about the lines above it.
@derive(Copy, Eq, Show) pub enum Carry { Start, Body, Front, Fence { ch: u8, len: u32 }, Quote { depth: u8, callouts: [Option<Callout>; 4] } }
/// `indent`: leading columns (tab = 4). `content`: byte where text starts, after `# `, `> `, `- [ ] `, `1. `.
/// `callouts`: the one at each depth of quote, outermost first. `opens`: the innermost starts here. `starts`: a fence that begins a block of code.
@derive(Copy, Eq, Show) pub struct Line { pub block: Block, pub indent: u32, pub content: u32, pub callouts: [Option<Callout>; 4], pub opens: bool, pub starts: bool }
pub fn scan_line(line: str, mut carry: Carry) -> Line

@derive(Copy, Eq, Show) pub enum Callout { Note, Tip, Info, Warning, Danger, Success, Question, Quote }
/// `[!name]-  title`. `fold`: `.Some(true)` for `-`, `.Some(false)` for `+`.
@derive(Copy, Eq, Show) pub struct CalloutHead { pub look: Callout, pub name_start: u32, pub name_end: u32, pub fold: Option<bool>, pub title: u32 }
pub fn callout_head(line: str, content: u32) -> Option<CalloutHead>

@derive(Copy, Eq, Show) pub enum Kind { Text, Syntax, Code, Wiki, Link, Url, Image, Tag, Math }
/// Spans cover `content..line.len()` in order with no gaps. `Syntax` is punctuation that live
/// preview hides (`**`, `[[`, `](url)`). `target_*` is the byte range of the link's destination.
@derive(Copy, Eq, Show) pub struct Span {
    pub start: u32, pub end: u32, pub kind: Kind
    pub bold: bool = false, pub italic: bool = false, pub strike: bool = false, pub mark: bool = false
    pub target_start: u32 = 0, pub target_end: u32 = 0
    pub opens: bool = false                                              // `Syntax` that starts a style, not one that ends it
}
pub fn spans(line: str, content: u32, mut out: Vec<Span>)
pub fn in_code(line: str, content: u32, col: u64) -> bool
pub fn is_url(text: str) -> bool
pub fn link_over(line: str, content: u32, from: u64, to: u64, url: str) -> Option<(u64, u64, str)>   // range to replace, and the link
```

### `core.buffer`: the open document

```blood
@derive(Copy, Eq, Ord, Show) pub struct Pos { pub line: u64, pub col: u64 }   // col = byte offset in the line
@derive(Copy, Eq, Show) pub struct Sel { pub anchor: Pos, pub head: Pos }
@derive(Copy, Eq, Show) pub enum Move { Left, Right, WordLeft, WordRight, LineStart, LineEnd, Up, Down, DocStart, DocEnd }
/// Lines `first..first+old` were replaced by `first..first+new`.
@derive(Copy, Eq, Show) pub struct Change { pub first: u64, pub old: u64, pub new: u64 }

pub struct Buffer { .. pub sel: Sel, pub rev: u64, pub locked: bool, pub refused: bool .. }   // locked: edits do nothing and set `refused`
pub fn Buffer.from_text(text: str) -> Buffer           // remembers CRLF and the final newline
pub fn Buffer.text(b: Buffer) -> str                   // byte-for-byte what was loaded if unedited
pub fn Buffer.line_count(b: Buffer) -> u64
pub fn Buffer.line(b: Buffer, i: u64) -> view str
pub fn Buffer.selected_text(b: Buffer) -> str
pub fn Buffer.move_to(mut b: Buffer, m: Move, extend: bool)
pub fn Buffer.set_caret(mut b: Buffer, p: Pos, extend: bool)       // clamps to a valid position
pub fn Buffer.select_word(mut b: Buffer, p: Pos)
pub fn Buffer.select_line(mut b: Buffer, line: u64)
pub fn Buffer.select_all(mut b: Buffer)
// Every edit returns what changed, `.None` if nothing did.
pub fn Buffer.insert(mut b: Buffer, text: str) -> Option<Change>   // replaces the selection
pub fn Buffer.paste(mut b: Buffer, text: str) -> Option<Change>    // the same, always one undo step
pub fn Buffer.link_selection(mut b: Buffer, content: u32, url: str) -> Option<Change>   // [selection](url), `.None` if it can't be
pub fn Buffer.newline(mut b: Buffer) -> Option<Change>             // continues or ends lists, tasks and quotes
pub fn Buffer.delete(mut b: Buffer, m: Move) -> Option<Change>     // the selection, else from the caret to `m`
pub fn Buffer.indent(mut b: Buffer, out: bool) -> Option<Change>
pub fn Buffer.move_lines(mut b: Buffer, down: bool) -> Option<Change>
pub fn Buffer.duplicate_lines(mut b: Buffer) -> Option<Change>
pub fn Buffer.delete_lines(mut b: Buffer) -> Option<Change>
pub fn Buffer.toggle_wrap(mut b: Buffer, mark: str) -> Option<Change>   // "**", "*", "`", "~~", "=="
pub fn Buffer.is_wrapped(b: Buffer, mark: str) -> bool                  // all of the selection; then `toggle_wrap` unwraps
pub fn Buffer.word_at(b: Buffer, p: Pos) -> (u64, u64)
pub fn Buffer.set_heading(mut b: Buffer, level: u8) -> Option<Change>   // 0 removes; same level toggles off
pub fn Buffer.toggle_task(mut b: Buffer, line: u64) -> Option<Change>
pub fn Buffer.toggle_bullet(mut b: Buffer) -> Option<Change>
// Blocks. `cut`: bytes before the caret to take out in the same step, such as a typed `/quote`.
@derive(Copy, Eq, Show) pub enum Shape { Text, Heading(u8), Bullet, Ordered, Task, Quote }
pub fn Buffer.has_shape(b: Buffer, to: Shape) -> bool                   // every selected line
pub fn Buffer.turn_into(mut b: Buffer, to: Shape, cut: u64) -> Option<Change>
pub fn Buffer.toggle_shape(mut b: Buffer, to: Shape) -> Option<Change>
pub fn Buffer.callout(mut b: Buffer, cut: u64) -> Option<Change>        // > [!note] |
pub fn Buffer.code_block(mut b: Buffer, cut: u64) -> Option<Change>     // fences around the selected lines
pub fn Buffer.divider(mut b: Buffer, cut: u64) -> Option<Change>
pub fn Buffer.table(mut b: Buffer, cut: u64) -> Option<Change>          // first heading selected
pub fn Buffer.put_table(mut b: Buffer, lines: Vec<str>, cut: u64) -> Option<Change>   // the caret in its last cell
pub fn Buffer.set_lines(mut b: Buffer, first: u64, count: u64, move lines: Vec<str>, sel: Sel) -> Option<Change>   // whole lines, one undo step
pub fn Buffer.splice(mut b: Buffer, from: Pos, to: Pos, text: str) -> Option<Change>   // byte for byte; the caret stays on its text
pub fn Buffer.eol(b: Buffer) -> str                                     // the line break new lines get
pub fn Buffer.eol_after(b: Buffer, i: u64) -> str
pub fn Buffer.undo(mut b: Buffer) -> Option<Change>
pub fn Buffer.redo(mut b: Buffer) -> Option<Change>
// With the marks out of sight. `kinds`: the scanned lines `lo.line..=hi.line`.
pub struct Range { pub lo: Pos, pub hi: Pos, pub first: core.rich.Area, pub last: core.rich.Area }
@derive(Copy, Eq) pub enum By { Typing, Erasing { left: bool }, Once }  // what is one undo step
@derive(Copy) pub struct Done { pub change: Option<Change>, pub look: Option<u8> }
pub fn Buffer.put(mut b: Buffer, r: Range, kinds: [core.md.Line], text: str, look: Option<u8>, by: By) -> Done
pub fn Buffer.enter(mut b: Buffer, r: Range, kinds: [core.md.Line]) -> Option<Change>
pub fn Buffer.is_painted(b: Buffer, r: Range, kinds: [core.md.Line], kind: u8) -> bool
pub fn Buffer.paint(mut b: Buffer, r: Range, kinds: [core.md.Line], kind: u8, on: bool) -> Option<Change>
pub fn Buffer.copied(b: Buffer, r: Range, kinds: [core.md.Line]) -> str  // Markdown that is whole by itself
```

### `core.rich`: what shows of a line, and editing that

```blood
@derive(Copy, Eq, Show) pub enum How { Plain, Rich, Cell }
@derive(Copy, Eq, Show) pub struct Area { pub how: How, pub from: u64, pub to: u64 }
pub fn area(line: str, k: core.md.Line) -> Area
@derive(Copy, Eq, Show) pub struct Stop { pub lo: u64, pub hi: u64, pub rest: u64, pub at: u64 }   // `at`: byte of `Face.seen`
pub fn read(line: str, area: Area) -> Face                               // `Face.stops`, `Face.seen`: the text that shows
pub fn Face.index(f: Face, col: u64) -> u64                              // the stop of a byte
pub fn Face.look(f: Face, col: u64) -> u8                                // styles there: BOLD | ITALIC | STRIKE | HIGH | CODE
pub struct Out { pub line: str, pub col: u64, pub look: Option<u8> }
pub fn replace(line: str, area: Area, i: u64, j: u64, caret: u64, text: str, want: Option<u8>) -> Out
pub fn left_of(line: str, area: Area, i: u64) -> str                     // a line cut in two, both with their marks
pub fn right_of(line: str, area: Area, j: u64) -> str
pub fn copy(line: str, area: Area, i: u64, j: u64) -> str
pub fn paint(line: str, area: Area, i: u64, j: u64, kind: u8, on: bool) -> str
```

### `core.link`: the links on a line

```blood
@derive(Copy, Eq, Show) pub enum Form { Inline, Wiki, Bare, Image }
pub struct Link { pub form: Form, pub from: u64, pub to: u64, pub text_from: u64, pub text_to: u64, pub url_from: u64, pub url_to: u64 }
pub struct Edit { pub from: u64, pub to: u64, pub text: str }            // bytes of the line
pub fn find(line: str, content: u64, lo: u64, hi: u64) -> Option<Link>   // the one that `lo..hi` is in
@derive(Copy) pub struct Style { pub wiki: bool, pub table: bool }        // `[[url|text]]`; in a table `|` is escaped
pub fn compose(text: str, url: str, style: Style) -> str
pub fn change(line: str, l: Link, text: str, url: str, style: Style) -> Option<Edit>   // the smallest; an empty `url` takes the link off
```

### `core.table`: tables

```blood
pub enum Align { None, Left, Center, Right }
pub struct Cell { pub from: u64, pub start: u64, pub end: u64, pub to: u64 }   // between two `|`, and the text in it
pub struct Table { pub top: u64, pub end: u64, pub aligns: Vec<Align> }        // lines `top..end`
pub struct Range { pub r0: u64, pub r1: u64, pub c0: u64, pub c1: u64 }        // lines and columns, both ends included
pub enum Op { RowAbove, RowBelow, RowUp, RowDown, RowTwice, RowClear, RowDelete, ColumnBefore, .., Align(Align), Sort { down: bool }, Clear, Delete }
pub struct Plan { pub lines: Vec<str>, pub sel: core.buffer.Sel }              // for `Buffer.set_lines`

pub fn read(b: core.buffer.Buffer, top: u64, end: u64) -> Option<Table>        // `.None`: not understood, show as text
pub fn Table.width(t: Table) -> u64
pub fn cells(line: str, width: u64) -> Vec<Cell>
pub fn is_rule(line: str) -> bool                                              // |---|:-:|
pub fn at(all: Vec<Cell>, col: u64) -> Option<u64>
pub fn shown(line: str, c: Cell) -> str                                        // without Markdown
pub fn put(line: str, width: u64, lo: u64, hi: u64, text: str) -> (str, u64)   // replaces text in one cell; the line, and the caret in it
pub fn reach(line: str, width: u64, c: u64) -> (str, u64)                      // makes a cell that a short row lacks
pub fn new_row(b: core.buffer.Buffer, t: Table) -> str
pub fn fit(text: str) -> str                                                   // on one line, with `\|`
pub fn barred(s: str) -> str                                                   // only the `\|`
pub fn can(t: Table, g: Range, op: Op) -> bool
pub fn plan(b: core.buffer.Buffer, t: Table, g: Range, op: Op) -> Option<Plan>
pub fn wrap(b: core.buffer.Buffer, t: Table, g: Range, mark: str) -> Plan      // bold and the like on each cell
pub fn is_wrapped(b: core.buffer.Buffer, t: Table, g: Range, mark: str) -> bool
pub fn grid(text: str) -> Option<Vec<Vec<str>>>                                // cells from a spreadsheet or a Markdown table
pub fn is_sheet(text: str) -> bool                                             // enough of one to become a table
pub fn column(text: str) -> Vec<Vec<str>>                                      // a cell for each line
pub fn compose(rows: Vec<Vec<str>>, aligns: Vec<Align>) -> Vec<str>
pub fn copy(b: core.buffer.Buffer, t: Table, g: Range) -> str
pub fn fill(b: core.buffer.Buffer, t: Table, line: u64, c: u64, rows: Vec<Vec<str>>) -> Plan
```

`Sort` compares what the cells show. Numbers are compared digit by digit, so none is rounded. Whether `1,234` is a thousand or a decimal is decided for the whole column, by the cells that can only be read one way; without a hint `,` is for thousands. A column that mixes kinds has numbers, then dates (`2026-12-31`, with or without a time), then text; descending turns that round. Empty and missing cells are last both ways, and equal rows keep their order both ways.

### `core.blocks`: paragraphs, headings, items and the like as wholes

```blood
pub enum Kind { Text, Heading(u8), Item, Quote, Code, Table, Rule }
pub const NONE: u64 = 0xFFFFFFFFFFFFFFFF
pub struct Block { pub first: u64, pub end: u64, pub kind: Kind, pub indent: u32 = 0, pub up: u64 = NONE, pub open: bool = false }
pub struct Blocks { pub all: Vec<Block> = [], pub body: u64 = 0, pub lines: u64 = 0 }
pub struct Run { pub first: u64, pub end: u64 }
pub struct Level { pub cols: u32, pub pad: str }
pub struct Plan { pub lines: Vec<str>, pub from: Vec<u64>, pub run: Run, pub sel: core.buffer.Sel }
pub enum To { Text, Heading(u8), Bullet, Ordered, Task, Quote, Callout, Code }
pub fn read(b: core.buffer.Buffer) -> Blocks   // Without what is in the properties
pub fn Blocks.from_line(o: Blocks, line: u64) -> u64
pub fn Blocks.at(o: Blocks, line: u64) -> u64   // Innermost; `NONE` for a blank line
pub fn Blocks.depth(o: Blocks, k: u64) -> u64
pub fn Blocks.cover(o: Blocks, from: u64, to: u64) -> Option<Run>   // Smallest run of siblings with these lines
pub fn Blocks.tops(o: Blocks, r: Run) -> Vec<u64>
pub fn Blocks.beside(o: Blocks, r: Run, down: bool) -> Option<Run>
pub fn Blocks.next(o: Blocks, r: Run, down: bool) -> Option<Run>
pub fn Blocks.run_of(o: Blocks, k: u64) -> Run
pub fn Blocks.is_loose(o: Blocks, r: Run) -> bool
pub fn Blocks.places(o: Blocks, r: Run) -> Vec<u64>   // Lines it can go before; never in code, a table or the properties
pub fn Blocks.levels(o: Blocks, b: core.buffer.Buffer, r: Run, at: u64) -> Vec<Level>   // Outermost first
pub fn nearest(levels: Vec<Level>, cols: u32) -> Level
pub fn Blocks.step(o: Blocks, r: Run, down: bool) -> Option<(u64, u32)>   // ⌥↑ and ⌥↓: before which line, and how deep
pub fn Blocks.move_to(o: Blocks, b: core.buffer.Buffer, r: Run, at: u64, level: Level) -> Option<Plan>   // `.None` if nothing changes or another block would
pub fn Blocks.twice(o: Blocks, b: core.buffer.Buffer, r: Run) -> Option<Plan>
pub fn Blocks.without(o: Blocks, b: core.buffer.Buffer, r: Run) -> Option<Plan>
pub fn Blocks.can_turn(o: Blocks, r: Run, to: To) -> bool
pub fn Blocks.turn(o: Blocks, b: core.buffer.Buffer, r: Run, to: To) -> Option<Plan>
pub fn put(mut b: core.buffer.Buffer, p: Plan) -> Option<core.buffer.Change>   // One undo step
```

A `Plan` keeps all text apart from the indentation and numbers of lists. Blank lines are added where two blocks would become one, and code without an end does not move.

### `core.vault`: notes, links and search

```blood
/// `path` is relative to the vault, with `/` separators. `title` is the file name without `.md`.
pub struct Note { pub path: str, pub title: str, pub mtime_ns: u64, pub size: u64 .. }
@derive(Copy, Eq, Show) pub struct Stamp { .. }        // identifies the bytes read from disk
pub struct Hit { pub note: u32, pub line: u32, pub text: str, pub start: u32, pub end: u32 }   // match range in `text`
pub struct Backlink { pub note: u32, pub line: u32, pub text: str }
pub enum SaveError { Conflict, Io(str) }

pub enum Reason { NotText, BadName, Link, FolderLink, TooBig, NotFile, Unreadable, Unfinished }
pub fn Reason.text(r: Reason) -> str
pub struct Skipped { pub path: str, pub why: Reason }

pub struct Vault { pub root: str, pub notes: Vec<Note>, pub skipped: Vec<Skipped>, pub read_only: bool, pub pictures: Vec<str> .. }        // note ids index `notes`, sorted by path
pub fn Vault.open(root: str) -> Vault needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Vault.read(v: Vault, path: str) -> (str, Stamp) needs { std.sys.Fs } fails { std.sys.IoError }
pub fn Vault.save(mut v: Vault, path: str, text: str, seen: Option<Stamp>) -> Stamp needs { std.sys.Fs } fails { SaveError }
pub fn Vault.create(mut v: Vault, path: str) -> u32 needs { std.sys.Fs } fails { SaveError }   // never overwrites
pub fn Vault.find_or_create(mut v: Vault, path: str, text: str) -> (str, bool) needs { std.sys.Fs } fails { SaveError }   // path as on disk, and whether it was created
pub struct LinkEdit { pub path: str, pub line: u32, pub before: str, pub after: str }
pub struct MovePlan { pub from: str, pub to: str, pub links: Vec<LinkEdit> .. }
pub fn Vault.plan_move(v: Vault, from: str, to: str) -> MovePlan needs { std.sys.Fs } fails { SaveError }   // writes nothing
pub fn Vault.apply_move(mut v: Vault, plan: MovePlan) -> Vec<str> needs { std.sys.Fs } fails { SaveError }  // notes whose links could not be updated
pub fn Vault.plan_back(v: Vault, done: MovePlan) -> MovePlan needs { std.sys.Fs } fails { SaveError }       // the way back, with the old bytes where it can
pub fn Vault.remove_made(v: Vault, made: Vec<Made>) needs { std.sys.Fs }                                      // folders of `Vault.made`, if empty
pub fn Vault.mark(v: Vault, path: str) -> Mark needs { std.sys.Fs } fails { std.sys.IoError }              // before the note goes to the Trash
pub fn Mark.is_at(m: Mark, at: str) -> bool needs { std.sys.Fs }
pub fn Vault.bring_back(v: Vault, m: Mark, at: str) needs { std.sys.Fs } fails { SaveError }               // only that file, and never over another
pub fn Vault.text(v: Vault, note: u32) -> str                           // as last read; touches no file
pub fn Vault.disk_path(v: Vault, path: str) -> str
pub fn Vault.path_to_change(v: Vault, path: str) -> str fails { SaveError }   // the same, refused when read-only
pub fn Vault.recover(v: Vault, path: str) -> str needs { std.sys.Fs } fails { SaveError }   // makes an `Unfinished` file a note
pub fn Vault.refresh(mut v: Vault) -> bool needs { std.sys.Fs } fails { std.sys.IoError }      // true if anything changed
pub fn Vault.find(v: Vault, path: str) -> Option<u32>
pub fn Vault.resolve(v: Vault, target: str, from: str) -> Option<u32>   // Obsidian rules: name, path, |alias, #heading
pub fn Vault.link_to(v: Vault, note: u32, heading: str) -> str           // `[[Title]]`, or with folders, that means it from anywhere
pub fn Vault.picture(v: Vault, target: str, from: str) -> Option<str>   // an image file inside the vault, never a link out of it
pub const ATTACHMENTS: str = "attachments"
pub fn Vault.add_picture(mut v: Vault, name: str, bytes: [u8]) -> str needs { std.sys.Fs } fails { SaveError }   // its path; never overwrites
pub fn Vault.import_picture(mut v: Vault, file: str) -> str needs { std.sys.Fs } fails { SaveError }   // copies a file from anywhere, unless it is in the vault
pub fn Vault.embed(v: Vault, path: str, from: str) -> str               // the `![[..]]` that means that image
pub fn read_picture(dir: str, path: str, most: u64) -> Vec<u8> needs { std.sys.Fs } fails { std.sys.IoError }   // `dir` is `Vault.folder`
pub fn picture_stamp(dir: str, path: str) -> (u64, u64) needs { std.sys.Fs } fails { std.sys.IoError }          // time and size
pub fn is_picture(path: str) -> bool
pub fn Vault.backlinks(v: Vault, note: u32) -> Vec<Backlink>
pub fn Vault.links(v: Vault) -> Vec<(u32, u32)>                // each two linked notes once, whichever way
pub fn Vault.search(v: Vault, query: str, limit: u64) -> Vec<Hit>       // ignores case and accents, all words must match
pub fn bare(text: str) -> str                                           // lower case without accents, for comparing
pub fn find_bare(line: str, want: str) -> Vec<(u64, u64)>               // byte ranges of `line`
```

### `core.daily`: daily notes and templates

```blood
pub const FILE: str = ".noltz.json"
pub struct Settings { pub folder: str, pub format: str, pub template: str, pub templates: str, pub from: str }   // `from`: the file they came from
pub struct BadSettings { pub why: str }
pub enum Used { None, Yes, Missing, Unreadable }
pub struct Today { pub path: str, pub made: bool, pub template: Used }
pub fn Settings.read(v: Vault) -> Settings needs { std.sys.Fs } fails { BadSettings }
pub fn Settings.create(s: Settings, v: Vault) needs { std.sys.Fs } fails { SaveError }     // never overwrites
pub fn Settings.path(s: Settings, now: std.time.DateTime) -> str
pub fn Settings.template_notes(s: Settings, v: Vault) -> Vec<u32>
pub fn open_today(mut v: Vault, s: Settings, now: std.time.DateTime) -> Today needs { std.sys.Fs } fails { SaveError }   // never overwrites
pub fn below(text: str, line: str) -> str   // what to add at the end of `text` so that `line` stands on its own
pub fn from_template(v: Vault, path: str, now: std.time.DateTime, title: str) -> str needs { std.sys.Fs } fails { std.sys.IoError }
pub fn expand(text: str, now: std.time.DateTime, title: str) -> str      // {{title}}, {{date}}, {{time:FORMAT}}
pub fn format_date(t: std.time.DateTime, format: str) -> str             // Obsidian's tokens, in English
```

### `core.props`: properties

```blood
@derive(Copy, Eq, Show) pub enum Kind { Text, Number, Date, Check, List, Raw }   // Raw: not understood, never edited
pub struct Item { pub line: u64, pub start: u64, pub end: u64, pub text: str }   // bytes with quotes; what they mean
pub struct Prop { pub line: u64, pub to: u64, pub name: str, pub kind: Kind, pub items: Vec<Item> .. }
pub struct Edit { pub from: Pos, pub to: Pos, pub text: str }                    // for `Buffer.splice`
pub fn read_text(text: str) -> Vec<Prop>                // of a whole note; costs what its properties cost
pub fn read(b: Buffer, end: u64) -> Vec<Prop>           // `end`: how many lines they take, from `end_of`
pub fn end_of(b: Buffer) -> u64
pub fn find(props: Vec<Prop>, name: str) -> Option<u64>
pub fn Prop.is_on(p: Prop) -> bool
pub fn is_date(text: str) -> bool
pub fn step_date(text: str, later: bool) -> Option<str>
// Each edit is as small as it can be. `.None` if there is nothing to change.
pub fn set(b: Buffer, p: Prop, k: u64, text: str) -> Option<Edit>
pub fn toggle(b: Buffer, p: Prop) -> Option<Edit>
pub fn add(b: Buffer, p: Prop, text: str) -> Option<Edit>
pub fn remove(b: Buffer, p: Prop, k: u64) -> Option<Edit>
pub fn line_for(typed: str) -> Option<str>              // `name` or `name: value`, quoted where YAML needs it
pub fn insert(b: Buffer, end: u64, line: str) -> Option<Edit>
```

### `core.sections`: the part of a note that an embed shows

```blood
pub enum Place { Whole, Heading(str), Block }            // `Note`, `Note#A` or `Note#A#B`, `Note#^id`
pub struct Part { pub from: u64, pub to: u64, pub line: u64, pub lines: u64 }   // bytes, first line, how many lines
pub fn place(target: str) -> Place
pub fn body(text: str) -> Part                           // without properties and blank ends
pub fn find(text: str, heading: str) -> Option<Part>     // a heading down to the next one not below it
pub fn name_of(text: str, line: u64) -> str              // what to write after `#` so that `find` gets the heading on `line`
```

### `core.mindmap`: mind maps

```blood
pub fn read(text: str) -> Config fails { Bad }                 // the settings of a block; `Bad` has the reason and its line
pub fn fields_of(note: str) -> Value                           // the front matter, nested values too
pub fn collect(c: Config, paths: Vec<str>, fields: |u64| -> Value) -> Graph fails { Bad }   // more than `MOST_CARDS` is `Bad`
pub fn Graph.connect(mut g: Graph, c: Config, resolve: |str, str| -> Option<str>)            // a link and the note it is in, to a path
pub fn Graph.visible(g: Graph, c: Config, closed: Set<str>, picks: Vec<Picked>) -> Vec<bool>
pub fn Graph.lineage(g: Graph, i: u64) -> Vec<bool>            // what focus leaves
pub fn Graph.siblings(g: Graph, i: u64) -> Vec<u64>
pub fn Graph.options(g: Graph, c: Config) -> Vec<Picked>       // what there is to filter by
pub fn Graph.place(g: Graph, c: Config, seen: Vec<bool>) -> Placed
pub fn Graph.board(g: Graph, c: Config, seen: Vec<bool>) -> Placed fails { Bad }             // a column for each value of `kanban.groupBy`
/// A chart by `gantt.start` and `gantt.end`. `today` counts days as `day_of` does; no line without it.
pub fn Graph.chart(g: Graph, c: Config, seen: Vec<bool>, scale: Scale, large: bool, today: Option<i64>) -> Chart fails { Bad }
pub fn day_of(y: i64, m: i64, d: i64) -> i64                   // days since 1970-01-01
/// The lines of a block with other values for `keys`, given as YAML that follows `key:`; an empty one takes the key out.
pub fn set_keys(lines: Vec<str>, keys: Vec<(str, str)>) -> Option<Vec<str>>
pub fn views_yaml(views: Vec<View>) -> str
/// Causal maps. `Config.causal` is set, and `reaches`, `base` and `under` work on it as on any other.
pub fn read_causal(text: str) -> Config fails { Bad }
pub fn collect_causes(c: Config, paths: Vec<str>, fields: |u64| -> Value, resolve: |str, str| -> Option<str>) -> (Graph, Causes) fails { Bad }   // more than `MOST_CAUSES` is `Bad`
pub fn Graph.settle(g: Graph, o: Causal, edges: Vec<Cause>) -> Placed                        // slow: every variable pushes every other
pub fn bow(a: Spot, b: Spot) -> Bow                            // the bent arrow between two boxes
```

### `core.tasks`: tasks and queries over them

```blood
pub struct Status { pub symbol: u32, pub name: str, pub next: u32, pub kind: Kind }
pub fn Settings.read(v: core.vault.Vault) -> Settings needs { std.sys.Fs } fails { BadSettings }   // the plugin's, or its defaults
pub fn Settings.status(s: Settings, symbol: u32) -> Status     // Unknown, to do, for one that has no name
pub fn Task.read(line: str, s: Settings) -> Option<Task>       // words, tags, priority and dates; `Day.Bad` is no real day
pub fn tasks_in(text: str, s: Settings) -> Vec<Task>           // not those in code or among the properties
pub fn ticked(line: str, s: Settings, today: i64) -> str fails { CannotTick }
pub fn Index.refresh(mut x: Index, v: core.vault.Vault, s: Settings, open: Vec<Open>, text: |u64| -> str) -> u64   // notes read
pub fn Query.read(text: str, s: Settings, path: str, today: i64) -> Query fails { BadQuery }   // `BadQuery` has the line and the reason
pub fn Query.run(q: Query, x: Index, s: Settings, today: i64) -> Found   // rows: names of groups, and tasks
```

### `core.graph`: notes and links, laid out

```blood
pub fn of_vault(v: Vault, centre: Option<u32>, depth: u32, seed: u64) -> Graph               // all notes without a centre
pub fn of_links(move all: Vec<Node>, links: Vec<(u32, u32)>, centre: Option<u32>, depth: u32, seed: u64) -> Graph
pub fn Graph.step(mut g: Graph) -> bool                        // moves everything a little; false once it rests
pub fn Graph.settle(mut g: Graph, most: u64)
pub fn Graph.is_resting(g: Graph) -> bool
pub fn Graph.warm(mut g: Graph, heat: f32)                     // lets it move again
pub fn Graph.rest(mut g: Graph)
pub fn Graph.hold(mut g: Graph, i: u32, x: f32, y: f32)        // a node in the hand, until `let_go`
pub fn Graph.let_go(mut g: Graph)
pub fn Graph.take_places(mut g: Graph, old: Graph)             // by path
pub fn Graph.neighbours(g: Graph, i: u64) -> [u32]
pub fn Graph.find(g: Graph, path: str) -> Option<u32>
pub fn Graph.bounds(g: Graph) -> (f32, f32, f32, f32)
pub fn Graph.nearest(g: Graph, x: f32, y: f32, reach: f32) -> Option<u32>
pub fn Graph.toward(g: Graph, i: u32, dx: f32, dy: f32) -> Option<u32>                       // for the arrow keys
```

### `core.git`: what Git says of a folder

```blood
pub fn status_args() -> Vec<str>
pub fn parse(out: str) -> Status                               // the output for `status_args`
pub fn at(dir: str) -> Option<Place>                           // the repository whose top folder is `dir`
pub fn around(dir: str) -> Option<(Place, str)>                // looks up from `dir`; the way back down
pub fn Place.trunk(p: Place) -> str                            // the branch of `origin/HEAD`
pub fn Place.doing(p: Place) -> (Doing, str)                   // an unfinished merge or rebase
pub fn Repo.of(s: Status, p: Place, trunk: str, doing: (Doing, str), folder: str, inside: str) -> Repo
pub fn Repo.mark(r: Repo, path: str) -> Option<Mark>           // of a file or folder, by its path in the vault
pub fn Repo.notes(r: Repo) -> Vec<str>                         // "2 changed", "34 behind"
```

### `core.outline`: a note's headings

```blood
pub struct Heading { pub line: u64, pub level: u8, pub text: str, pub shut: bool }   // text as read, without Markdown; `shut`: collapsed in a list
pub fn headings(b: Buffer) -> Vec<Heading>              // reads the whole note
pub fn at(all: Vec<Heading>, line: u64) -> Option<u64>  // the last one at or above `line`
pub fn follow(mut all: Vec<Heading>, b: core.buffer.Buffer, c: core.buffer.Change, turned: Vec<(u64, core.md.Line)>)   // after an edit; reads only the lines in `turned`
pub fn has_below(all: Vec<Heading>, i: u64) -> bool     // whether it can be collapsed
pub fn shown(all: Vec<Heading>, mut out: Vec<u64>)      // those that no collapsed one hides
pub fn keep_shut(mut all: Vec<Heading>, was: Vec<Heading>)   // for a list that was read again
```
