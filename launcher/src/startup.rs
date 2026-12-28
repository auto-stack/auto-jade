//! A short-lived native status panel while AV prepares the editor.
//! It never takes focus and only the editor window owned by this process can dismiss it.
use std::ptr::null_mut;
use std::sync::mpsc::{self, Sender};
use std::thread;
use std::time::Duration;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM},
    Graphics::Gdi::{GetStockObject, DEFAULT_GUI_FONT},
    System::SystemServices::{SS_CENTER, SS_CENTERIMAGE},
    UI::WindowsAndMessaging::*,
};

pub struct Notice {
    done: Option<Sender<()>>,
    worker: Option<thread::JoinHandle<()>>,
}

unsafe extern "system" fn inspect(hwnd: HWND, output: LPARAM) -> i32 {
    let mut pid = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == std::process::id() && IsWindowVisible(hwnd) != 0 {
        let mut title = [0u16; 128];
        let size = GetWindowTextW(hwnd, title.as_mut_ptr(), title.len() as i32);
        if String::from_utf16_lossy(&title[..size as usize]).contains("AutoJade") {
            *(output as *mut bool) = true;
            return 0;
        }
    }
    1
}

pub fn show() -> Notice {
    let (done, stop) = mpsc::channel();
    let worker = thread::spawn(move || unsafe {
        let class: Vec<u16> = "STATIC\0".encode_utf16().collect();
        let title: Vec<u16> = "玉简编辑正在准备工作区，请稍候…\0".encode_utf16().collect();
        let hwnd = CreateWindowExW(
            WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            class.as_ptr(),
            title.as_ptr(),
            WS_POPUP | WS_BORDER | SS_CENTER | SS_CENTERIMAGE,
            (GetSystemMetrics(SM_CXSCREEN) - 360) / 2,
            (GetSystemMetrics(SM_CYSCREEN) - 88) / 2,
            360,
            88,
            null_mut(),
            null_mut(),
            null_mut(),
            null_mut(),
        );
        if hwnd.is_null() {
            return;
        }
        SendMessageW(
            hwnd,
            WM_SETFONT,
            GetStockObject(DEFAULT_GUI_FONT) as usize,
            1,
        );
        ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        let mut msg: MSG = std::mem::zeroed();
        loop {
            while PeekMessageW(&mut msg, null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let mut ready = false;
            EnumWindows(Some(inspect), &mut ready as *mut bool as LPARAM);
            if ready || stop.recv_timeout(Duration::from_millis(80)).is_ok() {
                break;
            }
        }
        DestroyWindow(hwnd);
    });
    Notice {
        done: Some(done),
        worker: Some(worker),
    }
}

impl Drop for Notice {
    fn drop(&mut self) {
        if let Some(done) = self.done.take() {
            let _ = done.send(());
        }
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}
