//! The part of Applitari that isn't a screen: the database file, the person's own Claude Code,
//! the job boards, the browser extension, the tray and the clock.

mod bridge;
mod claude;
mod db;
mod numbers;
mod web;

use bridge::Bridge;
use db::{Db, Statement};
use serde_json::{Map, Value};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

/// The person's data, or why it can't be opened. Every screen that asks for it gets to say so.
struct Data(Result<Db, String>);

impl Data {
    fn open(&self) -> Result<&Db, String> {
        self.0.as_ref().map_err(Clone::clone)
    }
}

#[tauri::command]
fn db_all(data: State<'_, Data>, statement: Statement) -> Result<Vec<Map<String, Value>>, String> {
    data.open()?.all(&statement)
}

#[tauri::command]
fn db_batch(data: State<'_, Data>, statements: Vec<Statement>) -> Result<(), String> {
    data.open()?.batch(&statements)
}

#[tauri::command]
async fn claude_find() -> Result<claude::Found, String> {
    claude::find().await
}

#[tauri::command]
async fn claude_signed_in() -> Result<Option<bool>, String> {
    claude::signed_in().await
}

#[tauri::command]
async fn claude_ask(question: claude::Question) -> Result<Value, String> {
    claude::ask(question).await
}

#[tauri::command]
async fn board_read(board: web::Board, token: String, from: Option<u32>) -> Result<String, String> {
    web::board(board, &token, from.unwrap_or(0)).await
}

#[tauri::command]
async fn board_job_read(
    board: web::Board,
    token: String,
    job: String,
) -> Result<web::ListAnswer, String> {
    web::board_job(board, &token, &job).await
}

#[tauri::command]
async fn list_read(
    list: web::List,
    question: web::ListQuestion,
) -> Result<web::ListAnswer, String> {
    web::list(list, &question).await
}

#[tauri::command]
async fn link_look(url: String) -> Result<web::Looked, String> {
    web::look(&url).await
}

/// One of the person's own folders. Not every Linux says where they are, so then it's the usual name.
fn own_folder(
    app: &AppHandle,
    known: tauri::Result<PathBuf>,
    usual: &str,
) -> Result<PathBuf, String> {
    known
        .or_else(|_| app.path().home_dir().map(|home| home.join(usual)))
        .map_err(|_| format!("Your {usual} folder couldn't be found."))
}

/// What Windows keeps for itself, whatever comes after the first dot.
fn is_reserved(stem: &str) -> bool {
    let first = stem.split('.').next().unwrap_or_default().trim_end();
    let first = first.to_ascii_uppercase();
    let numbered = ["COM", "LPT"].iter().any(|port| {
        first
            .strip_prefix(port)
            .is_some_and(|n| n.chars().count() == 1 && n.chars().all(char::is_numeric))
    });
    numbered || ["CON", "PRN", "AUX", "NUL"].contains(&first.as_str())
}

/// Well under what a disk allows, with room for a number after it.
const LONGEST_NAME: usize = 180;

/// A name any computer can keep, as what comes before the last dot and what comes after it.
fn file_name(asked: &str) -> Option<(String, String)> {
    let clean: String = asked
        .chars()
        .filter(|c| c.is_alphanumeric() || " .,-_&'()+".contains(*c))
        .collect();
    let (stem, end) = clean.rsplit_once('.')?;
    let mut short = String::new();
    for c in stem.trim_start_matches([' ', '.']).chars() {
        if short.len() + c.len_utf8() > LONGEST_NAME {
            break;
        }
        short.push(c);
    }
    // Windows drops a dot or a space at the end of a name.
    let stem = short.trim_end_matches([' ', '.']);
    let named = !stem.is_empty() && !end.trim().is_empty();
    let mark = if is_reserved(stem) { "_" } else { "" };
    named.then(|| (format!("{mark}{stem}"), end.trim().to_owned()))
}

/// Saves a file the app made into Downloads, beside any older one, and returns where it went.
#[tauri::command]
fn file_save(app: AppHandle, name: String, bytes: Vec<u8>) -> Result<String, String> {
    let folder = own_folder(&app, app.path().download_dir(), "Downloads")?;
    std::fs::create_dir_all(&folder).map_err(|e| format!("The file didn't save: {e}"))?;
    let (stem, end) = file_name(&name).ok_or("That file needs a name.")?;
    let path = (1..1000)
        .map(|n| {
            if n == 1 {
                format!("{stem}.{end}")
            } else {
                format!("{stem} {n}.{end}")
            }
        })
        .map(|n| folder.join(n))
        .find(|p| !p.exists())
        .ok_or("There are too many files by that name in Downloads.")?;
    std::fs::write(&path, bytes).map_err(|e| format!("The file didn't save: {e}"))?;
    Ok(path.display().to_string())
}

/// Puts the browser extension in Documents, where a browser's file picker can reach it, and shows it.
#[tauri::command]
fn extension_save(app: AppHandle) -> Result<String, String> {
    let failed = |e: std::io::Error| format!("The extension didn't save: {e}");
    let from = app
        .path()
        .resource_dir()
        .map_err(|e| e.to_string())?
        .join("extension");
    let folder =
        own_folder(&app, app.path().document_dir(), "Documents")?.join("Applitari extension");
    // Read first, so that a broken install doesn't leave an empty folder to load.
    let files = std::fs::read_dir(from).map_err(failed)?;
    std::fs::create_dir_all(&folder).map_err(failed)?;
    for file in files {
        let file = file.map_err(failed)?;
        std::fs::copy(file.path(), folder.join(file.file_name())).map_err(failed)?;
    }
    let _ = tauri_plugin_opener::reveal_item_in_dir(folder.join("manifest.json"));
    Ok(folder.display().to_string())
}

#[tauri::command]
fn bridge_answer(bridge: State<'_, Arc<Bridge>>, id: String, answer: Value) {
    bridge.answer(&id, answer);
}

/// Why the extension can't reach this app, or nothing when it can.
#[tauri::command]
fn bridge_problem(app: AppHandle) -> Option<String> {
    app.try_state::<Arc<Bridge>>()?.problem()
}

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Applitari", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Applitari")
        .menu(&Menu::with_items(app, &[&open, &quit])?)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "quit" => app.exit(0),
            _ => show(app),
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn statement(sql: &str, params: Value) -> Result<Statement, String> {
    serde_json::from_value(serde_json::json!({ "sql": sql, "params": params }))
        .map_err(|e| e.to_string())
}

/// Keeps a new key for the extension, unless there is one and `replace` is false, and returns
/// the key that is kept.
fn keep_bridge_key(db: &Db, replace: bool) -> Result<String, String> {
    let on_conflict = if replace {
        "(key) do update set value = excluded.value"
    } else {
        "do nothing"
    };
    db.batch(&[statement(
        &format!(
            "insert into settings (key, value) values ('bridge_key', ?) on conflict {on_conflict}"
        ),
        serde_json::json!([format!("\"{}\"", bridge::random(32))]),
    )?])?;
    let rows = db.all(&statement(
        "select value from settings where key = 'bridge_key'",
        serde_json::json!([]),
    )?)?;
    let text = rows
        .first()
        .and_then(|r| r["value"].as_str())
        .ok_or("The extension's key is missing.")?;
    serde_json::from_str(text).map_err(|e| e.to_string())
}

fn data_folder(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

/// Lets the old key in no longer, even when the new one can't be saved. The app then takes a key
/// that nobody has, until it is opened again and keeps a new one.
fn replace_key(db: &Db, bridge: &Bridge) -> Result<(), String> {
    let kept = keep_bridge_key(db, true);
    bridge.change_key(kept.clone().unwrap_or_else(|_| bridge::random(32)));
    kept.map(drop).map_err(|e| {
        format!(
            "The extension's new key couldn't be saved ({e}). Quit Applitari from its icon near the clock and open it again before you connect the extension."
        )
    })
}

/// Each step is tried whatever happens to the other, and the error names all that failed.
fn replace_key_and_delete_copies(db: &Db, bridge: &Bridge, folder: &Path) -> Result<(), String> {
    let key = replace_key(db, bridge);
    let copies = db::delete_copies(folder)
        .map_err(|e| format!("Older copies may still be on this computer. {e}."));
    let failed: Vec<String> = [key, copies].into_iter().filter_map(Result::err).collect();
    if failed.is_empty() {
        Ok(())
    } else {
        Err(failed.join(" "))
    }
}

/// What erasing the database leaves behind.
#[tauri::command]
fn data_erased(
    app: AppHandle,
    data: State<'_, Data>,
    bridge: State<'_, Arc<Bridge>>,
) -> Result<(), String> {
    replace_key_and_delete_copies(data.open()?, &bridge, &data_folder(&app)?)
}

fn open_data(app: &AppHandle) -> Result<Db, String> {
    let folder = data_folder(app)?;
    std::fs::create_dir_all(&folder)
        .map_err(|e| format!("Your data folder couldn't be made: {e}"))?;
    let file = folder.join("applitari.db");
    // The app was called Vocatari, and kept everything under that name.
    db::bring_over(
        &folder
            .with_file_name("tech.arynbht.vocatari")
            .join("vocatari.db"),
        &file,
    )?;
    Db::open(&file)
}

fn start(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    tray(app.handle())?;
    let opened = open_data(app.handle()).and_then(|db| {
        let key = keep_bridge_key(&db, false)?;
        Ok((db, key))
    });
    let (db, key) = match opened {
        Ok(opened) => opened,
        // Nothing can run without the data, but the window can still say what is wrong.
        Err(problem) => {
            app.manage(Data(Err(problem)));
            return Ok(());
        }
    };
    let handle = app.handle().clone();
    let bridge = Bridge::new(
        key,
        Box::new(move |message| {
            let _ = handle.emit("bridge", message);
        }),
    );
    app.manage(Data(Ok(db)));
    app.manage(bridge.clone());
    tauri::async_runtime::spawn(bridge.serve());
    // The screens decide what is due, and look once by themselves when they open: a tick sent now
    // would come before they listen. A sleeping computer catches up at the next one.
    let handle = app.handle().clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(300)).await;
            let _ = handle.emit("tick", ());
        }
    });
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let built = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_opener::init())
        .setup(start)
        // Closing the window keeps the morning search running. Quit is in the tray. Without the
        // data there is nothing to keep running, and opening the app again tries once more.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window
                    .try_state::<Data>()
                    .is_none_or(|data| data.0.is_err())
                {
                    window.app_handle().exit(0);
                    return;
                }
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            db_all,
            db_batch,
            claude_find,
            claude_signed_in,
            claude_ask,
            board_read,
            board_job_read,
            list_read,
            link_look,
            file_save,
            extension_save,
            bridge_answer,
            bridge_problem,
            data_erased
        ])
        .run(tauri::generate_context!());
    if let Err(error) = built {
        eprintln!("Applitari couldn't start: {error}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderMap;

    fn lets_in(bridge: &Bridge, key: &str) -> bool {
        let mut headers = HeaderMap::new();
        headers.insert("origin", "chrome-extension://abc".parse().unwrap());
        headers.insert(
            "host",
            format!("127.0.0.1:{}", bridge::PORT).parse().unwrap(),
        );
        headers.insert("x-applitari-key", key.parse().unwrap());
        bridge.allowed(&headers)
    }

    #[test]
    fn a_saved_file_keeps_its_name_and_any_computer_can_keep_it() {
        let named = |asked: &str| file_name(asked).map(|(stem, end)| format!("{stem}.{end}"));
        let same = "Zoë Brånström-Núñez, O'Brien & Sons, cover letter.pdf";
        assert_eq!(named(same).as_deref(), Some(same));
        for (asked, kept) in [
            ("CON.pdf", "_CON.pdf"),
            ("nul.tar.pdf", "_nul.tar.pdf"),
            ("Com1.docx", "_Com1.docx"),
            ("Connor.pdf", "Connor.pdf"),
            ("COM10.pdf", "COM10.pdf"),
            ("../../Tidewell Inc. .pdf", "Tidewell Inc.pdf"),
            ("a:b|c?.csv", "abc.csv"),
        ] {
            assert_eq!(named(asked).as_deref(), Some(kept), "{asked}");
        }
        for bad in ["", "pdf", ".pdf", " . .pdf", "name."] {
            assert_eq!(named(bad), None, "{bad}");
        }
        let long = named(&format!("{}.pdf", "é".repeat(400))).unwrap();
        assert!(long.len() < 190 && long.ends_with("é.pdf"), "{long}");
    }

    #[test]
    fn after_erasing_only_a_new_key_lets_the_extension_in() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(&folder.path().join("applitari.db")).unwrap();
        let old = keep_bridge_key(&db, false).unwrap();
        let bridge = Bridge::new(old.clone(), Box::new(|_| ()));
        assert!(lets_in(&bridge, &old));
        replace_key_and_delete_copies(&db, &bridge, folder.path()).unwrap();
        // Kept in settings, so it is still the key after the app is opened again.
        let new = keep_bridge_key(&db, false).unwrap();
        assert_ne!(new, old);
        assert!(lets_in(&bridge, &new));
        assert!(!lets_in(&bridge, &old));
    }

    /// Data in which no new key for the extension can be saved.
    fn unsavable_key(folder: &Path) -> Db {
        let db = Db::open(&folder.join("applitari.db")).unwrap();
        let refuse = "create trigger no_key before insert on settings \
                      begin select raise(abort, 'The disk is full.'); end";
        db.batch(&[statement(refuse, serde_json::json!([])).unwrap()])
            .unwrap();
        db
    }

    #[test]
    fn a_new_key_that_cannot_be_saved_still_leaves_the_old_key_refused() {
        let folder = tempfile::tempdir().unwrap();
        let db = unsavable_key(folder.path());
        let bridge = Bridge::new("old".into(), Box::new(|_| ()));
        replace_key_and_delete_copies(&db, &bridge, folder.path()).unwrap_err();
        assert!(!lets_in(&bridge, "old"));
        assert!(!lets_in(&bridge, ""));
    }

    #[test]
    fn a_new_key_that_cannot_be_saved_still_lets_the_older_copies_be_deleted() {
        let folder = tempfile::tempdir().unwrap();
        let db = unsavable_key(folder.path());
        let copy = folder.path().join("applitari-before-update-1.db");
        std::fs::write(&copy, "words").unwrap();
        let bridge = Bridge::new("old".into(), Box::new(|_| ()));
        replace_key_and_delete_copies(&db, &bridge, folder.path()).unwrap_err();
        assert!(!copy.exists());
    }

    #[test]
    fn erasing_names_every_step_that_failed_and_no_step_that_worked() {
        let folder = tempfile::tempdir().unwrap();
        let bridge = Bridge::new("old".into(), Box::new(|_| ()));
        let missing = folder.path().join("missing");
        let said = |db: &Db, copies_in: &Path| {
            replace_key_and_delete_copies(db, &bridge, copies_in).unwrap_err()
        };
        let (key, copies) = ("new key couldn't be saved", "couldn't be read");

        let unsavable = unsavable_key(folder.path());
        let only_key = said(&unsavable, folder.path());
        assert!(only_key.contains(key), "{only_key}");
        assert!(only_key.contains("The disk is full."), "{only_key}");
        assert!(!only_key.contains("copies"), "{only_key}");

        let both = said(&unsavable, &missing);
        assert!(both.contains(key) && both.contains(copies), "{both}");

        let savable = Db::open(&folder.path().join("other.db")).unwrap();
        let only_copies = said(&savable, &missing);
        assert!(only_copies.contains(copies), "{only_copies}");
        assert!(only_copies.contains("Older copies"), "{only_copies}");
        assert!(!only_copies.contains("key"), "{only_copies}");
    }

    #[test]
    fn a_copy_that_cannot_be_reached_still_leaves_the_old_key_refused() {
        let folder = tempfile::tempdir().unwrap();
        let db = Db::open(&folder.path().join("applitari.db")).unwrap();
        let bridge = Bridge::new("old".into(), Box::new(|_| ()));
        let missing = folder.path().join("missing");
        let error = replace_key_and_delete_copies(&db, &bridge, &missing).unwrap_err();
        assert!(error.contains("couldn't be read"), "{error}");
        assert!(!lets_in(&bridge, "old"));
    }
}
