#!/usr/bin/env python3
"""Generate a synthetic Markdown vault for measuring Noltz.

    tools/gen_vault.py OUT --notes 4000 --mb 40 --seed 1

The same arguments always give the same files. OUT must be missing or empty. The text is made up
from word lists; no real note is read.
"""
import argparse
import random
import sys
from pathlib import Path

WORDS = """
a o de que em para com uma os no se na por mais as dos como mas foi ao ele das tem seu sua ou ser
quando muito nos já está eu também só pelo pela até isso ela entre era depois sem mesmo aos ter seus
ação coração São você não amanhã reunião decisão versão código memória índice página título português
the of and to in is that for it with as was on be at by this have from or one had not but what all
were when we there can an your which their if do will each how them then she many some so these would
project meeting design editor window keyboard folder search system network memory release build test
Émile naïve façade über größer señor año Ångström café résumé
""".split()
TAGS = ["#projeto", "#ideia", "#reunião", "#work", "#área/saúde", "#later", "#livro", "#2026/plan"]
FOLDERS = ["Diário", "Projetos", "Projetos/Noltz", "Projetos/Casa", "Pesquisa", "Pesquisa/Física",
           "Reading", "Reading/2026", "Work", "Work/Meetings", "Work/Meetings/Weekly", "Área pessoal"]


def make_paths(rng, count):
    """Distinct paths, some sharing a title across folders so links are ambiguous."""
    paths, seen = [], set()
    while len(paths) < count:
        folder = rng.choice(FOLDERS + [""])
        title = "README" if rng.random() < 0.003 else " ".join(rng.choices(WORDS, k=rng.randint(1, 3))).capitalize()
        path = f"{folder}/{title}" if folder else title
        if path.lower() in seen:
            path += f" {len(paths)}"
        seen.add(path.lower())
        paths.append(path)
    return paths


def link(rng, paths):
    path = rng.choice(paths)
    title = path.rsplit("/", 1)[-1]
    kind = rng.random()
    if kind < 0.5:
        return f"[[{title}]]"
    if kind < 0.65:
        return f"[[{path}|{rng.choice(WORDS)}]]"
    if kind < 0.75:
        return f"[[{title.lower()}#Notes]]"
    if kind < 0.8:
        return f"[[Missing {rng.randint(1, 999)}]]"
    return f"[{rng.choice(WORDS)}](/{path.replace(' ', '%20')}.md)"


def sentence(rng, paths):
    words = rng.choices(WORDS, k=rng.randint(6, 22))
    i = rng.randrange(len(words))
    roll = rng.random()
    if roll < 0.08:
        words[i] = link(rng, paths)
    elif roll < 0.13:
        words[i] = f"**{words[i]}**"
    elif roll < 0.16:
        words[i] = f"`{words[i]}[0]`"
    elif roll < 0.18:
        words[i] = rng.choice(TAGS)
    return " ".join(words).capitalize() + "."


def block(rng, paths):
    roll = rng.random()
    if roll < 0.12:
        return "#" * rng.randint(2, 4) + " " + " ".join(rng.choices(WORDS, k=3)).capitalize()
    if roll < 0.24:
        return "\n".join(f"- [{rng.choice(' x')}] {sentence(rng, paths)}" for _ in range(rng.randint(2, 6)))
    if roll < 0.36:
        return "\n".join(f"{'  ' * rng.randint(0, 2)}- {sentence(rng, paths)}" for _ in range(rng.randint(2, 6)))
    if roll < 0.41:
        rows = [" | ".join(rng.choices(WORDS, k=3)) for _ in range(rng.randint(2, 8))]
        return "\n".join(["| A | B | C |", "|---|---|---|"] + [f"| {row} |" for row in rows])
    if roll < 0.45:
        return "```python\n" + "\n".join(f"x{i} = [[{i}]]" for i in range(rng.randint(2, 9))) + "\n```"
    if roll < 0.49:
        return "> " + sentence(rng, paths)
    return " ".join(sentence(rng, paths) for _ in range(rng.randint(2, 7)))


def make_note(rng, paths, path, size):
    parts = []
    if rng.random() < 0.4:
        parts.append(f"---\ntags: [{rng.choice(TAGS)[1:]}]\ncreated: 2026-{rng.randint(1, 12):02}-{rng.randint(1, 28):02}\n---")
    parts.append("# " + path.rsplit("/", 1)[-1])
    length = sum(len(part.encode()) + 2 for part in parts)
    while length < size:
        parts.append(block(rng, paths))
        length += len(parts[-1].encode()) + 2
    return "\n\n".join(parts) + "\n"


def main():
    parser = argparse.ArgumentParser(description="Generate a synthetic Markdown vault.")
    parser.add_argument("out", type=Path, metavar="OUT")
    parser.add_argument("--notes", type=int, default=4000)
    parser.add_argument("--mb", type=float, default=40)
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()
    if args.notes < 1 or args.mb <= 0:
        parser.error("--notes and --mb must be positive")
    if args.out.exists() and (not args.out.is_dir() or any(args.out.iterdir())):
        sys.exit(f"{args.out} exists and is not an empty folder; refusing to write there")

    rng = random.Random(args.seed)
    paths = make_paths(rng, args.notes)
    # Real vaults have many short notes and a few long ones.
    weights = [rng.lognormvariate(0, 1) for _ in paths]
    scale = args.mb * 1_000_000 / sum(weights)
    total = 0
    for path, weight in zip(paths, weights):
        data = make_note(rng, paths, path, weight * scale).encode()
        file = args.out / f"{path}.md"
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
        total += len(data)
    print(f"{len(paths)} notes, {total / 1_000_000:.1f} MB in {args.out}")


if __name__ == "__main__":
    main()
