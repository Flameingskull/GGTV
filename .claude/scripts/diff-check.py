#!/usr/bin/env python3
"""Standing rule 1 and the usual CI-killers, checked mechanically before a build's review.

So the reviewer reads full hunks only where this flags something, instead of the whole diff again. It reads the diff
and reports; it changes nothing. A pass is not a review: it proves only that these named mistakes aren't there.

  python -I .claude/scripts/diff-check.py                         # the working tree (untracked files too) against origin/main
  python -I .claude/scripts/diff-check.py --base <ref>            # ... against a stage's base ref
  python -I .claude/scripts/diff-check.py --base <ref> --head <ref>   # one commit range
  python -I .claude/scripts/diff-check.py --diff-file <patch>     # a saved patch

Problems (exit 1):
  - a keystore or key file added; a line that looks like a secret;
  - a line matching a `protected` rule in .claude/project.json touched (added or removed) in its paths;
  - an added line matching a `forbidden` rule in .claude/project.json, in its paths and outside its exceptions.

The project-specific checks live in .claude/project.json, so this script stays generic. Checks that need real parsing
(a database version bumped without its migration step, a resource id that doesn't exist) are added here when the stack
needs them, as their own functions, named in this docstring.

Prints at most 15 lines; the full list goes to nimbalyst-local/diff-check.txt. Standard library only; run with `python -I`.
"""
import fnmatch
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
with open(os.path.join(ROOT, ".claude", "project.json"), encoding="utf-8") as _f:
    PROJECT = json.load(_f)
KEY_FILE = re.compile(r"\.(keystore|jks|p12|pfx|pem|key)$", re.I)
SECRET = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{30,}")
ASSIGNED = re.compile(r"(?i)(password|secret|token|api[_-]?key)\s*[:=]\s*[\"'][^\"'$]{6,}[\"']")
CONFIG_SUFFIXES = (".yml", ".yaml", ".json", ".toml", ".ini", ".cfg", ".properties", ".env", ".gradle", ".gradle.kts")


def git(*args):
    done = subprocess.run(["git", "-C", ROOT, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if done.returncode != 0:
        raise SystemExit(f"diff-check: git {' '.join(args[:3])} failed: {done.stderr.strip()[:300]}")
    return done.stdout


def option(name):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv and sys.argv.index(name) + 1 < len(sys.argv) else None


def matches(path, globs):
    return any(fnmatch.fnmatchcase(path, g) or fnmatch.fnmatchcase(path, g.replace("**/", "")) for g in globs or [])


def parse(diff):
    """path -> {"added": [(line number, text)], "removed": [text]}"""
    files, current, line_number = {}, None, 0
    for raw in diff.splitlines():
        if raw.startswith("diff --git"):
            current = None
        elif raw.startswith("+++ "):
            path = raw[4:].strip()
            if path == "/dev/null":
                current = None
                continue
            current = files.setdefault(path[2:] if path[:2] in ("b/", "a/") else path, {"added": [], "removed": []})
        elif raw.startswith("@@") and current is not None:
            match = re.match(r"@@ -\d+(?:,\d+)? \+(\d+)", raw)
            line_number = int(match.group(1)) if match else 0
        elif current is not None and raw.startswith("+") and not raw.startswith("+++"):
            current["added"].append((line_number, raw[1:]))
            line_number += 1
        elif current is not None and raw.startswith("-") and not raw.startswith("---"):
            current["removed"].append(raw[1:])
        elif current is not None and raw.startswith(" "):
            line_number += 1
    return files


def read(path):
    full = os.path.join(ROOT, path)
    if not os.path.isfile(full):
        return ""
    with open(full, encoding="utf-8", errors="replace") as f:
        return f.read()


def main():
    base = option("--base") or "origin/main"
    head = option("--head")
    patch = option("--diff-file")
    if patch:
        with open(patch, encoding="utf-8", errors="replace") as f:
            files = parse(f.read())
        scope = f"patch {patch}"
    elif head:
        files = parse(git("diff", "--unified=0", "--no-color", "--no-renames", base, head))
        scope = f"{base}..{head}"
    else:
        files = parse(git("diff", "--unified=0", "--no-color", "--no-renames", base))
        for path in git("ls-files", "--others", "--exclude-standard").splitlines():
            text = read(path) if not KEY_FILE.search(path) else ""
            files[path] = {"added": list(enumerate(text.splitlines(), 1)), "removed": []}
        scope = f"working tree against {base}"

    problems, warnings = [], []

    def problem(path, line, message):
        problems.append(f"{path}{':' + str(line) if line else ''}: {message}")

    protected = PROJECT.get("protected") or []
    forbidden = PROJECT.get("forbidden") or []
    for path, change in sorted(files.items()):
        added, removed = change["added"], change["removed"]
        if KEY_FILE.search(path):
            problem(path, 0, "a key or keystore file is in the change (never commit one)")
            continue
        for number, text in added:
            if SECRET.search(text) or (path.endswith(CONFIG_SUFFIXES) and ASSIGNED.search(text)):
                problem(path, number, "looks like a secret")
            for rule in forbidden:
                if matches(path, rule.get("paths")) and not matches(path, rule.get("except")):
                    code = text.split("//", 1)[0] if rule.get("ignoreComments", True) else text
                    if re.search(rule["pattern"], code):
                        problem(path, number, rule.get("message", f"matches forbidden pattern {rule['pattern']}"))
        touched = [text for _, text in added] + removed
        for rule in protected:
            if matches(path, rule.get("paths")) and any(re.search(rule["pattern"], t) for t in touched):
                problem(path, 0, rule.get("message", f"touches protected pattern {rule['pattern']}"))

    report = os.path.join(ROOT, "nimbalyst-local", "diff-check.txt")
    os.makedirs(os.path.dirname(report), exist_ok=True)
    with open(report, "w", encoding="utf-8", newline="\n") as f:
        f.write(f"diff-check: {scope}\n\n" + "\n".join(["PROBLEM " + p for p in problems] + ["WARNING " + w for w in warnings]) + "\n")
    roots = tuple(r.rstrip("/") + "/" for r in PROJECT.get("sourceRoots") or [])
    source = sum(1 for p in files if roots and p.startswith(roots))
    print(f"diff-check: {'FAIL' if problems else 'PASS'}. {scope}: {len(files)} files ({source} source), "
          f"{len(problems)} problem(s), {len(warnings)} warning(s)")
    for line in problems[:9]:
        print("  " + line)
    if len(problems) > 9:
        print(f"  ... and {len(problems) - 9} more in nimbalyst-local/diff-check.txt")
    for line in warnings[:3]:
        print("  warning: " + line)
    if not problems:
        print("  A pass covers only the mistakes named in this script. Review still reads what each order's review flagged.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
