# Daily notes and templates

Press **⌘J** to open today’s note. With the default settings, Noltz creates a file such as `Daily/2027-01-01.md` on the first visit that day. If `Templates/Daily.md` exists, Noltz uses it to populate the new note.

## Try a template

Save this text as `Templates/Daily.md` in a disposable notebook.

```markdown
# {{date:dddd D MMMM}}

## Plan
- [ ] Choose one task

## Log
- {{time:HH:mm}} Started the day
```

Press **⌘J**. If today’s note already exists, use **⇧⌘I** and pick the template to insert it at the caret. Templates accept `{{title}}`, `{{date}}`, `{{time}}` and custom date or time formats. Unrecognised placeholders stay as written.

To send [Quick Capture](persistence.md#quick-capture) entries to the daily note, leave the destination folder blank when prompted.

## Change the defaults

Press **⌘,** in the editor to see the settings for this folder. You can choose to create `.noltz.json` in the folder. Without it, Noltz uses the folder’s Obsidian Daily Notes and Templates settings when available. Otherwise it uses these defaults.

```json
{
  "dailyFolder": "Daily",
  "dailyFormat": "YYYY-MM-DD",
  "dailyTemplate": "Templates/Daily",
  "templateFolder": "Templates"
}
```

Changes apply the next time you run a command. A slash in the date format creates subfolders. For instance, `YYYY/MM/YYYY-MM-DD` groups notes by year and month. Put literal words in brackets, as in `[Week of] D MMMM`.

| Component | Tokens |
| --- | --- |
| Year | `YYYY YY` |
| Month | `MMMM MMM MM M` |
| Day and weekday | `Do DD D dddd ddd` |
| Time | `HH H hh h mm m ss s A a` |

Month and weekday names are in English.
