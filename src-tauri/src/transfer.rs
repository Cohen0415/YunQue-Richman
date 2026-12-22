use crate::{
    budget, daily,
    ledger::{self, Result},
    Db,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use rand_core::{OsRng, RngCore};
use ring::{
    aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM},
    digest,
};
use rusqlite::{backup::Backup, params_from_iter, types::Value, Connection};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, io::Write, path::Path, time::Duration};
use tauri::Manager;

#[cfg(test)]
mod tests;

const MAGIC: &[u8] = b"YUNQUE01";
const LIMIT: usize = 64 * 1024 * 1024;
// 按外键依赖顺序导入。最后写入结账日期，避免拦截历史凭证。
const TABLES: [&str; 18] = [
    "accounts",
    "vouchers",
    "postings",
    "opening_accounts",
    "transactions",
    "audit_logs",
    "valuations",
    "manual_entries",
    "opening_positions",
    "trade_quantities",
    "budgets",
    "asset_profiles",
    "event_details",
    "reconciliations",
    "finance_plan",
    "movements",
    "physical_events",
    "controls",
];
#[derive(Serialize, Deserialize)]
#[serde(untagged)]
enum Cell {
    Int(i64),
    Text(String),
    Null,
}
#[derive(Serialize, Deserialize, Clone)]
pub struct Preferences {
    theme: String,
    guide: bool,
    #[serde(default)]
    order: u8,
}
#[derive(Serialize, Deserialize)]
struct Archive {
    version: String,
    created: String,
    settings: Preferences,
    tables: BTreeMap<String, Vec<Vec<Cell>>>,
}
#[derive(Serialize)]
pub struct Summary {
    version: String,
    created: String,
    accounts: usize,
    transactions: i64,
    opening: String,
    token: String,
    settings: Preferences,
    backup: Option<String>,
}

fn collect(db: &Connection, settings: Preferences) -> Result<Archive> {
    let mut tables = BTreeMap::new();
    for name in TABLES {
        let mut stmt = db.prepare(&format!("SELECT * FROM {name} ORDER BY rowid"))?;
        let count = stmt.column_count();
        let rows = stmt
            .query_map([], |row| {
                (0..count)
                    .map(|i| {
                        Ok(match row.get::<_, Value>(i)? {
                            Value::Text(v) => Cell::Text(v),
                            Value::Integer(v) => Cell::Int(v),
                            Value::Null => Cell::Null,
                            _ => return Err(rusqlite::Error::InvalidQuery),
                        })
                    })
                    .collect::<rusqlite::Result<Vec<Cell>>>()
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        tables.insert(name.to_owned(), rows);
    }
    Ok(Archive {
        version: env!("CARGO_PKG_VERSION").into(),
        created: chrono::Local::now().to_rfc3339(),
        settings,
        tables,
    })
}

// 仅将数据绑定到本版本创建的表，不执行外部文件中的 SQL。
fn rebuild(archive: &mut Archive) -> Result<Connection> {
    let mut db = Connection::open_in_memory()?;
    daily::init(&mut db, Path::new("."))?;
    budget::init(&db)?;
    let tx = db.transaction()?;
    tx.execute_batch("DELETE FROM accounts;DELETE FROM controls;")?;
    for name in TABLES {
        if name == "physical_events"
            && !archive.tables.contains_key(name)
            && ["0.8.", "0.9.", "0.10.", "0.11.", "0.12.", "0.13."]
                .iter()
                .any(|v| archive.version.starts_with(v))
        {
            continue;
        }
        if matches!(name, "finance_plan" | "movements")
            && !archive.tables.contains_key(name)
            && ["0.8.", "0.9.", "0.10.", "0.11.", "0.12."]
                .iter()
                .any(|v| archive.version.starts_with(v))
        {
            continue;
        }
        if matches!(name, "event_details" | "reconciliations")
            && !archive.tables.contains_key(name)
            && ["0.8.", "0.9.", "0.10."]
                .iter()
                .any(|v| archive.version.starts_with(v))
        {
            continue;
        }
        if name == "asset_profiles"
            && archive.version.starts_with("0.8.")
            && !archive.tables.contains_key(name)
        {
            continue;
        }
        let cols = tx.prepare(&format!("SELECT * FROM {name}"))?.column_count();
        let placeholders = vec!["?"; cols].join(",");
        let mut stmt = tx.prepare(&format!("INSERT INTO {name} VALUES ({placeholders})"))?;
        for mut row in archive.tables.remove(name).ok_or("迁移文件缺少数据表")? {
            if name == "asset_profiles" && row.len() == 7 {
                row.push(Cell::Null);
            }
            stmt.execute(params_from_iter(row.into_iter().map(|v| match v {
                Cell::Int(n) => Value::Integer(n),
                Cell::Text(s) => Value::Text(s),
                Cell::Null => Value::Null,
            })))?;
        }
    }
    if !archive.tables.is_empty()
        || tx.prepare("PRAGMA foreign_key_check")?.exists([])?
        || tx.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))? != "ok"
        || !daily::snapshot(&tx)?.issues.is_empty()
    {
        return Err("迁移文件完整性检查未通过".into());
    }
    tx.commit()?;
    Ok(db)
}

fn key(password: &str, salt: &[u8]) -> Result<LessSafeKey> {
    if !(8..=128).contains(&password.chars().count()) || password.trim().is_empty() {
        return Err("迁移密码需为 8 至 128 个字符".into());
    }
    let mut raw = [0u8; 32];
    let params = argon2::Params::new(19456, 2, 1, None).map_err(|_| "密码参数无效")?;
    argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, &mut raw)
        .map_err(|_| "无法处理密码")?;
    Ok(LessSafeKey::new(
        UnboundKey::new(&AES_256_GCM, &raw).map_err(|_| "无法初始化加密")?,
    ))
}

fn encrypt(archive: &Archive, password: &str) -> Result<Vec<u8>> {
    let mut header = [0; 28];
    OsRng
        .try_fill_bytes(&mut header)
        .map_err(|_| "无法生成随机数")?;
    let mut body = serde_json::to_vec(archive)?;
    if body.len() + 52 > LIMIT {
        return Err("迁移文件超过 64 MB 上限".into());
    }
    key(password, &header[..16])?
        .seal_in_place_append_tag(
            Nonce::try_assume_unique_for_key(&header[16..]).unwrap(),
            Aad::from(MAGIC),
            &mut body,
        )
        .map_err(|_| "加密失败")?;
    Ok([MAGIC, &header, &body].concat())
}

fn decrypt(data: &mut [u8], password: &str) -> Result<Archive> {
    if data.len() < 52 || data.len() > LIMIT || !data.starts_with(MAGIC) {
        return Err("不是支持的云雀迁移文件".into());
    }
    let (head, body) = data[8..].split_at_mut(28);
    let plain = key(password, &head[..16])?
        .open_in_place(
            Nonce::try_assume_unique_for_key(&head[16..]).unwrap(),
            Aad::from(MAGIC),
            body,
        )
        .map_err(|_| "迁移密码不正确或文件已损坏")?;
    Ok(serde_json::from_slice(plain)?)
}

fn write_archive(
    dir: &Path,
    label: &str,
    db: &Connection,
    settings: Preferences,
    password: &str,
) -> Result<String> {
    let bytes = encrypt(&collect(db, settings)?, password)?;
    std::fs::create_dir_all(dir)?;
    let path = dir.join(format!(
        "云雀记账-{label}-{}.yunque",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%f")
    ));
    let mut file = std::fs::File::create_new(&path)?;
    file.write_all(&bytes)?;
    file.sync_all()?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn export_transfer(
    window: tauri::WebviewWindow,
    db: tauri::State<'_, Db>,
    settings: Preferences,
    password: String,
) -> std::result::Result<bool, String> {
    let bytes = {
        let conn = db.lock()?;
        if ledger::read(&conn).map_err(|e| e.to_string())?.is_none() {
            return Err("请先保存账本再导出".into());
        }
        let archive = collect(&conn, settings).map_err(|e| e.to_string())?;
        encrypt(&archive, &password).map_err(|e| e.to_string())?
    };
    crate::save_as(window, "换机迁移".into(), "yunque".into(), bytes).await
}

fn restore(
    conn: &mut Connection,
    dir: &Path,
    mut data: Vec<u8>,
    password: &str,
    settings: Preferences,
    confirmation: Option<String>,
) -> Result<Summary> {
    let token = STANDARD.encode(digest::digest(&digest::SHA256, &data));
    let mut archive = decrypt(&mut data, password)?;
    drop(data);
    let source = rebuild(&mut archive)?;
    let book = ledger::read(&source)?.ok_or("迁移文件没有账本")?;
    let count = source.query_row(
        "SELECT count(*) FROM ledger_events WHERE parent IS NULL",
        [],
        |r| r.get(0),
    )?;
    let mut backup = None;
    if let Some(expected) = confirmation {
        if expected != token {
            return Err("文件已更换，请重新预览".into());
        }
        if ledger::read(conn)?.is_some() {
            backup = Some(write_archive(dir, "导入前备份", conn, settings, password)?);
        }
        Backup::new(&source, conn)?.run_to_completion(128, Duration::from_millis(15), None)?;
    }
    Ok(Summary {
        version: archive.version,
        created: archive.created,
        accounts: book.rows.len(),
        transactions: count,
        opening: book.date,
        settings: archive.settings,
        token,
        backup,
    })
}

#[tauri::command]
pub async fn import_transfer(
    app: tauri::AppHandle,
    db: tauri::State<'_, Db>,
    file: String,
    password: String,
    settings: Preferences,
    confirmation: Option<String>,
) -> std::result::Result<Summary, String> {
    if file.len() > LIMIT.div_ceil(3) * 4 {
        return Err("文件超过 64 MB 上限".into());
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("backups");
    let mut conn = db.lock()?;
    let data = STANDARD.decode(file).map_err(|_| "文件读取失败")?;
    restore(&mut conn, &dir, data, &password, settings, confirmation).map_err(|e| e.to_string())
}
