"""Break the nitro SSR circular-chunk cycle permanently (filename-agnostic).

Chunk A defines `createMiddleware` (and possibly `__exportAll`, `__defProp`)
and IMPORTS `server_exports` ('_') from chunk B.
Chunk B imports 'a' (createMiddleware) and 'n' (__exportAll) from A, and
calls them at module eval — Node's cycle resolution leaves the live
bindings undefined -> TypeError.

Fix: inline both pure, dependency-free helpers directly into chunk B and
remove its import from chunk A entirely. Chunk B defines server_exports
itself via __exportAll at the bottom, so inlining is behavior-identical.
Chunk hashes change per build, so the pair is located by content.
"""
import glob
import re

SSR = ".output/server/_ssr"

INLINE_HELPERS = [
    "var __defProp = Object.defineProperty;",
    "var __exportAll = (all, no_symbols) => {",
    "\tlet target = {};",
    "\tfor (var name in all) __defProp(target, name, {",
    "\t\tget: all[name],",
    "\t\tenumerable: true",
    "\t});",
    "\tif (!no_symbols) __defProp(target, Symbol.toStringTag, { value: \"Module\" });",
    "\treturn target;",
    "};",
    "var createMiddleware = (options, __opts) => {",
    "\tconst resolvedOptions = {",
    "\t\ttype: \"request\",",
    "\t\t...__opts || options",
    "\t};",
    "\tconst setValidator = (validator) => {",
    "\t\treturn createMiddleware({}, Object.assign(resolvedOptions, {",
    "\t\t\tvalidator,",
    "\t\t\tinputValidator: validator",
    "\t\t}));",
    "\t};",
    "\treturn {",
    "\t\toptions: resolvedOptions,",
    "\t\tmiddleware: (middleware) => {",
    "\t\t\treturn createMiddleware({}, Object.assign(resolvedOptions, { middleware }));",
    "\t\t},",
    "\t\tvalidator: setValidator,",
    "\t\tinputValidator: setValidator,",
    "\t\tclient: (client) => {",
    "\t\t\treturn createMiddleware({}, Object.assign(resolvedOptions, { client }));",
    "\t\t},",
    "\t\tserver: (server) => {",
    "\t\t\treturn createMiddleware({}, Object.assign(resolvedOptions, { server }));",
    "\t\t}",
    "\t};",
    "};",
]

# 1. Find chunk A (the helper provider) by its defining content.
chunk_a = None
for f in sorted(glob.glob(f"{SSR}/server-*.mjs")):
    src = open(f).read()
    if "var createMiddleware = (options, __opts) => {" in src:
        chunk_a = f
        break
if not chunk_a:
    print("helper-providing chunk not found — no patch required; run verify-nitro-ssr")
    raise SystemExit(0)
aname = chunk_a.split("/")[-1]

# 2. Find chunk B: the consumer that imports from chunk A.
chunk_b = None
for f in sorted(glob.glob(f"{SSR}/server-*.mjs")):
    if f == chunk_a:
        continue
    src = open(f).read()
    if f'from "./{aname}"' in src and "a as createMiddleware" in src:
        chunk_b = (f, src)
        break
if not chunk_b:
    print("consumer chunk not found — no patch required; run verify-nitro-ssr")
    raise SystemExit(0)
bf, src = chunk_b
print(f"provider: {aname}, consumer: {bf.split('/')[-1]}")

# 3. Remove every import from the sibling chunk.
src, n = re.subn(r'import \{[^}]*\} from "\./' + re.escape(aname) + r'";\n', "", src)
if n == 0:
    print(bf, "no sibling import found — no patch required; run verify-nitro-ssr")
    raise SystemExit(0)

# 4. Inline helpers right after the final import line.
last_import = max(
    (mm.end() for mm in re.finditer(r"^import .*?;\n", src, re.M)),
    default=0,
)
src = src[:last_import] + "\n".join(INLINE_HELPERS) + "\n" + src[last_import:]

open(bf, "w").write(src)
print(f"{bf}: inlined helpers, cycle broken")
