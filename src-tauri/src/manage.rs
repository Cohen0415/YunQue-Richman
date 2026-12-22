use crate::{daily, ledger::Result, Db};
use rusqlite::{backup::Backup, params, Connection, OpenFlags};
use std::path::Path;
use tauri::Manager;

fn log(db: &Connection, action: &str, detail: &str) -> Result<()> {
    db.execute(
        "INSERT INTO audit_logs(action,voucher_id,snapshot) SELECT ?,max(id),? FROM vouchers",
        params![action, detail],
    )?;
    Ok(())
}

pub fn close(db: &mut Connection, through: &str, revision: i64) -> Result<daily::State> {
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let state = daily::snapshot(&tx)?;
    if state.revision != revision {
        return Err("请重新打开账本后再试".into());
    }
    if !through.is_empty() {
        let date = chrono::NaiveDate::parse_from_str(&format!("{through}-01"), "%Y-%m-%d")?;
        if date.format("%Y-%m").to_string() != through
            || through < &state.opening.date[..7]
            || date > chrono::Local::now().date_naive()
        {
            return Err("请选择起账月至本月之间的月份".into());
        }
        if !state.issues.is_empty() {
            return Err("账目异常，不能结账".into());
        }
    }
    tx.execute("UPDATE controls SET through=?", [through])?;
    log(
        &tx,
        if through < state.closed.as_str() {
            "反结账"
        } else {
            "结账"
        },
        &format!("{} → {}", state.closed, through),
    )?;
    let s = daily::snapshot(&tx)?;
    tx.commit()?;
    Ok(s)
}

#[tauri::command]
pub fn period_control(
    db: tauri::State<Db>,
    through: String,
    revision: i64,
) -> std::result::Result<daily::State, String> {
    let mut conn = db.lock()?;
    close(&mut conn, &through, revision).map_err(|e| e.to_string())
}

pub fn backup(db: &mut Connection, dir: &Path, restore: &str) -> Result<Vec<String>> {
    std::fs::create_dir_all(dir)?;
    let path = dir.join(format!(
        "yunque-{}.db",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%f")
    ));
    if restore == "create" {
        db.backup("main", &path, None)?;
        log(db, "备份", &path.to_string_lossy())?;
    } else if !restore.is_empty() {
        if !restore.starts_with("yunque-")
            || !restore.ends_with(".db")
            || restore.contains(['/', ':', '\\'])
        {
            return Err("备份文件名无效".into());
        }
        let source =
            Connection::open_with_flags(dir.join(restore), OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let mut old = Connection::open_in_memory()?;
        Backup::new(&source, &mut old)?.run_to_completion(
            128,
            std::time::Duration::from_millis(15),
            None,
        )?;
        match old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? {
            3 => {
                old.execute_batch(include_str!("../migrations/004.sql"))?;
                old.execute_batch(include_str!("../migrations/005.sql"))?;
            }
            4 => old.execute_batch(include_str!("../migrations/005.sql"))?,
            5..=14 => (),
            _ => return Err("此版本的备份不支持直接恢复".into()),
        }
        if !old.table_exists(None, "opening_positions")? {
            old.execute_batch(include_str!("../migrations/006.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 7 {
            old.execute_batch(include_str!("../migrations/007.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 8 {
            old.execute_batch(include_str!("../migrations/008.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 9 {
            old.execute_batch(include_str!("../migrations/009.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 10 {
            old.execute_batch(include_str!("../migrations/010.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 11 {
            old.execute_batch(include_str!("../migrations/011.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 12 {
            old.execute_batch(include_str!("../migrations/012.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 13 {
            old.execute_batch(include_str!("../migrations/013.sql"))?;
        }
        if old.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? < 14 {
            old.execute_batch(include_str!("../migrations/014.sql"))?;
        }
        crate::budget::init(&old)?;
        if old.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))? != "ok"
            || old.prepare("PRAGMA foreign_key_check")?.exists([])?
            || !daily::snapshot(&old)?.issues.is_empty()
        {
            return Err("备份版本或完整性检查失败".into());
        }
        db.backup("main", &path, None)?;
        Backup::new(&old, db)?.run_to_completion(
            128,
            std::time::Duration::from_millis(15),
            None,
        )?;
        log(
            db,
            "恢复",
            &format!("{restore}，恢复前备份 {}", path.display()),
        )?;
    }
    let mut list = vec![dir.to_string_lossy().into_owned()];
    let mut files = std::fs::read_dir(dir)?
        .filter_map(|f| f.ok()?.file_name().into_string().ok())
        .filter(|s| s.starts_with("yunque-") && s.ends_with(".db"))
        .collect::<Vec<_>>();
    files.sort();
    list.extend(files.into_iter().rev());
    Ok(list)
}

#[tauri::command]
pub fn backups(
    app: tauri::AppHandle,
    db: tauri::State<Db>,
    restore: String,
) -> std::result::Result<Vec<String>, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("backups");
    let mut conn = db.lock()?;
    backup(&mut conn, &dir, &restore).map_err(|e| e.to_string())
}
