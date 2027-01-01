---
tags: [guide]
---
# Welcome to Noltz

This page is a **live preview**: put the caret on any line and its Markdown appears. Move away and it reads as *finished text* again.

## Try these

- [ ] Click this box to finish the task
- [ ] Press ⌘O and type a few letters of a note's name
- [ ] Press ⇧⌘F and search for "ação"
- [x] Open the app

Type two square brackets to link a note, like [[Keyboard tour]] or [[Projects/Garden plan|the garden plan]]. Links to notes that don't exist yet, like [[Something new]], create them when you click.

> Notes are plain `.md` files in a folder you own. Nothing else is stored in it.

### Formatting

You can use **bold**, *italic*, ***both***, ~~strikethrough~~, ==highlight==, `inline code`, #tags/nested and links such as [the Blood website](https://blood-lang.org).

1. Lists continue when you press Return
2. An empty item ends the list
   - Tab nests an item

```blood
pub fn hello(name: str) -> str {
    "Olá, $name!"
}
```

---

Next: [[Keyboard tour]]

## A diagram

```mermaid
flowchart LR
  A[Type] --> B{Paused?}
  B -->|yes| C[Saved]
  B -->|no| A
```
