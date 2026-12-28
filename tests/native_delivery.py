"""Exercise the released Windows EXE without an SDK, a browser, or a developer PATH."""
import ctypes
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from ctypes import wintypes as win


def native_windows(pid):
    titles = set()
    user = ctypes.windll.user32

    @ctypes.WINFUNCTYPE(win.BOOL, win.HWND, win.LPARAM)
    def inspect(hwnd, _):
        owner = win.DWORD()
        user.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == pid:
            title = ctypes.create_unicode_buffer(512)
            if user.GetWindowTextW(hwnd, title, len(title)) and (
                "AutoJade" in title.value or "玉简编辑正在准备" in title.value
            ):
                titles.add(title.value)
        return True

    user.EnumWindows(inspect, 0)
    return titles


def verify(source, sandbox):
    sandbox.mkdir(parents=True, exist_ok=False)
    bundle = sandbox / "玉简 desktop"
    shutil.copytree(source, bundle)
    exe = bundle / "auto-jade.exe"
    workspace = sandbox / "notes"
    workspace.mkdir()
    front = "---\ntitle: Jade Test\n---\n"
    body = "已保存 AutoJade native test"
    doc = workspace / "test.ad"
    initial = "文档📝 测试 abc 测试 结束 测试!"
    replaced = "文档📝 单处替换 abc 批量 结束 批量!"
    doc.write_bytes((front + "\n" + initial).encode())
    env = {k: os.environ[k] for k in ("SystemRoot", "WINDIR", "COMSPEC", "USERPROFILE", "SystemDrive")
           if k in os.environ}
    env["PATH"] = str(Path(env["SystemRoot"]) / "System32")
    # The isolated LOCALAPPDATA must receive the executable's embedded program.
    # An explicit AV directory would bypass the portable first-launch path.
    for key in ("TEMP", "TMP", "APPDATA", "LOCALAPPDATA", "XDG_STATE_HOME"):
        env[key] = str(sandbox / key)
        Path(env[key]).mkdir()
    env.update(AUTO_JADE_WORKSPACE=str(workspace), AUTO_AV_CACHE_DIAG="1",
               AUTO_UI_MIN_FRAMES="4", AUTO_UI_TICK_INTERVAL_MS="250",
               AUTO_UI_HOLD_MS="120000")
    startup = subprocess.STARTUPINFO()
    startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startup.wShowWindow = 0
    options = dict(cwd=sandbox, env=env, startupinfo=startup, stdin=subprocess.DEVNULL)
    subprocess.run([exe, "--self-check"], check=True, timeout=90, **options)
    reports = []
    for phase in ("replace", "edit", "reopen", "conflict"):
        ev = sandbox / (phase + ".json")
        env["AUTO_UI_EVIDENCE_PATH"] = str(ev)
        env["AUTO_UI_SCRIPT"] = "6:send:0:OpenFile:test.ad"
        if phase == "replace":
            env["AUTO_UI_SCRIPT"] += (
                ",14:await-click:0:ActDocReplace,20:await-type:0:DocFindQuery:测试"
                ",26:await-type:0:DocReplaceQuery:单处替换,34:await-click:0:DocReplaceOne"
                ",46:await-type:0:DocReplaceQuery:批量,56:await-click:0:DocReplaceAll,70:await-click:0:ActSave"
            )
        if phase == "edit":
            env["AUTO_UI_SCRIPT"] += f",24:await-type:0:SrcEdit:{front}\n{body},48:await-click:0:ActSave"
        external = b"External writer has saved this newer revision.\n"
        changed = False
        if phase == "conflict":
            env["AUTO_UI_SCRIPT"] += f",24:await-type:0:SrcEdit:{front}\n{body} pending,100:await-click:0:ActSave"
        start = time.monotonic()
        windows, onset, notice, dismissed = set(), None, None, False
        with (sandbox / (phase + ".log")).open("wb") as log:
            proc = subprocess.Popen([exe], stdout=log, stderr=log, **options)
            while proc.poll() is None:
                current = native_windows(proc.pid)
                windows.update(current)
                elapsed = time.monotonic() - start
                showing = any("玉简编辑正在准备" in title for title in current)
                if showing and notice is None:
                    notice = round(elapsed, 3)
                if any("AutoJade" in title for title in current) and onset is None:
                    onset = round(elapsed, 3)
                if onset and notice and not showing:
                    dismissed = True
                if phase == "conflict" and not changed and onset:
                    for draft in workspace.glob(".auto-jade/drafts/v1/*/*.body"):
                        if b" pending" in draft.read_bytes():
                            doc.write_bytes(external)
                            changed = True
                            break
                if elapsed > 240:
                    proc.kill()
                    proc.wait()
                    raise TimeoutError("Native editor did not exit")
                time.sleep(.1)
        report = dict(phase=phase, pid=proc.pid, windows=sorted(windows), first_window_s=onset,
                      notice_s=notice, dismissed=dismissed,
                      exit_code=proc.returncode, duration_s=round(time.monotonic() - start, 3))
        reports.append(report)
        print(json.dumps(report, ensure_ascii=False), flush=True)
        (sandbox / "windows.json").write_text(json.dumps(reports, indent=2), encoding="utf-8")
        if proc.returncode or not ev.is_file() or not onset or not dismissed:
            raise RuntimeError(f"{phase} failed; see {sandbox}")
        startup = (sandbox / (phase + ".log")).read_text(encoding="utf-8", errors="replace")
        if not any(marker in startup for marker in ("[ace-cache] HIT", "[ace-cache] FAST-HIT")):
            raise AssertionError(f"{phase} compiled the startup program instead of restoring it")
        if "[ace-lazy] STARTUP" in startup:
            raise AssertionError(f"{phase} unexpectedly rebuilt the editor")
        evidence = json.loads(ev.read_text(encoding="utf-8"))
        state = dict(evidence["sessions"][0]["package_states"][0])
        expected = replaced if phase == "replace" else body
        if evidence["errors"] or any(event["terminal"] != "Ok" for event in evidence["package_events"]):
            raise AssertionError(f"Unexpected UI error in {phase}")
        if state.get("status") != "ready" or expected not in state.get("st_active_body", ""):
            raise AssertionError(f"{phase} did not display the updated document")
        saved = doc.read_bytes()
        if phase == "conflict":
            if not changed or saved != external or not state.get("st_active_dirty") or not state.get("st_conflict_open"):
                raise AssertionError("Did not preserve both the external version and the pending edit")
        elif saved != (front + "\n" + expected).encode():
            raise AssertionError("Save omitted the body or changed YAML frontmatter")
    print("Verified native open, Unicode single and batch replace, edit, save, restart, reopen and external edit protection.")


if __name__ == "__main__":
    verify(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
