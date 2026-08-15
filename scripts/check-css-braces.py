#!/usr/bin/env python3
"""Find CSS lines where a block opens but is never closed — likely missing '}'.

Prints lines whose '{' count exceeds '}' count and where the cumulative
depth drops to 0 or below BEFORE the matching close appears, i.e. the block
opened on this line was closed early or never.
"""
import sys
import re

path = sys.argv[1]
src = open(path).read()
stripped = re.sub(r"/\*.*?\*/", lambda m: " " * len(m.group(0)), src, flags=re.S)
lines = stripped.split("\n")

stack = []  # (line_no, depth_before)
issues = []
depth = 0
for n, line in enumerate(lines, 1):
    opens, closes = line.count("{"), line.count("}")
    for _ in range(opens):
        stack.append((n, depth))
        depth += 1
    for _ in range(closes):
        if stack:
            stack.pop()
        depth -= 1
        if depth < 0:
            issues.append((n, "extra closing brace (depth went negative)"))

# Any block still open at EOF
for line_no, d in stack:
    issues.append((line_no, f"block opened at line {line_no} never closed"))

if not issues:
    print(f"{path}: balanced (final depth {depth})")
    sys.exit(0)

print(f"{path}: {len(issues)} brace issue(s), final depth {depth}")
for line_no, msg in sorted(set(issues)):
    ctx = lines[line_no - 1].strip()[:90]
    print(f"  L{line_no}: {msg} | {ctx}")
sys.exit(1)
