use std::{env, fs, path::Path};

fn windows_resource() {
    let out = std::path::PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let version = env::var("CARGO_PKG_VERSION").unwrap();
    let components = version.replace('.', ",");
    println!("cargo:rerun-if-changed=auto-jade.ico");
    fs::copy("auto-jade.ico", out.join("auto-jade.ico")).unwrap();
    fs::write(
        out.join("app.rc"),
        format!(
            r#"1 ICON "auto-jade.ico"
1 VERSIONINFO
FILEVERSION {components},0
PRODUCTVERSION {components},0
BEGIN
  BLOCK "StringFileInfo" BEGIN
    BLOCK "040904B0" BEGIN
      VALUE "ProductName", "AutoJade"
      VALUE "FileDescription", "AutoJade"
      VALUE "FileVersion", "{version}"
      VALUE "ProductVersion", "{version}"
    END
  END
  BLOCK "VarFileInfo" BEGIN
    VALUE "Translation", 0x0409, 1200
  END
END
"#
        ),
    )
    .unwrap();
    let rc = env::var_os("ProgramFiles(x86)")
        .and_then(|dir| fs::read_dir(Path::new(&dir).join("Windows Kits/10/bin")).ok())
        .and_then(|kits| {
            kits.flatten()
                .map(|d| d.path().join("x64/rc.exe"))
                .filter(|p| p.is_file())
                .max()
        })
        .unwrap_or_else(|| "rc.exe".into());
    let result = std::process::Command::new(rc)
        .current_dir(&out)
        .args(["/nologo", "/fo", "app.res", "app.rc"])
        .status()
        .expect("Windows SDK rc.exe");
    assert!(result.success(), "Windows resource compilation failed");
    println!("cargo:rustc-link-arg={}", out.join("app.res").display());
}

// Resolve the desktop adapters at build time. The development renderer keeps
// its own bindings. All editor state and backend calls remain in the app.
fn native_source(name: &str, source: String) -> String {
    match name {
        "src/front/app.at" => source
            .replace("use bps.navigation.filetree.tree_", "use jade_tree_")
            .replace("use themes.themes: Auto", "")
            .replace("code_editor_parse_json(", "json.to_value(")
            .replace("code_editor_cancel_anchor_reveal()", "")
            .replace(
                "fn tree_row_cls(",
                concat!(include_str!("native_app.at"), "\nfn tree_row_cls("),
            ),
        "src/front/editor_store.at" => {
            // The native edit API does not emit DOM input events. Commit its
            // result through the same Store path as keyboard input, exactly once.
            let applied = ".doc_replace_applied = .doc_replace_applied +";
            let commit = format!(
                "store.SrcEdit(code_editor_text(.active_key))\n                        {applied}"
            );
            assert_eq!(source.matches(applied).count(), 2);
            source
                .replace(applied, &commit)
                .replace(
                    "code_editor_replace_range(.active_key, ",
                    "jade_replace_range(.active_key, .active_body, ",
                )
                .replace(
                    "var patches str = doc_reverse_patches_json(matches, .doc_replace_q)",
                    "",
                )
                .replace(
                    "code_editor_replace_batch(.active_key, patches)",
                    "jade_replace_batch(.active_key, .active_body, matches, .doc_replace_q)",
                )
                .replace("code_editor_get_selection(", "code_editor_view_snapshot(")
                .replace(
                    "code_editor_read_mode_copy()",
                    "code_editor_copy(.active_key)",
                )
                .replace(
                    "code_editor_read_mode_select_all()",
                    "code_editor_select_all(.active_key)",
                )
                .replace("code_editor_reveal_range(", "jade_reveal_range(")
                .replace("code_editor_cancel_anchor_reveal()", "")
                .replace(r#"{\"from\":"#, r#"{\"start\":"#)
                .replace(r#",\"to\":"#, r#",\"end\":"#)
                .replace(
                    "store EditorStore {",
                    concat!(include_str!("native_store.at"), "\nstore EditorStore {"),
                )
        }
        "src/front/status_bar.at" => source.replace(".charCodeAt(0)", ".char_at(0).to_codepoint()"),
        _ => source,
    }
}

// Only the portable program store is embedded. In particular, app-fast-v1
// references build-machine paths and is recreated by AutoUI at run time.
fn emit_program(out: &Path) {
    use std::hash::{DefaultHasher, Hasher};
    println!("cargo:rerun-if-env-changed=AUTO_JADE_PROGRAM_DIR");
    let mut files = String::from("&[\n");
    let mut digest = DefaultHasher::new();
    if let Some(root) = env::var_os("AUTO_JADE_PROGRAM_DIR").filter(|s| !s.is_empty()) {
        let root = Path::new(&root);
        println!("cargo:rerun-if-changed={}", root.display());
        let mut paths = vec![root.join("AC783-STORE.marker"), root.join("journal.db")];
        let chunks = root.join("blocks/blobs/ch");
        for entry in fs::read_dir(chunks).expect("missing AV program") {
            let entry = entry.unwrap();
            let name = entry.file_name();
            let name = name.to_str().expect("invalid chunk name");
            assert!(
                name.len() == 67
                    && name.starts_with("chk")
                    && name.as_bytes()[3..].iter().all(u8::is_ascii_hexdigit)
            );
            paths.push(entry.path());
        }
        assert!(paths.len() > 2, "missing AV code");
        paths.sort();
        for path in paths {
            assert!(path.symlink_metadata().unwrap().is_file());
            let name = path
                .strip_prefix(root)
                .unwrap()
                .to_str()
                .unwrap()
                .replace('\\', "/");
            let bytes = fs::read(&path).unwrap();
            digest.write(name.as_bytes());
            digest.write(&bytes);
            files.push_str(&format!("({name:?}, include_bytes!({path:?}) as &[u8]),\n"));
        }
    }
    // This is a directory discriminator only. AV still verifies the package
    // identity and admits the cached code before executing any function.
    println!("cargo:rustc-env=JADE_PROGRAM_ID={:016x}", digest.finish());
    files.push_str("]\n");
    fs::write(out.join("program.rs"), files).unwrap();
}

fn main() {
    if env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        // The AV loader traverses Jade's full editor/store tree on the UI thread.
        println!("cargo:rustc-link-arg=/STACK:268435456");
        windows_resource();
    }
    println!("cargo:rerun-if-env-changed=AUTO_LANG_ROOT");
    println!("cargo:rerun-if-changed=native_app.at");
    println!("cargo:rerun-if-changed=native_store.at");
    let lang = env::var_os("AUTO_LANG_ROOT")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| "../../auto-lang".into());
    let mut modules = vec![
        (
            "src/back/jade_windows/engine.rs".to_string(),
            std::path::PathBuf::from("../src/back/jade_windows/engine.rs"),
        ),
        (
            "src/back/jade_windows/mod.at".to_string(),
            std::path::PathBuf::from("../src/back/jade_windows/mod.at"),
        ),
    ];
    for subdir in ["src/front", "src/back", "vendor/themes"] {
        let dir = Path::new("..").join(subdir);
        println!("cargo:rerun-if-changed={}", dir.display());
        for entry in fs::read_dir(&dir).unwrap() {
            let path = entry.unwrap().path();
            if path.extension().is_some_and(|e| e == "at") {
                modules.push((
                    format!("{subdir}/{}", path.file_name().unwrap().to_str().unwrap()),
                    path,
                ));
            }
        }
    }
    for file in ["tree_icon.at", "tree_util.at"] {
        let path = lang
            .join("packages/blueprints/navigation/filetree")
            .join(file);
        println!("cargo:rerun-if-changed={}", path.display());
        modules.push((format!("src/front/jade_{file}"), path));
    }
    modules.sort();
    let out = std::path::PathBuf::from(env::var_os("OUT_DIR").unwrap());
    emit_program(&out);
    let mut generated = String::from("&[\n");
    for (name, path) in modules {
        let source = native_source(&name, fs::read_to_string(&path).unwrap());
        let path = out.join(&name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, source).unwrap();
        generated.push_str(&format!(
            "({name:?}, include_bytes!({:?}) as &[u8]),\n",
            path.canonicalize().unwrap()
        ));
    }
    generated.push_str("]\n");
    fs::write(
        Path::new(&env::var_os("OUT_DIR").unwrap()).join("modules.rs"),
        generated,
    )
    .unwrap();
}
