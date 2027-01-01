# Finding a note or folder

Press **⌘O** when you know part of the name. Type a slash to match the path. For example, `garden/plan` finds `Projects/Garden/Plan.md`. Move up and down to preview matches without opening a tab.

Folders that contain indexed notes also appear when you type. If a folder and a note share a name, add a trailing slash, like `Garden/`. A folder row says **Show only**. Click it or press Return to focus the sidebar on that folder. The keyboard goes to the file list and the current note stays open. Use the path above the list to go up or **×** to restore the full tree. Each workspace remembers its own folder.

On a wide window the preview shows the folder’s immediate children. Press ⇧Tab instead to restrict just the current search.

Press **⇧⌘F** for words in a title or note. The words can be in different parts of the note. Matching ignores case and accents. For example, `acao` matches `Ação`. Each result shows the matched text and its location. A wide enough window also shows the nearby section.

| Action | Keys |
| --- | --- |
| Preview a different result | ↑ or ↓ |
| Move a page | Page Up or Page Down |
| Open | Return |
| Open beside the current note | ⌘Return |
| Change scope | Tab |
| Choose any folder by name | ⇧Tab |
| Load more results when the count ends in `+` | ⌘↓ |
| Save or remove a text search | ⌘S |
| Return to text results after opening a note | ⌘[ |
| Go forward again | ⌘] |
| Leave a picker or return to its parent | Escape |

## Controlling the scope

Right-click a folder in the file list and choose **Search in folder…** to start a blank text search in that folder and its descendants. The file list keeps its current root.

**All folders** includes the entire indexed vault. Select a folder to search it and its descendants. Use **Folder…** to choose a different folder without losing your query. This leaves the file tree as it was.

To keep a large code directory out of daily searches, choose it and select **Hide from everyday**. The **Everyday** scope now skips it in both pickers. **All folders** still includes it, as do searches explicitly scoped to that folder. Existing links and link completion continue to work. To reverse the exclusion, choose that folder and select **Add to everyday**.

## Returning to results

Reopen ⇧⌘F to resume the last text search. **Clear** shows saved searches. Each saved search includes the query and scope. Opening one runs it against the current notes. To remove it, open it and choose **Unsave**.

The workspace file stores the last text query and selected path and line, saved queries, and excluded folders. It does not store preview text or the result list. Clearing a query leaves any saved copy intact.

## Implementation and tests

- `core/catalog.blood` builds matching keys for note names and folder paths once per vault generation. Empty queries and link completion use just the notes.
- `core/discovery.blood` defines vault-relative scope rules, excerpts and Markdown previews. `core/vault.blood` applies the scope before ranking and handles pagination.
- `app/discovery.blood` owns picker state, selection, and transitions. Results follow a note path and line across index changes. The numeric note ID is valid only within the snapshot that produced it.
- `app/discovery_draw.blood` owns layout, key bindings and pointer input. Previews use existing in-memory text. Narrow windows keep paths and line numbers and omit the preview column.
- `app/session.blood` serializes queries as JSON within the workspace format.

Run the focused tests from the project root. They use synthetic notes.

```sh
blood test core -k 'discovery '
blood test app -k 'discovery '
```
