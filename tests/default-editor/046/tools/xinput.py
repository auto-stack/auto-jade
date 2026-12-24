#!/usr/bin/env python3
"""PLAN-043 desktop driver library: real input into the AutoJade window.

Input goes through XTest — the X server's own input extension, i.e. the same
path a physical keyboard and mouse take (winit → iced → the widget's
`handle_input`). Nothing is injected into the app.
"""
import os
import subprocess
import time

from Xlib import display as xdisplay, X
from Xlib.ext import xtest
from Xlib import XK

MODS = {'ctrl': 'Control_L', 'shift': 'Shift_L', 'alt': 'Alt_L'}


class Window:
    def __init__(self, display_name, title='玉简编辑'):
        self.d = xdisplay.Display(display_name)
        self.title = title
        self.w = self._find()
        if self.w is None:
            raise SystemExit('NO_WINDOW')
        self.w.set_input_focus(X.RevertToParent, X.CurrentTime)
        self.flush()

    def _find(self):
        env = {**os.environ, 'DISPLAY': self.d.get_display_name()}
        out = subprocess.run(['xwininfo', '-root', '-tree'], env=env, capture_output=True, text=True).stdout
        for line in out.splitlines():
            if self.title in line and '("" "")' in line:
                return self.d.create_resource_object('window', int(line.strip().split()[0], 16))
        return None

    def flush(self):
        # The display is shared; an unrelated error raised by another client's
        # request makes python-xlib's sync() throw. Every key is released
        # before flushing, so flushing is all delivery needs.
        try:
            self.d.sync()
        except Exception:
            self.d.flush()

    def keycode(self, name):
        sym = getattr(XK, 'XK_' + name, None)
        if sym is None and len(name) == 1:
            sym = ord(name)
        if sym is None or sym == 0:
            raise ValueError(f'unknown key {name!r}')
        return self.d.keysym_to_keycode(sym)

    def _press(self, kc):
        xtest.fake_input(self.d, X.KeyPress, kc)

    def _release(self, kc):
        xtest.fake_input(self.d, X.KeyRelease, kc)

    def key(self, name, *mods):
        """Press and release one key with modifiers, e.g. key('Home', 'ctrl')."""
        mcs = [self.keycode(MODS[m]) for m in mods]
        for mc in mcs:
            self._press(mc)
        kc = self.keycode(name)
        self._press(kc)
        time.sleep(0.015)
        self._release(kc)
        for mc in reversed(mcs):
            self._release(mc)
        self.flush()
        time.sleep(0.05)

    def type(self, text):
        for ch in text:
            if ch.isupper():
                self.key(ch, 'shift')
            else:
                self.key(ch)
            time.sleep(0.05)

    def click(self, x, y, settle=0.6):
        xtest.fake_input(self.d, X.MotionNotify, x=x, y=y)
        self.flush()
        time.sleep(0.08)
        xtest.fake_input(self.d, X.ButtonPress, 1)
        self.flush()
        time.sleep(0.06)
        xtest.fake_input(self.d, X.ButtonRelease, 1)
        self.flush()
        time.sleep(settle)

    def shot(self, path):
        from PIL import Image
        g = self.w.get_geometry()
        raw = self.w.get_image(0, 0, g.width, g.height, X.ZPixmap, 0xffffffff)
        Image.frombytes('RGB', (g.width, g.height), raw.data, 'raw', 'BGRX').save(path)
        return path
