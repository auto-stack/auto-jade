#!/usr/bin/env python3
"""PLAN-042 T-01: write the directed fixture inputs (byte-exact).

Usage: make-directed.py <out-dir>
Each file is written from an explicit UTF-8 byte literal so BOM / CRLF /
lone CR / emoji bytes survive every editor and VCS checkout untouched.
"""
import sys
from pathlib import Path

BOM = b"\xef\xbb\xbf"

FILES = [
    # 01 empty document — legal, insertion at offset 0 allowed
    ("01-empty.ad", b""),
    # 02 CJK + emoji in link text and target (astral cut candidates)
    ("02-cjk-emoji.ad", "你好 😀 世界 [链接😀](https://a.example/中文😀) 尾\n".encode()),
    # 03 BOM + YAML + CRLF + CJK + emoji, then two same-name links
    ("03-bom-yaml-crlf-two-links.ad",
     BOM + "---\r\ntitle: 中文😀\r\n---\r\n\r\n前文 😀 [同名](https://one.example/x) 中间 [同名](https://two.example/y)\r\n".encode()),
    # 04 mixed newlines: CRLF, LF, lone CR
    ("04-mixed-newlines.ad", "a\r\nb\nc\rd\n".encode()),
    # 05 trailing blank lines
    ("05-trailing-blank.ad", "# 标题\n\n正文\n\n\n\n".encode()),
    # 06 table + IAL (attribute row removed by the parser, must be mapped back)
    ("06-table-ial.ad", b'| a | b |\n| :-- | --: |\n| 1 | 2 |\n{cols:[120,"auto"]}\n'),
    # 07 four-space indented code with link-like text
    ("07-indented-code.ad", "正文\n\n    [not](a)\n    [[not-a-link]]\n".encode()),
    # 08 fenced code with link-like text
    ("08-fence.ad", b"```md\n[not](a link) [[not]]\n```\n"),
    # 09 image with title
    ("09-image-title.ad", '前 ![图片](./pic.png "abc") 后\n'.encode()),
    # 10 escapes: literal star / bracket / backslash
    ("10-escape.ad", "\\*字面\\* \\[not\\](x) \\\\ 末\n".encode()),
    # 11 unknown extension + known container component
    ("11-unknown-ext.ad", '$unknown(x: 1)\n正文 [真](u)\n\n$callout(type: "note", title: "提示") {\n内层 [[首页]]\n}\n'.encode()),
    # 12 inline code hiding a link, then a real one
    ("12-inline-code.ad", b"`[x](y)` [real](z)\n"),
    # 13 wikilinks: basic, anchor, `[[[` literal form, unclosed
    ("13-wikilink.ad", "正文 [[首页]] 与 [[页#块]] 还有 [[[字面]]] 以及 [[未闭合\n".encode()),
    # 14 BOM only prefix
    ("14-bom.ad", BOM + "hello\n".encode()),
    # 15 emoji pair — offsets 1..4 cut the first code point
    ("15-emoji-pair.ad", "😀😀\n".encode()),
    # 16 no trailing newline
    ("16-no-final-newline.ad", "abc".encode()),
    # 17 nested list with a link in the child item
    ("17-nested-list.ad", "- 甲\n  - [子](u)\n".encode()),
    # 18 unclosed YAML head: no closing delimiter
    ("18-yaml-unclosed.ad", b"---\ntitle: x\nbody [l](u)\n"),
    # 19 setext heading + thematic break + hardbreak
    ("19-setext.ad", "标题 setext\n===\n\n段一  \n段二\n\n---\n\n尾段\n".encode()),
    # 20 tabs, reference-like bracket, autolink-ish angle form
    ("20-tabs-brackets.ad", b"-\t[ref][1]\n- <https://angle.example/p>\n\n[1]: https://ref.example/\n"),
    # 21-22 U+FEFF away from offset 0 (review F-01): both targets must agree
    ("21-feff-row.ad", "a\n\ufeff\n[b](c)\n".encode()),
    ("22-feff-wikilink.ad", "[[\ufeff首页]]\n".encode()),
    # 23-24 code nested in a list item (review F-02): fence / 6-space indent
    ("23-list-fence.ad", b"- item\n  ```md\n  [not](a)\n  ```\n"),
    ("24-list-indented-code.ad", b"- item\n      [not](a)\n"),
    # 25 BOM + unknown extension on the first row, then a real link
    ("25-bom-unknown-ext.ad", BOM + b"$unknown(x: 1)\n[l](u)\n"),
    # 26-28 fences the review found unguarded (F-02R): a fence 2 columns past a
    # list item's content column, a nested list, and a blockquote
    ("26-list-fence-rel2.ad", b"- item\n    ```md\n    [not](a)\n    ```\n"),
    ("27-quote-fence.ad", b"> ```md\n> [not](a)\n> ```\n"),
    ("28-nested-list-fence.ad", "- a\n  - b\n    ```md\n    [not](a)\n    ```\n".encode()),
]


def main() -> int:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, data in FILES:
        (out / name).write_bytes(data)
    print(f"wrote {len(FILES)} directed inputs to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
