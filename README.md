# Noltz

Noltz is an English-language Markdown editor for macOS and Android. Open a folder of plain `.md` files, follow links between notes and edit tasks and tables directly on the page. On Mac, if you use Git, you can compare formatted notes across revisions or read a draft in another worktree.

![Noltz showing the sample notebook, a Markdown note and its table of contents](docs/images/noltz.png)

## Try it

**Android 13 or later.** [Build the Android app](docs/android.md) to edit Markdown offline, preview a note and search a local folder.

**Apple silicon Mac.** You need macOS 15+, Xcode Command Line Tools 16.3+, Git, Python 3 and [Blood](https://blood-lang.org) 0.0.28.

```sh
git clone https://github.com/kikocastro/noltz.git
cd noltz
# Skip this line if Blood is already installed.
./scripts/install-blood.sh
export PATH="$HOME/.blood/bin:$PATH"
./scripts/preview-mac.sh
```

**Noltz Preview** opens a fresh sample notebook with separate settings. In **Start here**, click **Watering** to jump to a section in **Garden plan**. Try **⇧⌘F** to search for `Saturday`, or **⌘P** to find a command.

**Noltz autosaves.** While it’s still early, use a copy of your notes or open a folder read-only after quitting the preview.

```sh
./target/noltz --read-only "/path/to/your/notes"
```

## Learn more

- [Editing](docs/editor.md) · [Navigation](docs/navigation.md) · [Search](docs/search.md)
- [Daily notes](docs/daily-notes.md) · [Diagrams](docs/diagrams.md) · [Capture and recovery](docs/persistence.md)
- [Git review](docs/review.md) · [Worktrees](docs/worktrees.md)

Written in [Blood](docs/blood.md). Start with [the architecture](docs/architecture.md) for a tour of the code or [benchmarks](docs/benchmarks.md) to measure it.

[MIT license](LICENSE)
