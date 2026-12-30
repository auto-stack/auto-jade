"""Exercise the pure front/back predicates in an A2R-generated Jade desktop module."""

import argparse
import os
import re
import subprocess
import tempfile
from pathlib import Path

# Compare actual compiled functions. No simulated classifier or calls into disk services.
CHECK = r"""
fn main() {
    let workspace = ["", "index.ad", "笔记/标题 1.ad", "tree/folder/notes.ad"];
    let external = [r"D:\notes.ad", "d:/notes.ad", r"Z:\笔记\同 名.ad", "a:/文档.ad",
                    "/home/alice/file.ad", "/文档/a:b.ad", r"C:/one\two.ad"];
    let rejected = [r"D:relative.ad", "d:", "D:/", r"C:\", r"Z:\dir\", r"7:\abc.ad",
                    "文:/a.ad", r":\file.ad", "D::/abc.ad", r"\notes.ad", r"\\server\share\test.ad",
                    "bad\nname.ad", "D:/a\nnew.ad", "/home/a\rb.ad", "D:/bad\tname.ad",
                    "D:/doc.ad:stream", "D:/bad?.ad", "D:/a|b.ad", "D:/a*b.ad",
                    "D:/a\"b.ad", "D:/a<b.ad", "D:/a>b.ad", "../escape.ad", "foo/bar:1"];
    let mut failed = 0;
    for (cases, expected) in [
        (&workspace[..], (false, false, true)),
        (&external[..], (true, true, false)),
        (&rejected[..], (false, false, false)),
    ] {
        for &s in cases {
            let got = (tab_is_external(s.to_owned()), d_valid_src_ext(s), d_valid_src(s));
            if got != expected {
                failed += 1;
                eprintln!("{s:?} (external, accept_x, accept_d) {got:?} expected {expected:?}");
            }
        }
    }
    assert_eq!(failed, 0);
    println!("PASS workspace={} external={} rejected={}", workspace.len(), external.len(), rejected.len());
}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("native_rs", type=Path, help="freshly generated Jade Rust source")
    args = parser.parse_args()
    native = args.native_rs.read_text(encoding="utf-8")
    parts = []
    for name in ("tab_is_external", "d_valid_src_ext", "d_valid_src"):
        blocks = re.findall(rf"^fn {name}\(.*?^\}}", native, re.MULTILINE | re.DOTALL)
        if len(blocks) != 1:
            raise RuntimeError(f"expected one generated {name}, found {len(blocks)}")
        parts.append(blocks[0])
    with tempfile.TemporaryDirectory(prefix="jade_draft_paths_") as folder:
        source = Path(folder, "paths.rs")
        exe = source.with_suffix(".exe" if os.name == "nt" else "")
        source.write_text("\n".join(parts + [CHECK]), encoding="utf-8")
        subprocess.run(["rustc", "--edition=2021", "-Awarnings", source, "-o", exe], check=True)
        raise SystemExit(subprocess.run([exe]).returncode)


if __name__ == "__main__":
    main()
