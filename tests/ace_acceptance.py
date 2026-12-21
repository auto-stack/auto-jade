#!/usr/bin/env python3
"""PLAN-064 B-A10 / AC-A10 acceptance suite for auto-jade (`D:/autostack/auto-jade`).

Exercises the real `auto-ui-tool --internal-vm-exec-ace` package lane:
  1. Cold boot with isolated `AUTO_JADE_WORKSPACE`, open/edit/save with YAML
     frontmatter preserved verbatim, and fresh-restart persistence.
  2. Unsaved edit -> draft checkpoint on disk -> fresh-restart `draft_pending`
     discovery & `RecoverCopy` recovery restoring the edited body while leaving
     the disk file untouched.
  3. Bad-save write-denied (`icacls /deny *S-1-1-0:(W)`) failure handling:
     no crash/HTTP 500, `dirty` stays true, and original disk file stays
     byte-for-byte intact.
  4. Multi-doc tab isolation (saving doc A does not mutate doc B or locked doc)
     and negative `AUTO_UI_ENGINE=vm` refusal (`VM_SESSION_FATAL`).
"""

from __future__ import annotations

import json
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
APP_ENTRY = REPO_ROOT / "src" / "front" / "app.at"
DEFAULT_TOOL = pathlib.Path(
    r"D:\autostack\plan-artifacts\plan-064\auto-os\build\debug\auto-ui-tool.exe"
)

ALPHA_ORIG = "---\ntitle: Alpha Doc\ntags:\n  - ace\n---\n\n# Alpha\nOriginal alpha body.\n"
ALPHA_UPDATED = "Updated alpha body after ACE edit."
BETA_ORIG = "---\ntitle: Beta Doc\ntags:\n  - draft\n---\n\n# Beta\nOriginal beta body.\n"
BETA_DRAFT = "Unsaved beta draft content for restart recovery."
LOCKED_ORIG = "---\ntitle: Locked Doc\n---\n\n# Locked\nImmutable original body.\n"
LOCKED_BAD_EDIT = "Should NOT overwrite locked file."


def resolve_tool_bin() -> pathlib.Path:
    env_bin = os.environ.get("AUTO_UI_ACE_BIN") or os.environ.get("AUTO_UI_TOOL_BIN")
    if env_bin:
        p = pathlib.Path(env_bin)
        if not p.is_file():
            raise FileNotFoundError(f"AUTO_UI_TOOL_BIN not found: {p}")
        return p
    if DEFAULT_TOOL.is_file():
        return DEFAULT_TOOL
    raise FileNotFoundError(
        f"auto-ui-tool.exe not found at {DEFAULT_TOOL}; set AUTO_UI_TOOL_BIN"
    )


def package_states(ev: dict, instance: int = 0) -> dict:
    sessions = ev.get("sessions") or []
    if not sessions:
        raise AssertionError("evidence missing sessions")
    pkg = sessions[0].get("package_states") or []
    if instance >= len(pkg):
        raise AssertionError(f"missing package_states[{instance}] (len={len(pkg)})")
    return dict(pkg[instance])


def normalize_obj(val) -> dict:
    if isinstance(val, dict):
        return val
    if isinstance(val, list):
        return dict(val)
    return {}


def run_ace_jade(
    *,
    workspace: pathlib.Path,
    script: str = "",
    hold_ms: int = 10000,
    min_frames: int = 4,
    tick_ms: int = 100,
    engine: str = "ace",
    timeout: int = 480,
) -> tuple[int, str, str, dict | None]:
    tool = resolve_tool_bin()
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="jade-edit-ace-ev-"))
    ev_path = tmp_dir / "evidence.json"
    try:
        env = os.environ.copy()
        env["AUTO_UI_ENGINE"] = engine
        env["AUTO_UI_EVIDENCE_PATH"] = str(ev_path)
        env["AUTO_UI_HOLD_MS"] = str(hold_ms)
        env["AUTO_UI_MIN_FRAMES"] = str(min_frames)
        env["AUTO_UI_TICK_INTERVAL_MS"] = str(tick_ms)
        env["AUTO_JADE_WORKSPACE"] = str(workspace)
        env.pop("AUTO_UI_HEADLESS", None)
        if script:
            env["AUTO_UI_SCRIPT"] = script
        else:
            env.pop("AUTO_UI_SCRIPT", None)

        with tempfile.TemporaryFile() as out_f, tempfile.TemporaryFile() as err_f:
            proc = subprocess.run(
                [str(tool), "--internal-vm-exec-ace", str(APP_ENTRY)],
                cwd=str(REPO_ROOT),
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=out_f,
                stderr=err_f,
                timeout=timeout,
            )
            out_f.seek(0)
            err_f.seek(0)
            stdout = out_f.read().decode("utf-8", errors="replace")
            stderr = err_f.read().decode("utf-8", errors="replace")

        ev = None
        if ev_path.is_file():
            ev = json.loads(ev_path.read_text(encoding="utf-8"))
        return proc.returncode, stdout, stderr, ev
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


class JadeEditAceAcceptanceTests(unittest.TestCase):
    ws_dir: pathlib.Path
    locked_path: pathlib.Path
    s1_rc: int
    s1_out: str
    s1_err: str
    s1_ev: dict | None
    s1_states: dict
    s1_alpha_bytes: bytes
    s1_beta_bytes: bytes
    s1_locked_bytes: bytes
    doc_b_ckey: str
    s2_rc: int
    s2_out: str
    s2_err: str
    s2_ev: dict | None
    s2_states: dict

    @classmethod
    def setUpClass(cls) -> None:
        cls.ws_dir = pathlib.Path(tempfile.mkdtemp(prefix="jade-edit-ws-"))
        try:
            cls._run_sessions()
        except Exception:
            cls.tearDownClass()
            raise

    @classmethod
    def _run_sessions(cls) -> None:
        (cls.ws_dir / "doc_a.ad").write_bytes(ALPHA_ORIG.encode("utf-8"))
        (cls.ws_dir / "doc_b.ad").write_bytes(BETA_ORIG.encode("utf-8"))
        cls.locked_path = cls.ws_dir / "readonly.ad"
        cls.locked_path.write_bytes(LOCKED_ORIG.encode("utf-8"))

        subprocess.run(
            ["icacls", str(cls.locked_path), "/deny", "*S-1-1-0:(WD,AD,WA,WEA)"],
            check=True,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        s1_script = ",".join(
            [
                "6:send:0:OpenFile:doc_a.ad",
                f"16:send:0:Edit:{ALPHA_UPDATED}",
                "26:send:0:ActSave",
                "36:send:0:OpenFile:doc_b.ad",
                f"46:send:0:Edit:{BETA_DRAFT}",
                "56:send:0:OpenFile:readonly.ad",
                f"66:send:0:Edit:{LOCKED_BAD_EDIT}",
                "76:send:0:ActSave",
            ]
        )
        cls.s1_rc, cls.s1_out, cls.s1_err, cls.s1_ev = run_ace_jade(
            workspace=cls.ws_dir,
            script=s1_script,
            hold_ms=90000,
            min_frames=4,
            tick_ms=500,
            engine="ace",
            timeout=480,
        )
        cls.s1_alpha_bytes = (cls.ws_dir / "doc_a.ad").read_bytes()
        cls.s1_beta_bytes = (cls.ws_dir / "doc_b.ad").read_bytes()
        cls.s1_locked_bytes = cls.locked_path.read_bytes()

        cls.s1_states = package_states(cls.s1_ev) if cls.s1_ev else {}
        cls.doc_b_ckey = ""
        drafts_v1 = cls.ws_dir / ".auto-jade" / "drafts" / "v1"
        if drafts_v1.is_dir():
            for doc_dir in sorted(drafts_v1.iterdir()):
                if not doc_dir.is_dir():
                    continue
                for meta in sorted(doc_dir.glob("c*.meta"), reverse=True):
                    kv = {}
                    for line in meta.read_text(encoding="utf-8", errors="replace").splitlines():
                        if "=" in line:
                            k, v = line.split("=", 1)
                            kv[k.strip()] = v.strip()
                    if kv.get("path") == "doc_b.ad":
                        seq = int(meta.stem[1:])
                        length = int(kv.get("len", "0"))
                        cls.doc_b_ckey = f"{doc_dir.name}:{seq}:{length}"
                        break
                if cls.doc_b_ckey:
                    break

        s2_steps = ["6:send:0:OpenFile:doc_a.ad"]
        if cls.doc_b_ckey:
            s2_steps.append(f"16:send:0:RecoverCopy:{cls.doc_b_ckey}")
        cls.s2_rc, cls.s2_out, cls.s2_err, cls.s2_ev = run_ace_jade(
            workspace=cls.ws_dir,
            script=",".join(s2_steps),
            hold_ms=45000,
            min_frames=4,
            tick_ms=500,
            engine="ace",
            timeout=480,
        )
        cls.s2_states = package_states(cls.s2_ev) if cls.s2_ev else {}

    @classmethod
    def tearDownClass(cls) -> None:
        if getattr(cls, "locked_path", None) and cls.locked_path.exists():
            subprocess.run(
                ["icacls", str(cls.locked_path), "/remove:d", "*S-1-1-0"],
                check=False,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        if getattr(cls, "ws_dir", None):
            shutil.rmtree(cls.ws_dir, ignore_errors=True)

    def test_01_cold_boot_open_edit_save_frontmatter_persist(self) -> None:
        self.assertEqual(
            self.s1_rc, 0, f"Session 1 failed:\n{self.s1_out}\n{self.s1_err}"
        )
        self.assertIsNotNone(self.s1_ev)
        self.assertEqual(self.s1_states.get("status"), "ready")
        self.assertIn("REQ GET /api/ws_root", self.s1_err)
        self.assertIn("REQ GET /api/tree", self.s1_err)
        self.assertIn("REQ POST /api/write_wiki", self.s1_err)

        alpha_disk = self.s1_alpha_bytes.decode("utf-8")
        self.assertTrue(
            alpha_disk.startswith("---\ntitle: Alpha Doc\ntags:\n  - ace\n---\n"),
            f"Frontmatter not preserved verbatim: {alpha_disk!r}",
        )
        self.assertIn(ALPHA_UPDATED, alpha_disk)

        self.assertEqual(
            self.s2_rc, 0, f"Session 2 failed:\n{self.s2_out}\n{self.s2_err}"
        )
        self.assertIn("REQ POST /api/read_wiki", self.s2_err)
        self.assertEqual(self.s2_states.get("st_tab_count"), 2)
        self.assertEqual(
            (self.ws_dir / "doc_a.ad").read_text(encoding="utf-8"), alpha_disk
        )

    def test_02_draft_checkpoint_and_restart_recovery(self) -> None:
        self.assertIn("REQ POST /api/draft_checkpoint", self.s1_err)
        self.assertTrue(
            self.doc_b_ckey,
            "Expected draft checkpoint coordinates for doc_b.ad under .auto-jade/drafts/v1",
        )
        self.assertIn("REQ GET /api/draft_pending", self.s2_err)
        self.assertIn("REQ POST /api/draft_read", self.s2_err)
        self.assertEqual(
            self.s2_states.get("st_active_body"),
            BETA_DRAFT,
            f"Expected recovered draft body in st_active_body, got {self.s2_states.get('st_active_body')!r}",
        )
        self.assertEqual(self.s1_beta_bytes.decode("utf-8"), BETA_ORIG)
        self.assertEqual((self.ws_dir / "doc_b.ad").read_text(encoding="utf-8"), BETA_ORIG)

    def test_03_bad_save_write_denied_preserves_original_file(self) -> None:
        self.assertNotIn("VM_SESSION_FATAL", self.s1_out + self.s1_err)
        self.assertEqual(self.s1_states.get("st_active_path"), "readonly.ad")
        self.assertTrue(
            self.s1_states.get("st_active_dirty"),
            "Expected st_active_dirty to stay True after write-denied save",
        )
        self.assertTrue(
            str(self.s1_states.get("st_save_note") or "").strip(),
            "Expected non-empty st_save_note after write-denied save",
        )
        expected_bytes = LOCKED_ORIG.encode("utf-8")
        self.assertEqual(self.s1_locked_bytes, expected_bytes)
        self.assertEqual(self.locked_path.read_bytes(), expected_bytes)

    def test_04_multi_doc_isolation_and_vm_refusal(self) -> None:
        self.assertEqual(
            self.s1_states.get("st_tab_count"),
            3,
            f"Expected 3 isolated tabs in Session 1, got st_tab_count={self.s1_states.get('st_tab_count')}",
        )
        self.assertGreaterEqual(
            int(self.s1_states.get("st_edits") or 0),
            3,
            f"Expected >=3 isolated edits in Session 1, got st_edits={self.s1_states.get('st_edits')}",
        )
        self.assertEqual(self.s1_beta_bytes.decode("utf-8"), BETA_ORIG)
        self.assertEqual(self.s1_locked_bytes, LOCKED_ORIG.encode("utf-8"))

        rc, out, err, _ = run_ace_jade(
            workspace=self.ws_dir,
            hold_ms=1000,
            min_frames=1,
            tick_ms=100,
            engine="vm",
            timeout=60,
        )
        self.assertNotEqual(rc, 0, "Expected non-zero exit for AUTO_UI_ENGINE=vm")
        self.assertIn("VM_SESSION_FATAL", out + err)


if __name__ == "__main__":
    unittest.main()
