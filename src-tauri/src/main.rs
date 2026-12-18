#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use rusqlite::Connection;
mod access;
use access::Db;
use tauri::Manager;
mod budget;
mod daily;
mod ledger;
mod manage;
mod manual;
mod position;
mod transfer;
mod updates;
use ledger::Book;

#[tauri::command]
fn load_book(db: tauri::State<Db>) -> Result<Option<Book>, String> {
    let conn = db.lock()?;
    ledger::read(&conn).map_err(|e| e.to_string())
}
#[tauri::command]
fn save_book(db: tauri::State<Db>, book: Book) -> Result<Book, String> {
    let mut conn = db.lock()?;
    ledger::save(&mut conn, book).map_err(|e| e.to_string())
}
#[tauri::command]
fn activity(db: tauri::State<Db>) -> Result<daily::State, String> {
    let conn = db.lock()?;
    daily::snapshot(&conn).map_err(|e| e.to_string())
}
#[tauri::command]
fn change_activity(
    db: tauri::State<Db>,
    revision: i64,
    input: Option<daily::Input>,
    undo: Option<i64>,
) -> Result<daily::State, String> {
    let mut conn = db.lock()?;
    daily::change(&mut conn, revision, input, undo).map_err(|e| e.to_string())
}
#[tauri::command]
fn export_file(
    db: tauri::State<Db>,
    app: tauri::AppHandle,
    label: Option<String>,
    ext: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let _guard = db.lock()?;
    if !matches!(ext.as_str(), "xlsx" | "csv" | "pdf") {
        return Err("不支持此格式".into());
    }
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let label = label.unwrap_or_default();
    if label.chars().count() > 40 || !label.chars().all(|c| c.is_alphanumeric() || c == '-') {
        return Err("无效的导出名称".into());
    }
    let prefix = if label.is_empty() {
        String::new()
    } else {
        format!("{label}-")
    };
    let file = dir.join(format!(
        "云雀记账-{prefix}{}.{}",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%f"),
        ext
    ));
    std::fs::write(&file, bytes).map_err(|e| e.to_string())?;
    Ok(file.to_string_lossy().into_owned())
}
#[tauri::command]
fn audit(db: tauri::State<Db>) -> Result<Vec<(String, String, i64, String)>, String> {
    let conn = db.lock()?;
    let mut stmt=conn.prepare("SELECT datetime(created_at,'localtime'),action,voucher_id,CASE WHEN action IN ('结账','反结账','备份','恢复') THEN snapshot ELSE '' END FROM audit_logs ORDER BY id DESC LIMIT 200").map_err(|e|e.to_string())?;
    let rows = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Pending::default())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let mut conn = Connection::open(dir.join("ledger.db"))?;
            daily::init(&mut conn, &dir)?;
            budget::init(&conn)?;
            app.manage(Db::new(
                conn,
                Connection::open(dir.join("preferences.db"))?,
            )?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            updates::check_update,
            updates::install_update,
            transfer::export_transfer,
            transfer::import_transfer,
            load_book,
            save_book,
            activity,
            change_activity,
            manage::period_control,
            manage::backups,
            export_file,
            audit,
            budget::budget,
            access::protection,
            manual::journal
        ])
        .run(tauri::generate_context!())
        .expect("无法启动云雀记账");
}
