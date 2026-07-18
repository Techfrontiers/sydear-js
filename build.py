#!/usr/bin/env python3
"""Build script for sydear-js.

Reads tsc-output dist/*.js (ESM) and emits dist/*.mjs (verbatim) +
dist/*.cjs (CJS rewrite). Handles regular imports, exports, and
re-exports `export { X } from "..."`.
"""
import os, re, sys
from pathlib import Path

DIST = Path(__file__).parent / "dist"

if not DIST.exists():
    print("dist/ not found — run tsc first", file=sys.stderr)
    sys.exit(1)

# Clean prior cjs/mjs
for f in DIST.iterdir():
    if f.suffix in (".cjs", ".mjs"):
        f.unlink()

js_files = [
    f for f in DIST.iterdir()
    if f.suffix == ".js" and not f.name.endswith(".cjs") and not f.name.endswith(".mjs")
]

IMPORT_RE = re.compile(
    r'^import\s+([\s\S]+?)\s+from\s+["\']([^"\']+)["\'];?\s*$',
    re.MULTILINE,
)
REEXPORT_RE = re.compile(
    r'^export\s*\{\s*([^}]+)\s*\}\s+from\s+["\']([^"\']+)["\'];?\s*$',
    re.MULTILINE,
)
BRACE_EXPORT_RE = re.compile(
    r'^export\s*\{\s*([^}]+)\s*\}\s*;?\s*$',
    re.MULTILINE,
)
# `export const|let|var NAME = value;` — track name for module.exports
EXPORT_DECL_RE = re.compile(
    r'^export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)\s*=',
    re.MULTILINE,
)

count = 0
for js in js_files:
    src = js.read_text()

    # .mjs: verbatim copy
    (DIST / (js.stem + ".mjs")).write_text(src)

    # .cjs: rewrite imports + exports
    imports = []
    exports_list = []

    def add_import(m):
        names, mod = m.group(1).strip(), m.group(2)
        if mod.startswith("."):
            mod = mod.removesuffix(".js")
        imports.append(f'const {names} = require("{mod}");')
        return ''
    rewritten = IMPORT_RE.sub(add_import, src)

    # Track names that need module.exports.X = X (locally declared exports).
    # These come from `export const NAME = ...`, `export function NAME`,
    # `export class NAME`.
    local_decl_exports = set()
    for m in EXPORT_DECL_RE.finditer(rewritten):
        local_decl_exports.add(m.group(2))

    def rewrite_reexport(m):
        names_part, mod = m.group(1), m.group(2)
        if mod.startswith("."):
            mod = mod.removesuffix(".js")
        names = [n.strip().split(" as ")[0] for n in names_part.split(",") if n.strip()]
        var = f"_reex_{mod.replace('/', '_').replace('.', '_').replace('-', '_')}"
        imports.append(f"const {var} = require(\"{mod}\");")
        for n in names:
            if n not in exports_list:
                exports_list.append(n)
            imports.append(f"module.exports.{n} = {var}.{n};")
        return ''
    rewritten = REEXPORT_RE.sub(rewrite_reexport, rewritten)

    def collect_brace_export(m):
        names = [n.strip().split(" as ")[0] for n in m.group(1).split(",") if n.strip()]
        for n in names:
            if n not in exports_list:
                exports_list.append(n)
        return ''
    rewritten = BRACE_EXPORT_RE.sub(collect_brace_export, rewritten)

    # Strip type-only exports
    rewritten = re.sub(r'^export\s+type\s+', '', rewritten, flags=re.MULTILINE)
    rewritten = re.sub(r'^export\s+interface\s+', '', rewritten, flags=re.MULTILINE)

    # Rewrite `export const NAME = ...` → `const NAME = ...` + add to exports
    rewritten = re.sub(r'^export\s+(const|let|var)\s+', r'\1 ', rewritten, flags=re.MULTILINE)
    rewritten = re.sub(r'^export\s+(function|class)\s+', r'\1 ', rewritten, flags=re.MULTILINE)
    rewritten = re.sub(r'^export\s+default\s+', 'module.exports.default = ', rewritten, flags=re.MULTILINE)
    rewritten = re.sub(r'^export\s+', '', rewritten, flags=re.MULTILINE)

    # For locally-declared exports, add module.exports.X = X after the
    # declarations (so they're available). For re-exports we already
    # attached inline. Brace-local need a closing block too.
    output = ("\n".join(imports) + "\n" if imports else "") + rewritten

    # Add module.exports for local declarations + brace-local exports
    exports_to_attach = set(local_decl_exports) | set(exports_list)
    # Skip re-exported ones (already attached inline as module.exports.X = _reex.X)
    # We can detect these by looking at the imports list.
    reexported = set()
    for line in imports:
        m = re.match(r'module\.exports\.(\w+)\s*=\s*_reex_', line)
        if m:
            reexported.add(m.group(1))
    exports_to_attach -= reexported

    if exports_to_attach:
        output += "\n" + "\n".join(f"module.exports.{e} = {e};" for e in exports_to_attach) + "\n"

    (DIST / (js.stem + ".cjs")).write_text(output)
    count += 1

print(f"Built {count} ESM (.mjs) + CJS (.cjs) files")
