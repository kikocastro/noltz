# Working with the pinned Blood toolchain

## Build on a Mac

On an Apple silicon Mac with macOS 15+, Xcode Command Line Tools 16.3+, Git and Python 3, run these from the repository root.

```sh
# Only on a fresh install. The installer refuses to overwrite ~/.blood.
./scripts/install-blood.sh
export PATH="$HOME/.blood/bin:$PATH"
blood --version
blood check
blood test
./scripts/package-mac.sh
```

The installer verifies the archive checksum. Packaging copies the license notices from the pinned toolchain in `~/.blood/toolchains/`. With release credentials unset, it builds a locally signed `target/Noltz.app`. Open it in Finder and choose **Open folder…**. See [Releasing](releasing.md) for distribution builds.

For a disposable notebook, run `./scripts/preview-mac.sh` instead of packaging. It creates a new notebook, Git worktree and support directory under `target/preview.*` on each run. See the [quick start](../README.md#try-it).

## Language notes

Use the version in `workspace.blood`. Start with `blood guide std`, `blood guide language` or `blood guide ui`. Run `blood map --sig 'std.text.*'` to find a function and `blood show std.sys.Stat` to inspect it. The toolchain also ships a guide under `~/.blood/default/share/skill/`.


- No `let mut`: `let` is mutable. Parameters are read-only unless `mut`/`move`.
- `s[a..b]` borrows. To store it: `let t = s[a..b].clone()` first, then assign.
- `v.on_input { move e => .. }` needs `move`.
- Byte loops: take `let b: [u8] = s` once, then index `b`.
- `v[i]` traps out of range. `v.get(i)` clones.
- A view passed where `str` is stored fails with `view_escapes`: add `.to_owned()`, or take `[u8]`.
- `f(mut b, b.sel)` is refused as aliasing: `let s = b.sel` first.
- `"$a"` interpolates. Use raw strings (`r"$$x$$"`) in Markdown tests.
- Keys declared behind an overlay do not fire while it is open. Declare them inside it too.
- Text measured with host 0 gets rough widths: go through `State.use_host`.
- `core` tests: `provide { std.sys.SystemFs }` with `std.r#test.TempDir.new_in("/tmp", "noltz")`. `MemFs` does not update times on write.
- `Scene.input_with` rejects handlers that use services. See `Rig` in `app/rig_tests.blood`.
