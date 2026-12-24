#!/usr/bin/env python3
"""PLAN-043 desktop driver for the native (AV) window: real XTest input only.

    DISPLAY=:99 av_drive.py --workspace <isolated copy> --steps <steps.json> --report <out.json> --shots <dir>

Input goes through XTest — the X server's own input extension, i.e. the path a
physical keyboard and mouse take (winit → iced → the widget's handle_input).
Nothing is injected into the app and no store message is dispatched by hand.

The script performs the steps and reports what reached the host — the draft
checkpoints the host wrote (base64, byte-exact) and whether the document file
on disk still equals the step's input copy. It judges nothing; the case does.

Step ops (all optional fields except `op`):
  open    row                      click the file tree row (index in the sorted list)
  goto    line, col                click the editor, Ctrl+Home, Down×line, Home, Right×col
  type    text                     real key presses
  key     name[, mods]             one key, e.g. "Return", "s+ctrl", "e+ctrl"
  wait    path                     block until the host wrote a new draft record since the
                                  previous step on that path started (type/key)
  grab    path                     record the document's latest checkpoint + file bytes
  shot    name                     screenshot of the window
  click   x, y
  pause   seconds                  just wait
  markui  x, y, w, h               remember a screen region of the window
  waitui  x, y, w, h               block until that region differs from the mark
  waitsame x, y, w, h              block until that region is back at the mark
  wmclose                         the window manager's close (WM_DELETE_WINDOW)
  waitsign timeout                block until the window is gone (the app exited)
  kill9                           SIGKILL the window's process (a crash; last step)

PLAN-045: AUTO_JADE_DRAFT_ROOTS (":"-separated) adds draft store roots to the
record scan, e.g. the user data directory that protects files outside the
workspace; `path` may then be an absolute source path.

Any step may carry `name` (copied into the report) and `path`.
  file    path                     record the file bytes only
"""
import argparse
import base64
import signal
import subprocess
import glob
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from Xlib import X  # noqa: E402
from Xlib.protocol import event as xevent  # noqa: E402
from xinput import Window  # noqa: E402

FOLDER_Y = 130      # the workspace's single folder row
FIRST_FILE_Y = 163  # first file row once the folder is expanded (32 px pitch)
ROW_PITCH = 32
EDITOR_X = 600
EDITOR_LINE1_Y = 101
KEY_GAP = 0.03
SETTLE = 0.18


def read(path):
    with open(path, 'rb') as f:
        return f.read()


def b64(data):
    return base64.b64encode(data).decode()


PATH2DOC = {}


def _meta(raw):
    m = {}
    for line in raw.splitlines():
        if '=' in line:
            k, v = line.split('=', 1)
            m[k] = v
    return m


def drafts_for(ws, rel):
    """The host's draft records for the document at `rel`, oldest first.

    event=checkpoint: a dirty buffer the host saved (c*.body = whole buffer,
                      c*.orig = saved source, byte-exact)
    event=discarded: the buffer went back to the saved source and the host
                      settled the checkpoint (s*.meta, body removed)
    """
    roots = [os.path.join(ws, '.auto-jade', 'drafts', '*', '*')]
    for extra in os.environ.get('AUTO_JADE_DRAFT_ROOTS', '').split(':'):
        if extra:
            roots.append(os.path.join(extra, 'drafts', '*', '*'))
    out = []
    metas = []
    for root in roots:
        metas.extend(glob.glob(os.path.join(root, '*.meta')))
    for meta in metas:
        stem = meta[:-5]
        name = os.path.basename(stem)
        m = _meta(read(meta).decode('utf8'))
        doc = m.get('doc')
        if m.get('path'):
            PATH2DOC[m['path']] = doc
        if PATH2DOC.get(rel) != doc:
            continue
        rec = {
            'seq': int(name[1:6]),
            'kind': m.get('event'),
            'erev': int(m.get('erev', m.get('settle_erev', '0'))),
            'meta': read(meta).decode('utf8'),
            'at': m.get('at'),
            'mtime': os.path.getmtime(meta),
        }
        if name.startswith('c'):
            rec['body'] = b64(read(stem + '.body'))
            rec['orig'] = b64(read(stem + '.orig')) if os.path.exists(stem + '.orig') else ''
        out.append(rec)
    out.sort(key=lambda r: (r['mtime'], r['seq']))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--workspace', required=True)
    ap.add_argument('--steps', required=True)
    ap.add_argument('--report', required=True)
    ap.add_argument('--shots', required=True)
    ap.add_argument('--skip-expand', action='store_true')
    a = ap.parse_args()
    steps = json.load(open(a.steps))
    os.makedirs(a.shots, exist_ok=True)
    w_ = Window(os.environ.get('DISPLAY', ':99'))
    w = w_
    report = {'steps': [], 'workspace': a.workspace}
    base = {}  # path → the record files present when the last step on it began
    marks = {}  # (x, y, w, h) → mean colour of the region when marked

    def region(x, y, w, h):
        g = w_.w.get_geometry()
        raw = w_.w.get_image(x, y, min(w, g.width - x), min(h, g.height - y), X.ZPixmap, 0xffffffff)
        w_.flush()
        data = bytes(raw.data)
        n = w * h
        return (sum(data[2::4]) / n, sum(data[1::4]) / n, sum(data[0::4]) / n)


    def begin(path):
        if path:
            base[path] = {(r['seq'], r['kind'], r['mtime']) for r in drafts_for(a.workspace, path)}
    if not a.skip_expand:
        w.click(70, FOLDER_Y, settle=0.8)  # expand the only folder

    def key(spec):
        parts = spec.split('+')
        name, mods = parts[0], [m for m in parts[1:] if m]
        w.key(name, *mods)
        time.sleep(KEY_GAP)

    for i, step in enumerate(steps):
        rec = {'op': step['op'], 'at': round(time.time(), 3)}
        if step.get('path'):
            rec['path'] = step['path']
        if step.get('name'):
            rec['name'] = step['name']
        if step['op'] != 'wait':
            begin(step.get('path'))
        if step['op'] == 'open':
            w.click(70, FIRST_FILE_Y + ROW_PITCH * step['row'], settle=step.get('settle', 0.45))
            # Opening is asynchronous: the host records the document in
            # recents.txt when the open completes — wait for that, so the
            # keys that follow go to this document.
            recents = os.path.join(a.workspace, '.auto-jade', 'recents.txt')
            till = time.time() + step.get('open_timeout', 6.0)
            while time.time() < till:
                if os.path.exists(recents) and step.get('path') and step['path'] in read(recents).decode('utf8'):
                    break
                time.sleep(0.02)
            rec['opened'] = os.path.exists(recents) and bool(step.get('path')) and step['path'] in read(recents).decode('utf8')
        elif step['op'] == 'goto':
            w.click(EDITOR_X, EDITOR_LINE1_Y, settle=SETTLE)
            key('Home+ctrl')
            for _ in range(step.get('line', 0)):
                key('Down')
            key('Home')
            for _ in range(step.get('col', 0)):
                key('Right')
        elif step['op'] == 'type':
            w.type(step['text'])
        elif step['op'] == 'key':
            for k in step['keys']:
                key(k)
        elif step['op'] == 'wait':
            # A settle replaces the checkpoint record, so count new RECORD
            # FILES (seq, kind, mtime), not the length of the list.
            seen = base.get(step['path'], set())
            rec['before'] = len(seen)
            fresh = []
            till = time.time() + step.get('timeout', 3.0)
            while time.time() < till:
                now = drafts_for(a.workspace, step['path'])
                fresh = [r for r in now if (r['seq'], r['kind'], r['mtime']) not in seen]
                if fresh:
                    break
                time.sleep(0.01)
            rec['waited'] = round(time.time() - rec['at'], 3)
            rec['drafts'] = fresh
            rec['records'] = [(r['seq'], r['kind']) for r in drafts_for(a.workspace, step['path'])]
        elif step['op'] == 'grab':
            rec['path'] = step['path']
            rec['drafts'] = drafts_for(a.workspace, step['path'])[-1:]
        elif step['op'] == 'file':
            rec['path'] = step['path']
        elif step['op'] == 'externalwrite':
            pth = os.path.join(a.workspace, step['path'])
            st = os.stat(pth) if os.path.exists(pth) else None
            with open(pth, 'wb') as fh:
                fh.write(base64.b64decode(step['b64']))
            if step.get('keepstat') and st is not None:
                os.utime(pth, (st.st_atime, st.st_mtime))
            rec['written'] = True
        elif step['op'] == 'waitbytes':
            pth = os.path.join(a.workspace, step['path'])
            want = base64.b64decode(step['b64'])
            till = time.time() + step.get('timeout', 6.0)
            ok = False
            while time.time() < till:
                if os.path.exists(pth) and read(pth) == want:
                    ok = True
                    break
                time.sleep(0.03)
            rec['matched'] = ok
            rec['waited'] = round(time.time() - rec['at'], 3)
        elif step['op'] == 'shot':
            rec['shot'] = w.shot(os.path.join(a.shots, step['name'] + '.png'))
        elif step['op'] == 'markui':
            marks[(step['x'], step['y'], step['w'], step['h'])] = region(step['x'], step['y'], step['w'], step['h'])
        elif step['op'] == 'waitui':
            # UI state has no host record (entering the preview writes none):
            # wait until the marked region of the window changed.
            key_ = (step['x'], step['y'], step['w'], step['h'])
            before = marks[key_]
            till = time.time() + step.get('timeout', 5.0)
            after = region(*key_)
            while time.time() < till and max(abs(a - b) for a, b in zip(before, after)) < 6:
                time.sleep(0.05)
                after = region(*key_)
            rec['changed'] = max(abs(a - b) for a, b in zip(before, after)) >= 6
        elif step['op'] == 'waitsame':
            # Back at the mark (a dialog closed): mean colour within 6 of it.
            key_ = (step['x'], step['y'], step['w'], step['h'])
            before = marks[key_]
            till = time.time() + step.get('timeout', 5.0)
            after = region(*key_)
            while time.time() < till and max(abs(a - b) for a, b in zip(before, after)) >= 6:
                time.sleep(0.05)
                after = region(*key_)
            rec['restored'] = max(abs(a - b) for a, b in zip(before, after)) < 6
        elif step['op'] == 'wmclose':
            # What a window manager sends for the close button.
            protocols = w_.d.intern_atom('WM_PROTOCOLS')
            delete = w_.d.intern_atom('WM_DELETE_WINDOW')
            w_.w.send_event(xevent.ClientMessage(
                window=w_.w, client_type=protocols, data=(32, [int(delete), 0, 0, 0, 0])))
            w_.flush()
            time.sleep(step.get('settle', 0.5))
            rec['sent'] = True
        elif step['op'] == 'waitsign':
            till = time.time() + step.get('timeout', 8.0)
            gone = False
            while time.time() < till and not gone:
                try:
                    out = subprocess.run(['xwininfo', '-root', '-tree'], env={**os.environ, 'DISPLAY': os.environ.get('DISPLAY', ':99')}, capture_output=True, text=True).stdout
                    gone = '玉简编辑' not in out
                except Exception:
                    gone = False
                if not gone:
                    time.sleep(0.05)
            rec['gone'] = gone
        elif step['op'] == 'kill9':
            # The window's own process dies without any cleanup (a crash).
            out = subprocess.run(['xprop', '-id', hex(int(w_.w.id)), '_NET_WM_PID'], env={**os.environ, 'DISPLAY': os.environ.get('DISPLAY', ':99')}, capture_output=True, text=True).stdout
            m_ = re.search(r'= (\d+)', out)
            pid = int(m_.group(1)) if m_ else 0
            rec['pid'] = pid
            if pid:
                os.kill(pid, signal.SIGKILL)
            rec['killed'] = bool(pid)
        elif step['op'] == 'pause':
            time.sleep(step['seconds'])
        elif step['op'] == 'click':
            w.click(step['x'], step['y'], settle=step.get('settle', SETTLE))
        else:
            raise SystemExit(f'unknown op {step["op"]}')
        if step.get('path'):
            p = os.path.join(a.workspace, step['path'])
            rec['file'] = b64(read(p)) if os.path.exists(p) else None
            if os.path.exists(p):
                st = os.stat(p)
                rec['mtime_ns'] = st.st_mtime_ns
                rec['ino'] = st.st_ino
        report['steps'].append(rec)
    try:
        g = w.w.get_geometry()
        report['window'] = g.width, g.height
    except Exception:
        report['window'] = None  # the window is gone (the app exited)
    report['drafts_dir'] = sorted(os.path.relpath(d, a.workspace) for d in glob.glob(os.path.join(a.workspace, '.auto-jade', 'drafts', '*', '*')))
    with open(a.report, 'w') as f:
        json.dump(report, f)
    print(f'[045] av_drive: {len(report["steps"])} steps -> {a.report}')


if __name__ == '__main__':
    main()
