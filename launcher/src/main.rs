//! AutoJade native editor. AV mounts from embedded modules, then calls the
//! checked Rust DLL in this process. No HTTP server or external UI host.
#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

use std::env;
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

#[cfg(windows)]
mod startup;

type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
const VERSION: &str = env!("CARGO_PKG_VERSION");
const MODULES: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/modules.rs"));
const PROGRAM: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/program.rs"));

fn configure_program(root: &Path) -> std::io::Result<()> {
    if env_path("AUTO_AV_CACHE_DIR").is_some()
        || env::var("AUTO_AV_CACHE").is_ok_and(|v| v == "0" || v.eq_ignore_ascii_case("false"))
    {
        return Ok(());
    }
    let cache = root.join(concat!("av-", env!("JADE_PROGRAM_ID")));
    if !PROGRAM.is_empty() && !cache.is_dir() {
        // Per-process staging keeps simultaneous first launches from exposing
        // partial code. A competing process may finish the same install first.
        let stage = tempfile::Builder::new()
            .prefix("av-stage-")
            .tempdir_in(root)?;
        for (relative, bytes) in PROGRAM {
            let path = stage.path().join(relative);
            fs::create_dir_all(path.parent().unwrap())?;
            fs::write(path, bytes)?;
        }
        if let Err(error) = fs::rename(stage.path(), &cache) {
            if !cache.is_dir() {
                return Err(error);
            }
        }
    }
    env::set_var("AUTO_AV_CACHE_DIR", cache);
    Ok(())
}

fn mount(root: &Path) -> Result<()> {
    // The AV resolver and checked backend both read the package by path.
    // Never treat the installation directory or a document folder as a package.
    let manifest = format!(
        r#"name: "auto-jade"
version: "{VERSION}"
scene: "ui"
render: "vm"
title: "AutoJade"
title_zh: "玉简编辑"
icon: "book-open"
category: "editor"
opens: ".md,.ad"
window: "1100x750"
dep themes {{
    path: "vendor/themes"
}}
api: "rust"
rust_sidecar {{
    modules: ["jade_windows:src/back/jade_windows/engine.rs"]
}}
"#
    );
    fs::create_dir_all(root)?;
    fs::write(root.join("pac.at"), manifest)?;
    for (relative, bytes) in MODULES {
        let path = root.join(relative);
        fs::create_dir_all(path.parent().unwrap())?;
        fs::write(&path, bytes)?;
    }
    Ok(())
}

fn env_path(name: &str) -> Option<PathBuf> {
    env::var_os(name)
        .filter(|p| !p.is_empty())
        .map(PathBuf::from)
}

fn data_dir() -> Result<PathBuf> {
    if let Some(dir) = env_path("AUTO_JADE_DATA_DIR") {
        return Ok(std::path::absolute(dir)?);
    }
    let base = env_path("APPDATA")
        .or_else(|| env_path("XDG_DATA_HOME"))
        .or_else(|| env_path("HOME").map(|home| home.join(".local/share")))
        .ok_or("Unable to find the AutoJade user data directory")?;
    Ok(base.join("auto-jade"))
}

fn configure(args: &[OsString]) -> Result<()> {
    let data = data_dir()?;
    fs::create_dir_all(&data)?;
    env::set_var("AUTO_JADE_DATA_DIR", &data);
    let mut workspace = env_path("AUTO_JADE_WORKSPACE");
    let mut open = Vec::new();
    let mut args = args.iter();
    while let Some(arg) = args.next() {
        let path = match arg.to_str() {
            Some("--workspace" | "--data-dir") => {
                workspace = Some(args.next().ok_or("Missing workspace path")?.into());
                continue;
            }
            Some("--open") => args.next().ok_or("Missing document path")?,
            Some(s) if s.starts_with('-') => return Err(format!("Unknown option {s}").into()),
            _ => arg,
        };
        open.push(std::path::absolute(path)?.to_string_lossy().into_owned());
    }
    if !open.is_empty() {
        env::set_var("AUTO_OPEN_PATHS", open.join("\n"));
    }
    let standalone = env_path("AUTO_OPEN_PATHS").is_some()
        || env_path("AUTO_OPEN_PATH").is_some()
        || env_path("AUTO_JADE_OPEN_QUEUE").is_some();
    if standalone && workspace.is_none() {
        env::set_var("AUTO_JADE_STANDALONE", "1");
    } else {
        let dir = std::path::absolute(workspace.unwrap_or_else(|| data.join("workspace")))?;
        fs::create_dir_all(&dir)?;
        if fs::read_dir(&dir)?.next().is_none() {
            let mut welcome = fs::File::create_new(dir.join("Welcome.ad"))?;
            use std::io::Write;
            writeln!(
                welcome,
                "# 欢迎使用 AutoJade 玉简编辑\n\n使用 Ctrl+Shift+P 打开命令面板。"
            )?;
        }
        env::set_var("AUTO_JADE_WORKSPACE", dir);
    }
    Ok(())
}

fn run() -> Result<()> {
    let args = env::args_os().skip(1).collect::<Vec<_>>();
    if let [arg] = args.as_slice() {
        if arg == "--version" || arg == "--help" {
            println!("AutoJade {VERSION} [--workspace DIR] [--open FILE] [FILE ...]");
            return Ok(());
        }
    }
    // Release preparation is explicitly invoked by the build script. The
    // receipt binds the DLL to these exact modules and executable bytes.
    if let [arg, project, output] = args.as_slice() {
        if arg == "--prepare-rq-backend"
            && env::var("AUTO_JADE_BUILD_BACKEND").as_deref() == Ok("1")
        {
            let root = Path::new(project);
            mount(root)?;
            auto_web::api_gen::package_desktop_backend(root, Path::new(output))
                .map_err(|e| e.to_string())?;
            return Ok(());
        }
    }

    let check_only = matches!(args.as_slice(), [arg] if arg == "--self-check");
    if !check_only {
        configure(&args)?;
    }
    let deployment = env::current_exe()?
        .parent()
        .ok_or("Missing installation path")?
        .join("native");
    // A stable path lets AV validate its cache across launches. Each process
    // owns a fresh directory, even after a crash or on concurrent launches.
    let local = env_path("LOCALAPPDATA")
        .or_else(|| env_path("XDG_CACHE_HOME"))
        .or_else(|| env_path("HOME").map(|home| home.join(".cache")));
    let private_tmp;
    let cache_root = if let Some(dir) = local {
        dir.join("auto-jade")
    } else {
        private_tmp = tempfile::Builder::new().prefix("auto-jade-").tempdir()?;
        private_tmp.path().to_owned()
    };
    fs::create_dir_all(&cache_root)?;
    let modules = tempfile::Builder::new()
        .prefix(&format!("editor-{VERSION}"))
        .rand_bytes(0)
        .tempdir_in(&cache_root)
        .or_else(|_| {
            tempfile::Builder::new()
                .prefix("editor-")
                .tempdir_in(&cache_root)
        })?;
    let root = modules.path();
    mount(root)?;
    env::set_var("AUTO_PROJECT_DIR", root);
    env::set_var("AUTO_OS_APP_ID", "auto-jade");
    env::set_var("AUTO_UI_ENGINE", "ace");
    env::set_var("AUTO_UI_AV_WINDOW", "independent");
    if !check_only {
        if let Err(error) = configure_program(&cache_root) {
            eprintln!("AutoJade: local program cache unavailable: {error}");
            env::set_var("AUTO_AV_CACHE", "0");
        }
    }
    env::set_var("AUTO_VM_TITLE", "AutoJade");
    env::set_var("AUTO_VM_WINDOW", "1100x750");
    if env::var_os("ICED_BACKEND").is_none() {
        env::set_var("ICED_BACKEND", "tiny-skia");
    }
    env::set_var("AUTO_UI_BACK_TOPOLOGY", "merged");
    env::remove_var("AUTO_UI_CHECKED_BACK_SPLIT");
    #[cfg(windows)]
    let _notice = (!check_only).then(startup::show);
    let entry = root.join("src/front/app.at");
    let artifact =
        auto_web::api_gen::open_desktop_backend(root, &deployment).map_err(|e| e.to_string())?;
    let _backend = auto_ui_runtime::native_proxy::register_checked_rust_backend(
        &root.join("src/back/api.at"),
        artifact,
    )?;
    if !check_only {
        auto_ui_runtime::native_proxy::install_vm_sys_kill_gate_from_env()?;
        auto_ui_runtime::install_ui_host_capabilities();
        auto_ui_runtime::ui::ace_app_storage::bind(&entry);
        auto_ui_runtime::run_ace_node_desktop_app_entry_with_access(&entry, None)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("AutoJade: {error}");
        #[cfg(windows)]
        if !env::args_os().any(|a| a == "--prepare-rq-backend" || a == "--self-check")
            && env::var_os("AUTO_UI_EVIDENCE_PATH").is_none()
        {
            #[link(name = "user32")]
            extern "system" {
                fn MessageBoxW(
                    hwnd: isize,
                    text: *const u16,
                    caption: *const u16,
                    flags: u32,
                ) -> i32;
            }
            let message: Vec<_> = format!("AutoJade 启动失败\n{error}\0")
                .encode_utf16()
                .collect();
            let title: Vec<_> = "AutoJade\0".encode_utf16().collect();
            unsafe {
                MessageBoxW(0, message.as_ptr(), title.as_ptr(), 0x10);
            }
        }
        std::process::exit(1);
    }
}
