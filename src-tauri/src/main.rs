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
mod plan;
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

async fn save_as(
    window: tauri::WebviewWindow,
    label: String,
    ext: String,
    bytes: Vec<u8>,
) -> Result<bool, String> {
    let name = format!(
        "云雀记账-{label}-{}.{}",
        chrono::Local::now().format("%Y%m%d-%H%M%S"),
        ext
    );
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title("另存为")
        .add_filter(ext.to_uppercase(), &[ext.as_str()])
        .set_file_name(name)
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = file.path();
    if !path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case(&ext))
    {
        return Err(format!("请使用 .{ext} 文件扩展名"));
    }
    // 在同一目录写完临时文件，再替换用户在系统对话框确认的目标。
    use std::io::Write;
    let mut temp = tempfile::NamedTempFile::new_in(path.parent().ok_or("请选择保存目录")?)
        .map_err(|_| "无法写入所选目录")?;
    temp.write_all(&bytes)
        .and_then(|_| temp.as_file().sync_all())
        .map_err(|_| "保存失败，请检查磁盘空间")?;
    temp.persist(path)
        .map_err(|_| "保存失败，请检查目标文件是否已打开或只读")?;
    Ok(true)
}

#[tauri::command]
async fn export_file(
    db: tauri::State<'_, Db>,
    window: tauri::WebviewWindow,
    label: String,
    ext: String,
    bytes: Vec<u8>,
) -> Result<bool, String> {
    drop(db.lock()?);
    if !matches!(ext.as_str(), "xlsx" | "csv" | "pdf") {
        return Err("不支持此格式".into());
    }
    if label.is_empty()
        || label.chars().count() > 40
        || !label.chars().all(|c| c.is_alphanumeric() || c == '-')
    {
        return Err("无效的导出名称".into());
    }
    save_as(window, label, ext, bytes).await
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
            plan::save_plan,
            load_book,
            save_book,
            activity,
            change_activity,
            daily::reconcile,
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
