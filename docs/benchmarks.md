# Measuring performance

Use a fresh synthetic notebook. The [generator](../tools/gen_vault.py) accepts a missing or empty directory and creates the same files for a given seed. From the repository root, build a release executable and run the measurements.

```sh
blood build app.main -o target/noltz
notes=$(mktemp -d "$PWD/target/bench.XXXXXX")
python3 tools/gen_vault.py "$notes" --notes 4000 --mb 40 --seed 1
./target/noltz --bench "$notes"
./target/noltz --bench "$notes" graph
```

## Historical sample

An earlier run on an Apple silicon Mac with the default 4,000 notes (about 41 MB) and a longest note of 2,624 lines opened the vault in 577 ms.

| Action | Median | 99th percentile |
|---|---|---|
| Key press to finished frame | 1.15 ms | 3.25 ms |
| Scroll frame | 1.17 ms | 3.09 ms |
| Search all notes | 2.53 ms | |
| Quick Open | 0.08 ms | |

The search rows cover eight queries. That sample is too small for a useful 99th percentile. Disk, display, font caches and active applications can change these times.
