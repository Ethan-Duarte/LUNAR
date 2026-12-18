"""Read-only similarity audit of a LUNAR tree against a pinned GitHub ZIP.

Does not execute upstream code. Equality and lexical overlap are review prompts.
No materiality, authorship, copyright or licensing verdict is inferred.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[3]
REF = "707b035fccbc7829c5ee4cf539c17f0d2d9bb652"
LANGUAGES = {".ts", ".tsx", ".css", ".py", ".js", ".mjs", ".cjs",
             ".html", ".bat", ".ps1", ".sh", ".glsl", ".frag", ".vert"}
EXCLUDED = {".git", ".venv", ".pytest_cache", "node_modules", "__pycache__",
            "dist", "build", "coverage", "development", ".cache", "direct_sources",
            "validation_cache", "portable-build", "app", "preview-root", ".validation-env"}
MINIMUM = 24
# Deliberately approximate. Preserve identifiers and punctuation. Formatting and
# most JS/CSS comments do not contribute. This is not an AST or semantic diff.
LEXEMES = re.compile(r"""(?P<comment>//[^\n]*|/\*.*?\*/)|[\w$]+|[^\s]""", re.S)


def tokens(data):
    return [m[0] for m in LEXEMES.finditer(data.decode("utf-8", errors="replace"))
            if not m.group("comment")]


def windows(sequence):
    for start in range(len(sequence) - MINIMUM + 1):
        yield start, tuple(sequence[start:start + MINIMUM])


def reference_index(zip_path):
    files = defaultdict(list)
    overlaps = defaultdict(list)
    with ZipFile(zip_path) as archive:
        if archive.comment.decode() != REF:
            raise ValueError("Expected the GitHub source archive for " + REF)
        for entry in archive.infolist():
            if entry.is_dir():
                continue
            name = entry.filename.split("/", 1)[1]
            data = archive.read(entry)
            files[sha256(data).hexdigest()].append(name)
            if Path(name).suffix not in LANGUAGES:
                continue
            for start, window in windows(tokens(data)):
                overlaps[window].append((name, start))
    return files, overlaps


def longest_shared(sequence, lookup):
    # Count contiguous windows along a common source-to-reference offset.
    best = 0
    origin = None
    previous = {}
    for start, window in windows(sequence):
        current = {}
        for name, ref_start in lookup.get(window, ()):
            key = (name, ref_start - start)
            length = previous.get(key, MINIMUM - 1) + 1
            current[key] = length
            if length > best:
                best, origin = length, name
        previous = current
    return {"longest_token_run": best, "reference": origin} if best else {}


def audit(zip_path, base):
    exact_files, matches = reference_index(zip_path)
    inventory = {}
    for file in sorted(base.rglob("*")):
        relative = file.relative_to(base)
        if set(relative.parts).intersection(EXCLUDED) or not file.is_file():
            continue
        code = file.suffix in LANGUAGES
        # Stream large rasters, including optional multi-gigabyte source data.
        hasher = sha256()
        with file.open("rb") as stream:
            for block in iter(lambda: stream.read(1 << 20), b""):
                hasher.update(block)
        digest = hasher.hexdigest()
        exact = exact_files.get(digest)
        if not code and not exact and relative.parts[:2] != ("frontend", "public"):
            continue
        record = {"sha256": digest}
        if exact:
            record["byte_match"] = exact
        if code:
            record.update(longest_shared(tokens(file.read_bytes()), matches))
        inventory[relative.as_posix()] = record
    return {
        "source": "https://github.com/daniel27-space/lunar-navigator/tree/" + REF,
        "reference_zip_sha256": sha256(zip_path.read_bytes()).hexdigest(),
        "minimum_token_run": MINIMUM, "code_extensions": sorted(LANGUAGES),
        "excluded_path_components": sorted(EXCLUDED),
        "file_count": len(inventory),
        "byte_matches": sum("byte_match" in rec for rec in inventory.values()),
        "lexical_hits": sum("longest_token_run" in rec for rec in inventory.values()),
        "files": inventory,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--tree", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("inventory.json"))
    args = parser.parse_args()
    report = audit(args.archive, args.tree)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf8")
    print({k: report[k] for k in ("file_count", "byte_matches", "lexical_hits")})
    for path, rec in report["files"].items():
        if rec.get("longest_token_run"):
            print(path, rec["longest_token_run"], rec["reference"])


if __name__ == "__main__":
    main()
