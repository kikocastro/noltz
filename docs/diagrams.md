# Diagrams and maps

## Draw a flowchart

Paste this into a note, then move the caret outside the fenced block.

````markdown
```mermaid
flowchart LR
  A[Type] --> B{Paused?}
  B -->|yes| C[Saved]
  B -->|no| A
```
````

Click the source button in the corner to edit the text alongside the preview. Click the drawing or press **⇧⌘↩** inside its block to enlarge it. In the larger view, **⌘C** copies an image and **⇧⌘C** copies SVG. Press Return to edit the source.

Noltz renders flowcharts, sequence, state, class and pie diagrams locally. Other diagram types and drawings with more than 200 boxes stay as code. A syntax error leaves the source visible with an explanation.

## Explore links

Press **⌥⌘G** to see links to and from the current note. Use **1**, **2** or **3** to choose how many links to follow, or **0** for the entire notebook. Click a note to open it. **⌘[** returns to the previous note.

Drag the background to pan. Pinch or hold Command while scrolling to zoom. Use the arrows to select a note, Space to centre it and Return to open it. Missing notes are omitted.

## Build maps from note properties

Noltz reads the `mindmap` and `causalmap` blocks used by the Markdown Mindmap plugin for Obsidian.

- **Mind maps** display linked notes as cards. The `from:` paths start at the notebook root. For a nested notebook, Noltz also checks enclosing folders. Select a card to see related notes and use **−** or **+** to collapse or expand a branch. Blocks with `gantt` or `kanban` settings also offer a timeline or board. A map can contain up to 4,000 cards.
- **Causal maps** use `folders:` to select notes and `affects: [{ to, sign, loops }]` to describe arrows. Negative arrows are dashed. A loop with an odd number of negative arrows is balancing. An even number makes it reinforcing. A map can contain 1,000 variables and display up to 64 loops of at most 12 variables each.

Open the panel at the lower left for search and filters. Press **⇧⌘↩** inside a block to enlarge it. Dragging a map’s edge changes the dimensions stored in that block. It leaves the notes represented by the map alone.
