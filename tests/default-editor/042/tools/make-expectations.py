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
MDLINK_RE = re.compile(rb"(!?)\[([^\]\n]*)\]\(([^)\s]*)([^)\n]*)\)")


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
        d[f.name] = {"bytes": len(data), "sha256": sha(data), **DIR[f.name](data)}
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
        bodies[rel] = {"bytes": len(body), "sha256": sha(body)}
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
        man["bodyBaseline"][rel] = bodies[rel]
    (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("directed", len(d), "pages", len(pages), "bodies", len(bodies), "readmes", len(readmes))
    return 0


def lit(data: bytes, s: str) -> int:
    i = data.find(s.encode())
    if i < 0:
        raise SystemExit(f"literal not found: {s!r}")
    return i


def L(data: bytes, s: str, kind="md_link", target=None):
    """A whole-construct segment; target = the href/wiki title inside it."""
    i = lit(data, s)
    if kind in ("md_link", "md_image"):
        o = s.index("](") + 2
        t = target if target is not None else s[o:s.rindex(")")]
        ti = i + o
    else:
        t = target
        ti = i + s.index(t)
    return [kind, i, i + len(s.encode()), ti, ti + len(t.encode()), t]


# ---- directed inputs: every expected segment, by literal anchor -------------
DIR = {
    "01-empty.ad": lambda d: {"segments": [], "edits": [{"name": "insert at 0 of an empty file", "start": 0, "end": 0, "text": "X", "before": ""}]},
    "02-cjk-emoji.ad": lambda d: {"segments": [L(d, "[链接😀](https://a.example/中文😀)")],
                                  "edits": [{"name": "replace link target (astral chars)", "start": lit(d, "https://a.example/"), "end": lit(d, "https://a.example/") + len("https://a.example/中文😀".encode()), "text": "https://b.example/目标😀", "before": "https://a.example/中文😀"}]},
    "03-bom-yaml-crlf-two-links.ad": lambda d: {"bomBytes": 3, "segments": [
        ["unknown", 0, lit(d, "---\r\n\r\n") + len("---\r\n".encode()), 0, 0, ""],
        L(d, "[同名](https://one.example/x)"), L(d, "[同名](https://two.example/y)")],
        "edits": [{"name": "the SECOND same-name link's target", "start": lit(d, "https://two.example/y"), "end": lit(d, "https://two.example/y") + 20, "text": "https://新.example/😀", "before": "https://two.example/y"}]},
    "04-mixed-newlines.ad": lambda d: {"segments": [], "edits": [{"name": "replace c between lone CR and CRLF rows", "start": 5, "end": 6, "text": "C", "before": "c"}]},
    "05-trailing-blank.ad": lambda d: {"segments": [], "edits": [{"name": "insert X at the heading text start", "start": 3, "end": 3, "text": "X", "before": ""}]},
    "06-table-ial.ad": lambda d: {"segments": [["unknown", lit(d, "{cols:[120,\"auto\"]}"), len(d) - 1, 0, 0, ""]],
                                  "edits": [{"name": "edit inside the removed IAL row", "start": lit(d, "\"auto\""), "end": lit(d, "\"auto\"") + 6, "text": "\"80\"", "before": "\"auto\""}]},
    "07-indented-code.ad": lambda d: {"segments": [["code", lit(d, "    [not](a)"), len(d) - 1, 0, 0, ""]],
                                      "edits": [{"name": "edit inside indented code", "start": lit(d, "[not](a)") + 1, "end": lit(d, "[not](a)") + 5, "text": "x", "before": "not"}]},
    "08-fence.ad": lambda d: {"segments": [["code", 0, len(d) - 1, 0, 0, ""]],
                              "edits": [{"name": "edit inside a fence", "start": 7, "end": 11, "text": "yes", "before": "[not"}]},
    "09-image-title.ad": lambda d: {"segments": [L(d, '![图片](./pic.png "abc")', "md_image", "./pic.png")],
                                    "edits": [{"name": "image target only, title kept", "start": lit(d, "./pic.png"), "end": lit(d, "./pic.png") + 8, "text": "./img/图.png", "before": "./pic.png"}]},
    "10-escape.ad": lambda d: (lambda c: {"segments": [["escape", c.pos(x), c.c, 0, 0, ""] for x in ("\\*", "\\*", "\\[", "\\]", "\\\\")],
                               "edits": [{"name": "the escaped bracket is text, not a link", "start": lit(d, "[not") + 1, "end": lit(d, "[not") + 4, "text": "N", "before": "not"}]})(Cur(d)),
    "11-unknown-ext.ad": lambda d: {"segments": [["unknown", 0, len("$unknown(x: 1)".encode()), 0, 0, ""], L(d, "[真](u)"), L(d, "[[首页]]", "wiki_link", "首页")],
                                    "edits": [{"name": "wiki target inside a container component", "start": lit(d, "[[首页]]") + 2, "end": lit(d, "[[首页]]") + 8, "text": "写作示例", "before": "首页"}]},
    "12-inline-code.ad": lambda d: {"segments": [["code", 0, 7, 0, 0, ""], L(d, "[real](z)")],
                                    "edits": [{"name": "edit inside an inline code span", "start": 1, "end": 6, "text": "[y](z)", "before": "[x](y)"}]},
    "13-wikilink.ad": lambda d: {"segments": [L(d, "[[首页]]", "wiki_link", "首页"), L(d, "[[页#块]]", "wiki_link", "页#块"), ["escape", lit(d, "[[[字面]]]"), lit(d, "[[[字面]]]") + len("[[[字面]]]".encode()), 0, 0, ""]],
                                 "edits": [{"name": "second wiki link with an anchor", "start": lit(d, "[[页#块]]") + 2, "end": lit(d, "[[页#块]]") + 2 + len("页#块".encode()), "text": "写作示例#块", "before": "页#块"}]},
    "14-bom.ad": lambda d: {"bomBytes": 3, "segments": [], "edits": [{"name": "insert right after the BOM", "start": 3, "end": 3, "text": "X", "before": ""}]},
    "15-emoji-pair.ad": lambda d: {"segments": [], "edits": [{"name": "replace the whole first emoji", "start": 0, "end": 4, "text": "🙂", "before": "😀"}]},
    "16-no-final-newline.ad": lambda d: {"segments": [], "edits": [{"name": "append at end of file", "start": 3, "end": 3, "text": "d", "before": ""}]},
    "17-nested-list.ad": lambda d: {"segments": [L(d, "[子](u)")], "edits": [{"name": "link in a nested list item", "start": lit(d, "(u)") + 1, "end": lit(d, "(u)") + 2, "text": "v", "before": "u"}]},
    "18-yaml-unclosed.ad": lambda d: {"segments": [L(d, "[l](u)")], "edits": [{"name": "no front matter without a closing row", "start": lit(d, "[l](u)"), "end": lit(d, "[l](u)") + 6, "text": "[k](w)", "before": "[l](u)"}]},
    "19-setext.ad": lambda d: {"segments": [], "edits": [{"name": "setext title text", "start": 0, "end": 6, "text": "Title", "before": "标题 s"}]},
    "20-tabs-brackets.ad": lambda d: {"segments": [], "edits": [{"name": "reference-style bracket is plain text", "start": lit(d, "[ref][1]"), "end": lit(d, "[ref][1]") + 5, "text": "[x]", "before": "[ref]"}]},
}


if __name__ == "__main__":
    raise SystemExit(main())
