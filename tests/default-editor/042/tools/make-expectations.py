#!/usr/bin/env python3
"""PLAN-042 T-01: independent expectations + fixture manifest for auto-jade.

Usage: make-expectations.py <auto-jade-repo> <out-dir>

Everything here is derived from literal byte anchors (bytes.find on explicit
substrings) or from plain regular expressions — it never calls the engine.
The result is hand-reviewed and committed as tests/default-editor/042/
{expectations.json, manifest.json}; reviewers can re-derive every number
from the recorded anchors.
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

WIKI = "docs/releases/v0.1.0-rc/sample-workspace/wiki"
PIN = "db45539"


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


class Cur:
    """Sequential literal anchor: pos(lit) finds lit at/after the cursor."""

    def __init__(self, data: bytes):
        self.d = data
        self.c = 0

    def pos(self, lit: str, frm: int | None = None) -> int:
        start = self.c if frm is None else frm
        i = self.d.find(lit.encode(), start)
        if i < 0:
            raise SystemExit(f"anchor not found: {lit!r}")
        self.c = i + len(lit.encode())
        return i


def body_of(text: bytes) -> bytes:
    """Port of the host's body_of (src/back/wsys.at): leading delimiter row ->
    text after the first closing delimiter row; otherwise the whole text."""
    if text.startswith(b"---\n") or text.startswith(b"---\r\n"):
        cands = []
        for mark in (b"\n---\n", b"\n---\r\n"):
            i = text.find(mark)
            if i >= 0:
                cands.append((i, text[i + len(mark):]))
        if cands:
            cands.sort()
            return cands[0][1]
        if text.endswith(b"\n---") or text.endswith(b"\n---\r"):
            return b""
    return text


CODE_FENCE = re.compile(rb"(?ms)^```[^\n]*\n.*?^```[^\n]*(?:\n|$)")
CODE_SPAN = re.compile(rb"`[^`\n]+`")
WIKI_RE = re.compile(rb"\[\[([^\]\n|]+)\]\]")
# A markdown link / image: the label may hold ONE level of bracket groups
# (`[![alt](img.png)](url)` — a linked image — is the OUTER link).
MDLINK_RE = re.compile(rb"(!?)\[((?:!?\[[^\]\n]*\]|[^\[\]\n])*)\]\(([^)\s]*)([^)\n]*)\)")


def strip_code(body: bytes):
    """Return (text with code blanked, list of code ranges). Blanking keeps
    every byte offset stable (newlines preserved so ^ anchors still work)."""
    ranges = []

    def blank(m):
        ranges.append((m.start(), m.end()))
        return b"".join(b"\n" if ch == 10 else b" " for ch in m.group())

    t = CODE_FENCE.sub(blank, body)
    t = CODE_SPAN.sub(blank, t)
    return t, ranges


def link_expectations(data: bytes):
    """Wiki/markdown link ranges of a whole file, code excluded."""
    t, code = strip_code(data)
    wiki, md = [], []
    for m in WIKI_RE.finditer(t):
        wiki.append([m.start(), m.end(), m.group(1).decode().strip()])
    for m in MDLINK_RE.finditer(t):
        kind = "md_image" if m.group(1) == b"!" else "md_link"
        off = m.start(3)
        md.append([kind, m.start(), m.end(), off, off + len(m.group(3)), m.group(3).decode()])
    return wiki, md, code


def directed(name: str) -> dict:
    return DIR[name]


def main() -> int:
    repo = Path(sys.argv[1])
    out = Path(sys.argv[2])
    fxd = repo / "tests/default-editor/042/fixtures/directed"
    exp = {"contract": {
        "offsetUnit": "UTF-8 byte",
        "origin": "offset 0 = first byte of the whole file",
        "ranges": "half-open [start, end)",
        "bom": "counted in offsets, never inside an editable range",
        "newlines": "counted as written (CRLF = 2 bytes, lone CR = 1)",
        "segmentKinds": ["md_link", "md_image", "wiki_link", "code", "escape", "unknown"],
        "derivation": "tests/default-editor/042/tools/make-expectations.py — literal byte anchors / plain regex; never the engine",
    }}
    d = {}
    for f in sorted(fxd.iterdir()):
        data = f.read_bytes()
        entry = DIR[f.name](data)
        # `before` is read from the raw bytes at the hand-written range.
        for ed in entry["edits"]:
            ed["before"] = data[ed["start"]:ed["end"]].decode("utf-8")
        d[f.name] = {"bytes": len(data), "sha256": sha(data), **entry}
    exp["directed"] = d

    pages, bodies = {}, {}
    files = sorted(p for p in (repo / WIKI).rglob("*.ad"))
    for p in files:
        rel = p.relative_to(repo / WIKI).as_posix()
        data = p.read_bytes()
        wiki, md, code = link_expectations(data)
        fm = [0, -1]
        if data.startswith(b"---\n") or data.startswith(b"---\r\n"):
            for mark in (b"\n---\n", b"\n---\r\n"):
                i = data.find(mark)
                if i >= 0:
                    fm = [0, i + len(mark)]
                    break
        entry = {"bytes": len(data), "sha256": sha(data), "frontMatter": fm,
                 "wikiLinks": wiki, "mdLinks": md, "codeSegments": [list(c) for c in code]}
        body = body_of(data)
        if body.strip():
            lines = body.split(b"\n")
            off = len(data) - len(body)
            heading = None
            for ln in lines:
                if re.match(rb"#{1,6} ", ln):
                    heading = [off + 2, off + len(ln.rstrip(b"\r"))]
                    break
                off += len(ln) + 1
            entry["firstHeading"] = heading
            entry["insertXAt"] = heading[0] if heading else None
        pages[rel] = entry
        # the evaluation baseline (front matter stripped by the host rule):
        # link expectations in BODY coordinates, reported separately
        bw, bm, bc = link_expectations(body)
        bh = None
        off = 0
        for ln in body.split(b"\n"):
            if re.match(rb"#{1,6} ", ln):
                bh = [off + 2, off + len(ln.rstrip(b"\r"))]
                break
            off += len(ln) + 1
        bodies[rel] = {"bytes": len(body), "sha256": sha(body), "wikiLinks": bw, "mdLinks": bm,
                       "codeSegments": [list(c) for c in bc], "firstHeading": bh,
                       "insertXAt": bh[0] if bh else None}
    exp["pages"] = pages
    exp["bodyBaseline"] = {
        "derivation": "host body_of (src/back/wsys.at): after the first closing `---` row, blank lines kept",
        "bodies": bodies,
    }
    readmes = {}
    for name in ("README.md", "README.cn.md"):
        data = (repo / "tests/default-editor/042/fixtures/readme-db45539" / name).read_bytes()
        wiki, md, code = link_expectations(data)
        readmes[name] = {"bytes": len(data), "sha256": sha(data), "wikiLinks": wiki,
                         "mdLinks": md, "codeSegments": [list(c) for c in code]}
    exp["readmes"] = readmes
    (out / "expectations.json").write_text(json.dumps(exp, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    man = {"pinnedAt": PIN, "directed": {}, "readmes": {}, "pages": {}, "bodyBaseline": {}}
    for name, e in d.items():
        man["directed"][name] = {"bytes": e["bytes"], "sha256": e["sha256"]}
    for name, e in readmes.items():
        man["readmes"][name] = {"bytes": e["bytes"], "sha256": e["sha256"],
                                "blob": subprocess.run(["git", "-C", str(repo), "rev-parse", f"{PIN}:{name}"],
                                                       capture_output=True, text=True, check=True).stdout.strip()}
    for rel, e in pages.items():
        man["pages"][rel] = {"bytes": e["bytes"], "sha256": e["sha256"]}
        man["bodyBaseline"][rel] = {"bytes": bodies[rel]["bytes"], "sha256": bodies[rel]["sha256"]}
    (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("directed", len(d), "pages", len(pages), "bodies", len(bodies), "readmes", len(readmes))
    return 0


def lit(data: bytes, s: str) -> int:
    i = data.find(s.encode())
    if i < 0:
        raise SystemExit(f"literal not found: {s!r}")
    return i


def row(d: bytes, literal: str, last: bool = False) -> list:
    """A whole source row (found by its literal text) as one code segment."""
    i = d.rfind(literal.encode()) if last else d.find(literal.encode())
    if i > 0 and d[i - 1:i] != b"\n":
        i = d.find(b"\n" + literal.encode()) + 1
        if i == 0:
            raise SystemExit(f"row not found at a row start: {literal!r}")
    if i < 0:
        raise SystemExit(f"row not found: {literal!r}")
    return ["code", i, i + len(literal.encode()), 0, 0, ""]


def sub(d: bytes, old: str, new: str, name: str) -> dict:
    """A replacement edit anchored on the literal bytes being replaced."""
    i = lit(d, old)
    return {"name": name, "start": i, "end": i + len(old.encode()), "text": new}


def ins(d: bytes, at: int, text: str, name: str) -> dict:
    return {"name": name, "start": at, "end": at, "text": text}


def L(data: bytes, s: str, kind="md_link", target=None):
    """A whole-construct segment; target = the href/wiki title inside it."""
    i = lit(data, s)
    if kind in ("md_link", "md_image"):
        o = s.index("](") + 2
        t = target if target is not None else s[o:s.rindex(")")]
        lead = s[:o]
    else:
        t = target
        lead = s[:s.index(t)]
    ti = i + len(lead.encode())   # byte offset: labels may hold CJK/emoji
    return [kind, i, i + len(s.encode()), ti, ti + len(t.encode()), t]


# ---- directed inputs: every expected segment, by literal anchor -------------
DIR = {
    "01-empty.ad": lambda d: {"segments": [], "edits": [ins(d, 0, "X", "insert at 0 of an empty file")]},
    "02-cjk-emoji.ad": lambda d: {"segments": [L(d, "[链接😀](https://a.example/中文😀)")],
                                  "edits": [sub(d, "https://a.example/中文😀", "https://b.example/目标😀", "replace link target (astral chars)")]},
    "03-bom-yaml-crlf-two-links.ad": lambda d: {"bomBytes": 3, "segments": [
        ["unknown", 0, lit(d, "---\r\n\r\n") + len("---\r\n".encode()), 0, 0, ""],
        L(d, "[同名](https://one.example/x)"), L(d, "[同名](https://two.example/y)")],
        "edits": [sub(d, "https://two.example/y", "https://新.example/😀", "the SECOND same-name link's target")]},
    "04-mixed-newlines.ad": lambda d: {"segments": [], "edits": [sub(d, "c", "C", "replace c between lone CR and CRLF rows")]},
    "05-trailing-blank.ad": lambda d: {"segments": [], "edits": [ins(d, 2, "X", "insert X at the heading text start")]},
    "06-table-ial.ad": lambda d: {"segments": [["unknown", lit(d, "{cols:[120,\"auto\"]}"), len(d) - 1, 0, 0, ""]],
                                  "edits": [sub(d, "\"auto\"", "\"80\"", "edit inside the removed IAL row")]},
    "07-indented-code.ad": lambda d: {"segments": [["code", lit(d, "    [not](a)"), len(d) - 1, 0, 0, ""]],
                                      "edits": [sub(d, "[not](a)", "x", "edit inside indented code")]},
    "08-fence.ad": lambda d: {"segments": [["code", 0, len(d) - 1, 0, 0, ""]],
                              "edits": [sub(d, "[not", "yes", "edit inside a fence")]},
    "09-image-title.ad": lambda d: {"segments": [L(d, '![图片](./pic.png "abc")', "md_image", "./pic.png")],
                                    "edits": [sub(d, "./pic.png", "./img/图.png", "image target only, title kept")]},
    "10-escape.ad": lambda d: (lambda c: {"segments": [["escape", c.pos(x), c.c, 0, 0, ""] for x in ("\\*", "\\*", "\\[", "\\]", "\\\\")],
                               "edits": [sub(d, "not", "N", "the escaped bracket is text, not a link")]})(Cur(d)),
    "11-unknown-ext.ad": lambda d: {"segments": [["unknown", 0, len("$unknown(x: 1)".encode()), 0, 0, ""], L(d, "[真](u)"), L(d, "[[首页]]", "wiki_link", "首页")],
                                    "edits": [sub(d, "首页", "写作示例", "wiki target inside a container component")]},
    "12-inline-code.ad": lambda d: {"segments": [L(d, "`[x](y)`", "code", ""), L(d, "[real](z)")],
                                    "edits": [sub(d, "[x](y)", "[y](z)", "edit inside an inline code span")]},
    "13-wikilink.ad": lambda d: {"segments": [L(d, "[[首页]]", "wiki_link", "首页"), L(d, "[[页#块]]", "wiki_link", "页#块"), ["escape", lit(d, "[[[字面]]]"), lit(d, "[[[字面]]]") + len("[[[字面]]]".encode()), 0, 0, ""]],
                                 "edits": [sub(d, "页#块", "写作示例#块", "second wiki link with an anchor")]},
    "14-bom.ad": lambda d: {"bomBytes": 3, "segments": [], "edits": [ins(d, 3, "X", "insert right after the BOM")]},
    "15-emoji-pair.ad": lambda d: {"segments": [], "edits": [sub(d, "😀", "🙂", "replace the whole first emoji")]},
    "16-no-final-newline.ad": lambda d: {"segments": [], "edits": [ins(d, 3, "d", "append at end of file")]},
    "17-nested-list.ad": lambda d: {"segments": [L(d, "[子](u)")], "edits": [sub(d, "u", "v", "link in a nested list item")]},
    "18-yaml-unclosed.ad": lambda d: {"segments": [L(d, "[l](u)")], "edits": [sub(d, "[l](u)", "[k](w)", "no front matter without a closing row")]},
    "19-setext.ad": lambda d: {"segments": [], "edits": [sub(d, "标题 setext", "Title", "setext title text")]},
    "20-tabs-brackets.ad": lambda d: {"segments": [], "edits": [sub(d, "[ref]", "[x]", "reference-style bracket is plain text")]},
    "21-feff-row.ad": lambda d: {"segments": [L(d, "[b](c)")], "edits": [sub(d, "[b](c)", "[k](w)", "link on the row after a FEFF row")]},
    "22-feff-wikilink.ad": lambda d: {"segments": [L(d, "[[\ufeff首页]]", "wiki_link", "\ufeff首页")], "edits": [sub(d, "首页", "写作示例", "wiki target after an embedded FEFF")]},
    "23-list-fence.ad": lambda d: {"segments": [row(d, "  ```md"), row(d, "  [not](a)"), row(d, "  ```", last=True)], "edits": [sub(d, "item", "ENTRY", "list item text outside the nested fence")]},
    "24-list-indented-code.ad": lambda d: {"segments": [row(d, "      [not](a)")], "edits": [sub(d, "item", "ENTRY", "list item text outside the indented code")]},
    "25-bom-unknown-ext.ad": lambda d: {"bomBytes": 3, "segments": [["unknown", 0, len("\ufeff$unknown(x: 1)".encode()), 0, 0, ""], L(d, "[l](u)")], "edits": [sub(d, "[l](u)", "[k](w)", "link after a BOM-prefixed unknown extension row")]},
    "26-list-fence-rel2.ad": lambda d: {"segments": [row(d, "    ```md"), row(d, "    [not](a)"), row(d, "    ```", last=True)], "edits": [sub(d, "item", "ENTRY", "list item text outside the fence")]},
    "27-quote-fence.ad": lambda d: {"segments": [row(d, "> ```md"), row(d, "> [not](a)"), row(d, "> ```", last=True)], "edits": [sub(d, "md", "text", "fence info string inside a quote")]},
    "28-nested-list-fence.ad": lambda d: {"segments": [row(d, "    ```md"), row(d, "    [not](a)"), row(d, "    ```", last=True)], "edits": [sub(d, "- b", "- B", "nested list item outside the fence")]},
}


if __name__ == "__main__":
    raise SystemExit(main())
