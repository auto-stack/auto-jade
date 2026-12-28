//! Preserve the SDK's version and history protocol on Windows, where its
//! RENAME_EXCHANGE implementation explicitly reports "unsupported".
use auto_host_runtime::a2r_std::fs as sdk;

pub fn jade_versioned_write(
    path: impl AsRef<str>,
    expected: impl AsRef<str>,
    text: impl AsRef<str>,
    mode: impl AsRef<str>,
) -> String {
    let result = sdk::versioned_write(
        path.as_ref(),
        expected.as_ref(),
        text.as_ref(),
        mode.as_ref(),
    );
    #[cfg(windows)]
    if mode.as_ref() == "replace" && result.starts_with("unsupported\n\natomic conditional replace")
    {
        return windows::commit(path.as_ref(), expected.as_ref(), text.as_ref())
            .unwrap_or_else(|e| format!("failed\n\n{e}\n"));
    }
    result
}

#[cfg(windows)]
mod windows {
    use super::sdk;
    use std::fs;
    use std::io::{self, Write};
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;

    fn replace(target: &Path, new: &Path, backup: &Path) -> io::Result<()> {
        #[link(name = "kernel32")]
        extern "system" {
            fn ReplaceFileW(
                target: *const u16,
                new: *const u16,
                backup: *const u16,
                flags: u32,
                reserved1: usize,
                reserved2: usize,
            ) -> i32;
        }
        let wide = |path: &Path| {
            path.as_os_str()
                .encode_wide()
                .chain([0])
                .collect::<Vec<_>>()
        };
        let (target, new, backup) = (wide(target), wide(new), wide(backup));
        let ok = unsafe { ReplaceFileW(target.as_ptr(), new.as_ptr(), backup.as_ptr(), 0, 0, 0) };
        if ok == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }

    fn version(raw: &str) -> Option<&str> {
        raw.strip_prefix("ok\n")?.split_once('\n').map(|(v, _)| v)
    }

    fn conflict(raw: &str) -> String {
        if let Some(v) = version(raw) {
            let body = raw.splitn(4, '\n').nth(3).unwrap_or_default();
            format!("conflict\n{v}\ndisk version changed\n{body}")
        } else {
            "conflict-unknown\n\ndisk version unavailable\n".into()
        }
    }

    pub(super) fn commit(path: &str, expected: &str, text: &str) -> io::Result<String> {
        use std::time::{SystemTime, UNIX_EPOCH};
        let target = Path::new(path);
        // A fresh sibling directory reserves the backup and rollback names.
        let tick = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let dir = target.with_file_name(format!(".jade-{}-{tick}", std::process::id()));
        fs::create_dir(&dir)?;
        let staged = dir.join("new");
        let backup = dir.join("old");
        let displaced = dir.join("rollback");
        let result = (|| {
            let mut handle = fs::File::create_new(&staged)?;
            handle.write_all(text.as_bytes())?;
            handle.sync_all()?;
            drop(handle);
            if fs::read(&staged)? != text.as_bytes() {
                return Err(io::Error::other("staged bytes differ"));
            }
            let before = sdk::versioned_read(path);
            if expected.is_empty() || version(&before) != Some(expected) {
                return Ok(conflict(&before));
            }
            if fs::symlink_metadata(target)?.permissions().readonly() {
                return Err(io::Error::other("readonly"));
            }
            // On any ambiguous result retain recoverable bytes and never
            // report success. Do not delete a displaced external version.
            let unknown = || format!("conflict-unknown\n\nrecovery: {}\n", dir.display());
            if let Err(err) = replace(target, &staged, &backup) {
                if backup.exists() || !target.exists() {
                    return Ok(unknown());
                }
                return Err(err);
            }
            let old = sdk::versioned_read(backup.to_string_lossy());
            let installed = sdk::versioned_read(path);
            let Some(v) = version(&installed) else {
                return Ok(unknown());
            };
            if installed.splitn(4, '\n').nth(3) != Some(text) {
                return Ok(unknown());
            }
            if version(&old) != Some(expected) {
                // A writer won between the last snapshot and ReplaceFileW.
                // Restore its version only while ours remains the target.
                if sdk::versioned_read(path) != installed
                    || replace(target, &backup, &displaced).is_err()
                {
                    return Ok(unknown());
                }
                if sdk::versioned_read(displaced.to_string_lossy()) != installed {
                    return Ok(unknown());
                }
                let _ = fs::remove_file(&displaced);
                return Ok(conflict(&sdk::versioned_read(path)));
            }
            let note = if fs::remove_file(&backup).is_err() {
                format!("cleanup-failed: {}", backup.display())
            } else {
                String::new()
            };
            Ok(format!("saved\n{v}\n{note}\n"))
        })();
        if !matches!(&result, Ok(r) if r.starts_with("conflict-unknown")) {
            let _ = fs::remove_file(staged);
            let _ = fs::remove_dir(dir);
        }
        result
    }
}
