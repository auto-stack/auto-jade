// Append to the generated desktop module and run in a fresh sandbox.
// For a standalone probe, replace the test attribute and function header with fn main().
#[test]
fn native_jade_workflow() {
    use auto_ui_runtime::ui::code_editor::core::*;
    use std::{env, fs, process};

    let wd = env::current_dir().unwrap();
    let source = wd.join("first.ad");
    let data = wd.join("user-data");
    let original = "# 文档 📗\n\n原文不可改变。\n";
    let draft = "# 文档 📗\n\n崩溃前未存盘的内容。\n";
    let stage = env::var("JADE_RECOVERY_PROBE_STAGE").unwrap_or_default();
    if stage.is_empty() {
        assert!(!source.exists() && !data.exists(), "use an empty working directory");
        fs::create_dir(&data).unwrap();
        fs::write(&source, original).unwrap();
        for (phase, expected) in [("edit", 86), ("recover", 0)] {
            let result = process::Command::new(env::current_exe().unwrap())
                .arg("native_jade_workflow")
                .arg("--nocapture")
                .env("JADE_RECOVERY_PROBE_STAGE", phase)
                .env("AUTO_OPEN_PATH", &source)
                .env("AUTO_JADE_DATA_DIR", &data)
                .status().unwrap();
            assert_eq!(result.code(), Some(expected), "phase {phase}");
            assert_eq!(fs::read(&source).unwrap(), original.as_bytes());
            assert!(!wd.join(".auto-jade").exists(), "draft next to source");
        }
        println!("PASS separate-process draft recovery, source byte-identical");
        return;
    }

    assert_eq!(env::var_os("AUTO_JADE_DATA_DIR").unwrap(), data.as_os_str());
    assert_eq!(env::var_os("AUTO_OPEN_PATH").unwrap(), source.as_os_str());
    install_generated_ui_host();
    let mut app = App::new();
    std::hint::black_box(app.view());
    assert!(app.store.standalone_mode && app.store.src_show);
    assert_eq!(app.store.active_body, original);
    if stage == "edit" {
        let key = app.store.active_key.clone();
        let changed = std::sync::Arc::new(std::sync::Mutex::new(None));
        let capture = changed.clone();
        let _view = app.view().map_msg(move |event| {
            if matches!(event, AppMsg::SrcEdit(_)) {
                *capture.lock().unwrap() = Some(event.clone());
            }
            event
        });
        let change = changed.lock().unwrap().clone().expect("missing source editor");
        let _editor = auto_ui_runtime::ui::code_editor::iced::CodeEditor::<AppMsg>::new(
            &storage_key(&key), &CodeEditorConfig::default());
        code_editor_set_text(&key, &app.editor_source());
        assert_eq!(code_editor_text(&key).as_deref(), Some(original));
        assert!(code_editor_set_text(&key, draft));
        app.on(change);
        assert!(app.store.active_dirty);
        assert_eq!(app.store.active_body, draft);
        let tab = &app.store.tabs[app.store.tab as usize];
        println!("checkpoint doc={} seq={} state={} note={} error={}",
            tab["doc_id"], tab["draft_seq"], tab["draft_state"],
            app.store.save_note, app.store.draft_error_msg);
        assert_eq!(tab["draft_state"], "saved");
        assert_eq!(tab["draft_seq"], 1);
        let doc = tab["doc_id"].as_str().unwrap();
        assert!(doc.starts_with('x'));
        let root = data.join("drafts/x1").join(doc);
        assert_eq!(fs::read(root.join("c00001.body")).unwrap(), draft.as_bytes());
        assert_eq!(fs::read(root.join("c00001.orig")).unwrap(), original.as_bytes());
        let meta = fs::read_to_string(root.join("c00001.meta")).unwrap();
        assert!(meta.lines().any(|line| line == "src_kind=external"));
        // No save, close event or destructor flush. Only the confirmed checkpoint survives.
        process::exit(86);
    }

    assert_eq!(stage, "recover");
    println!("restart hint={} rows={:?}", app.store.recover_hint, app.recover_rows);
    assert_eq!(app.store.recover_hint, 1);
    app.on(AppMsg::RecoverOpen);
    assert!(app.recover_open);
    assert_eq!(app.recover_rows.len(), 1);
    let row = app.recover_rows[0].clone();
    let doc = row["doc"].as_str().unwrap();
    assert!(doc.starts_with('x'));
    assert_eq!(row["seq"], 1);
    assert_eq!(std::path::Path::new(row["path"].as_str().unwrap()), source);
    let count = app.store.tabs.len();
    app.on(AppMsg::RecoverCopy(row["ckey"].as_str().unwrap().to_owned()));
    assert_eq!(app.store.tabs.len(), count + 1);
    assert!(app.store.active_path.is_empty());
    assert!(app.store.active_dirty);
    assert_eq!(app.store.active_body, draft);
    let copy = &app.store.tabs[app.store.tab as usize];
    assert_eq!(copy["recover_src_doc"], doc);
    assert_eq!(copy["recover_src_seq"], 1);
    assert_eq!(fs::read(source).unwrap(), original.as_bytes());
    println!("Recovered independent dirty copy doc={doc} bytes={}", draft.len());
}
