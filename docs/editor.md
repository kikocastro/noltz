# Editing a note

Press **⌘N** to create a note or **⌘O** to open one. Noltz saves your edits to the Markdown file after a short pause. **⌘S** saves immediately. If another app changes the same file, [compare the two versions](persistence.md#recovery) before deciding which to keep.

## Format text

Type Markdown directly or type `/` at the start of a line to choose a block. Noltz hides formatting marks as you type. **⌃⌘M** reveals them on the current line. Select text to show the formatting toolbar, or use these shortcuts.

| Format | Keys |
| --- | --- |
| Bold, italic or inline code | ⌘B, ⌘I, ⌘E |
| Strikethrough or highlight | ⇧⌘X, ⇧⌘H |
| Add or change a link | ⌘K |
| Paste plain text | ⇧⌘V |

Use `> [!tip] Title` to start a callout. Type three backticks and Return to start a code block. Click the language above the block or press **⌃⌘L** to change it. Some fenced blocks display [diagrams or maps](diagrams.md).

## Link notes and images

Type `[[` to pick a note. A link such as `[[Garden plan#Watering|Watering]]` shows the label *Watering* and opens that heading. Following a missing note link asks you to confirm the new path. Press **⇧⌘B** for backlinks or **⌘[** to go back.

Use `![[Garden plan#Watering]]` to display that section inside another note. Click the preview to edit the original. You can also embed a whole note or a local image, for example `![[photo.png|300]]`. Long embeds show a link to the rest. Individual block references such as `#^id` are unsupported.

Pasting an image copies it into the notebook’s `attachments` folder. Dropping an image already in the notebook links to it. **⌘Z** removes the inserted text and leaves the image file in place. To turn selected words into a link, paste a web address over them.

## Move and fold blocks

Drag a block by its margin handle or click the handle for actions. A folded heading moves with its section. Press **Escape** to cancel a drag.

From the text, press **Escape** to select a block. Use **⇧↑** or **⇧↓** to extend the selection, **⌥↑** or **⌥↓** to move it, and **Return** to resume typing. **Tab** and **⇧Tab** change list indentation.

Click the arrow beside a heading or list item to fold it, or press **⌥⌘F**. Use **⌃⌘[** to fold everything and **⌃⌘]** to unfold it. Folds affect your view only. An edit that would affect hidden lines can unfold them first and wait for you to repeat it.

## Edit properties and tables

Front matter appears as fields above the note. Click a value or press **⌥⌘P** to edit it. **⇧⌘A** adds a property. Click a property name to edit its Markdown directly, including nested values. **⇧⌘P** folds or unfolds the properties in this note. **⌃⌘P** changes the default.

In a table, **Tab** advances to the next cell and adds a row at the end. **Return** moves down. Drag to select several cells, then copy them as Markdown or paste cells from a spreadsheet. Right-click a cell to manage rows, columns, alignment or sorting. Sorting changes the file. **⌘Z** restores the previous order.

Columns fit their text. Drag a column's right border to set its width, and double-click the border to fit it again, or use **Table: fit columns to text** for the whole table. Once the table fills the page, widening a column takes from the ones to its right. **Escape** cancels a drag. Markdown has no place for column widths, so they are kept with the app's settings on this Mac: the note's bytes stay as they are. [On Android](android.md#using-it), widths last until the app closes.

## Collect tasks from several notes

Try this block in the [sample notebook](../README.md#try-it).

````markdown
```tasks
not done
path includes Projects
group by filename
```
````

Click a task to open its source. **Checking a box changes the source note.** Press **⌥⌘Z** to undo the last tick from a list. With the caret in the block, **⇧⌘↩** opens a filterable list.

Noltz supports a subset of Obsidian Tasks queries. An unsupported line shows an error. Repeating tasks can appear in the list but cannot be completed there. Regular expressions, function filters and dependencies are unsupported.

## Rename, move or remove notes

Use **⇧⌘R** to rename, **⇧⌘M** to move or **⇧⌘⌫** to delete a note. A deleted note or folder goes to the macOS Trash, and **⌥⌘Z** brings it back. Review the proposed link changes before applying them. **⌥⌘Z** also undoes a rename or move. **⌘Z** undoes text edits.

For files missing from the sidebar, press **⌥⌘U** to see skipped files and the reasons, including unsupported encodings and symbolic links.
