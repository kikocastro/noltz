# Read a change

Open **Changes** (⌃⌘R) to read the working tree across the current vault. From a note, ⌃⌘D compares it with HEAD and ⌃⌘Y opens its committed history. The Worktrees reader uses the same desk when you choose Compare. A dirty local tab supplies the left side in that case.

New reviews start in rendered **Split**. Choosing **Inline** or **Split** saves that layout across launches. Use **… → Reading options** for source or a single version. Before and After leave the layout preference alone. A code file automatically uses source in your preferred layout. Resume restores the saved session mode.

**Review & next** marks the displayed pair and opens the next pending file in the filtered list, wrapping once. A collapsed group reopens to show the file. **R** toggles the mark without advancing. **Undo review** removes the current mark. A file without a safe text preview stays pending. Use **J** to move on.

## Try it on a Mac

Run `scripts/preview-review-mac.sh` from the repository. It creates a new, locally signed **Noltz Review** and an isolated, read-only notebook. It prints paths to the bundle, private state and a CLI wrapper. Use that wrapper in place of `noltz` below to address the preview. The installed app keeps its shortcut and file associations.

1. Read **A night on the ferry**. Check the departure time, renamed heading, reopened task and the destination behind “blue route”. Click any changed line. Press 1 for Inline, 3 for rendered Split and 6 for Split source.
2. Select **Soundings** to inspect properties, a moved section and a diagram. In Split, compare the two Mermaid drawings and the syntax-highlighted Python blocks. Before and After show one version at a time. The tracked view shows their source.
3. Choose **Local changes → Advanced comparison → All worktrees**. Filter with ⌘F and type `agent/signals`. Look for overlap with `agent/tides`. The two copies of the ferry note in Atlas and Print have independent identities.
4. Type C and enter feedback. Use **… → Feedback** to see outstanding comments. **… → Copy → All feedback** copies a Markdown prompt for every unresolved comment in this support directory. Check it before sharing. Only you decide where to paste it.
5. Press R on a document, move to another, close the desk and run **Resume review** in ⌘P. You can also restart the app first. Marking a document never changes Git.
6. In the editor, press ⌘O, type `Recordings/` and press Return. Drag the sidebar edge. Right-click a note's text and choose **Copy path**. The top of the tree has a control to return to all folders.

Run `python3 scripts/review-demo.py check /absolute/path/to/Demo` after reviewing to compare the fixture, including Git files, with the original snapshot. A successful review leaves it untouched.

## Keys

| Keys | Action |
|---|---|
| J / K or → / ← | Next / previous file or revision |
| N / P or ↓ / ↑ | Next / previous changed row |
| 1 through 6 | Inline, Source, Split, Before, After, Split source |
| G | Group the current diff by checkout and folder, or return to its original order |
| B | Browse branches and worktrees. Type to filter and use arrows and Return to review. |
| F, ⌘F | Toggle file queue, filter the current list |
| O | Jump to a changed section |
| C, ⌘C | Comment on selected row, copy its exact original lines with diff signs |
| R, ⌘R | Toggle reviewed, refresh from local storage |
| H | Follow this note through local commits and renames |
| Esc | Back from options or review |
| ⌘O, ⌘P | Quick open, command palette |

Most comparisons group by folder automatically. File history stays chronological. Click a group to collapse or expand it. The folder icon selects the grouping, and the filter icon selects a file category. Each folder shows the number of matching files. The header stays visible as you scroll through long groups. Filters update the counts. Two checkouts with the same folder path stay separate. Press G to restore the original order and keep the selected document.

Press Tab or ⌘F to type in the file list. Up and Down skip collapsed folders. Return goes back to the document, and Escape clears the query before leaving search. Search matches all words against the path, project, branch, status, commit, subject, author and date when available. Choose **All files** and clear the query to reset. Generated and asset groups use filename heuristics. Nothing starts excluded. The queue names the checkout and reports changes that affect the same path in other worktrees of that repository.

**Split** aligns the two rendered pages and lets the taller paragraph set the height. Changed link destinations stay explicit. White space alongside a moved section keeps the next section aligned. **Split source** shows exact line pairs. Rendered Split, Before and After keep full document context. Use **…** for two or six lines of context in Inline, Source or Split source, formatting folds in Inline and copy actions. Clicking a folded row restores the full document. Source and Split source keep markers, changes in line endings and visible substitutes for controls, including ␍ for CR, ⇥ for tab and · for a trailing space. Use **Copy entire before** or **Copy entire after** for the original bytes as text. Source is a line comparison of the two snapshots. It is not a patch for applying with Git.

## Branches and worktrees

In Changes press **B** or choose **Branches & worktrees** in the comparison menu. A branch with a linked worktree appears once. **Include local edits** prefers its disk version when available. **Commits only** shows local branches. Try typing `agent/signals` and switching between the two to see different versions of **Mix notes**.

- **Review** or Return keeps the current workspace open. A linked checkout compares its fork with the home checkout against its disk. Other branch tips compare from their fork with HEAD. For the current branch the menu shows the selected local base or its latest commit. **Two revisions** compares tips directly.
- **Open…** shows a second confirmation with the destination or branch and revision. Opening a registered worktree visits its actual folder. Creating a local checkout materializes that branch with its reachable history in a fresh private repository in application support. The copy has no remote or shared object store. Each visit creates a separate copy. It does not update when an agent edits the original. Neither option switches or cleans an existing checkout.
- New workspaces open read-only. An existing workspace retains its settings. Pending edits or a capture block switching. Noltz opens the matching path when available. Press **⌃⌘O** and Return to go back. Deleting a workspace keeps its files on disk.
- Discovery is limited to 128 worktrees and 512 local branches. A branch checkout needs a private support directory outside the source checkouts and a complete local history. Limits are 30,000 files, 256 MiB expanded and a 64 MiB history bundle. Symlinks, submodules, changed refs, unsafe paths and timeouts can prevent opening. A cancelled or failed checkout can leave a private directory. Review alone never creates one.

## Choose a comparison

| Scope | Left | Right |
|---|---|---|
| Working tree | HEAD or empty on an unborn branch | Local disk, including untracked files |
| Staged | HEAD | Index |
| Unstaged | Index | Disk |
| Unsaved | Disk | Open editor snapshot, including unsaved edits |
| Worktrees | Home HEAD for the home checkout, otherwise local merge base | Each checkout's disk |
| Other checkout | Disk in the named linked checkout | Disk here |
| Since fork | Merge base of the selected base and tip | Tip, default HEAD |
| Two revisions | First tip | Second tip |
| Commit or history | First parent, or empty at a root commit | Selected commit |
| Since checkpoint | Saved HEAD on the same checkout and branch | Disk including subsequent commits and dirty edits |

**Since last review** uses the HEAD recorded when every listed file in a local working comparison was marked reviewed. It includes newer commits and current disk edits, with **Remaining** selected to omit already reviewed file pairs. Finishing that list advances the automatic checkpoint. Partial listings, single-file comparisons and unborn branches do not set it. Select the comparison menu to browse history or open **Advanced comparison** for staged changes, ranges and other checkouts.

**Save HEAD checkpoint** sets a local starting point for the selected checkout. It never marks individual changes reviewed. A missing or rewritten ancestor requires a new comparison. **Remaining** uses the actual version of each file pair, so an edit reappears even when HEAD is unchanged. Open files are rechecked every few seconds. Refresh the list to discover new files.

Today, Yesterday and Last 7 days list committed changes by committer date. Statements about containment use local ancestry. A squash or an unfetched remote merge can give a different answer. **Find text in history** reports changes in the count of an exact single-line phrase, including removal and introduction. A repeated sentence has no unique attribution. A count-preserving move stays out of these results.

## Agent handoff

```sh
noltz diff "/absolute/path/Plan.md"
noltz diff "/absolute/path/Plan.md" --history
noltz diff "/absolute/path/Plan.md" --staged
noltz diff "/absolute/path/Plan.md" --unstaged
noltz diff "/absolute/path/Plan.md" --worktree "/absolute/path/other-checkout"
noltz review "/absolute/path/agent-checkout" --base main
noltz review "/absolute/path/checkout" --base main --to agent/notes
noltz review "/absolute/path/checkout" --from main --to agent/notes
noltz review "/absolute/path/checkout" --worktrees
noltz review --commit abc1234
```

With no checkout argument, review uses the sender's working directory. Use an absolute checkout root to review a whole repository. An external comparison leaves the active vault open. **Open note** navigates to the file on disk if present. A file outside the active vault opens read-only.

## Boundaries

- Git runs only against local data. Working copies are compared as raw bytes. Filters, line ending conversion and large file pointers can make this differ from Git status.
- The desk does not fetch pictures, execute tasks, or follow links while reading a historical document. A disk review can flag unresolved new local Markdown and image paths. Checks are limited to 128 explicit targets, up to 16 per line, and skip bare wiki names. Historical references are not verified.
- Limit of 10,000 rows, 200 commits, 2 MiB and 65,536 lines per side, 90,000 combined lines, and 32 KiB per line for interactive text. The history text search stops at 64 pairs, 32 MiB or a time budget between reads. Partial results show a notice. Binary and unsafe files appear without a text preview.
- Comments are tied to the selected aligned row, saved with a short excerpt and immutable reference. They do not automatically move after edits. Review state lives in `reviews.json` in the private support directory. Resume remembers the last ordinary comparison, filter, mode, selected row and top line. Transient buffers and phrase searches are excluded. No background export or sync.
- The editor's separate save-conflict sheet still has its own comparison and write decisions. The review desk cannot resolve conflicts or write a note.

## Design references

The queue combines [GitHub's file review progress](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/reviewing-proposed-changes-in-a-pull-request), [GitLab's file filters](https://docs.gitlab.com/user/project/merge_requests/changes/) and [Kaleidoscope's collapsible changeset list](https://kaleidoscope.app/help/docs/changeset-window). [Word's tracked changes](https://support.microsoft.com/en-us/word/training/track-changes-in-word) and [Typora's source toggle](https://support.typora.io/Shortcut-Keys/) informed the reading modes. [VS Code's aligned changes](https://code.visualstudio.com/updates/v1_81), [Zed's multi-file review](https://zed.dev/docs/ai/agent-panel) and [Obsidian's history](https://obsidian.md/help/sync/version-history) informed context folding, keyboard navigation and a timeline that appears only on request.
