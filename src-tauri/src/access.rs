use crate::ledger::Result;
use argon2::{password_hash::SaltString, Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use rand_core::OsRng;
use rusqlite::Connection;
use std::sync::{Mutex, MutexGuard};

pub struct Db {
    ledger: Mutex<Connection>,
    access: Mutex<Access>,
}
struct Access {
    settings: Connection,
    locked: bool,
}
impl Db {
    pub fn new(ledger: Connection, settings: Connection) -> Result<Self> {
        settings.execute_batch("CREATE TABLE IF NOT EXISTS protection(id INTEGER PRIMARY KEY CHECK(id=1),hash TEXT NOT NULL)")?;
        let locked =
            settings.query_row("SELECT EXISTS(SELECT 1 FROM protection)", [], |r| r.get(0))?;
        Ok(Self {
            ledger: Mutex::new(ledger),
            access: Mutex::new(Access { settings, locked }),
        })
    }

    pub fn lock(&self) -> std::result::Result<MutexGuard<'_, Connection>, String> {
        let guard = self.access.lock().map_err(|_| "设置不可用")?;
        if guard.locked {
            return Err("请先解锁账本".into());
        }
        self.ledger.lock().map_err(|_| "账本不可用".into())
    }

    fn update(&self, action: &str, password: &str, next: &str) -> Result<(bool, bool)> {
        use rusqlite::OptionalExtension;
        let mut access = self.access.lock().map_err(|_| "设置不可用")?;
        let hash: Option<String> = access
            .settings
            .query_row("SELECT hash FROM protection WHERE id=1", [], |r| r.get(0))
            .optional()?;
        match action {
            "status" => {}
            "lock" => {
                if hash.is_some() {
                    access.locked = true
                }
            }
            "unlock" | "set" | "disable" => {
                if action != "unlock" && access.locked {
                    return Err("请先解锁".into());
                }
                if let Some(text) = hash {
                    let stored = PasswordHash::new(&text).map_err(|_| "密码配置异常")?;
                    Argon2::default()
                        .verify_password(password.as_bytes(), &stored)
                        .map_err(|_| "密码不正确")?;
                }
                if action == "set" {
                    if !(8..=128).contains(&next.chars().count()) || next.trim().is_empty() {
                        return Err("请使用 8 至 128 个字符的密码".into());
                    }
                    let salt = SaltString::generate(&mut OsRng);
                    let value = Argon2::default()
                        .hash_password(next.as_bytes(), &salt)
                        .map_err(|_| "无法设置密码")?
                        .to_string();
                    access
                        .settings
                        .execute("INSERT OR REPLACE INTO protection VALUES(1,?)", [value])?;
                } else if action == "disable" {
                    access.settings.execute("DELETE FROM protection", [])?;
                }
                access.locked = false;
            }
            _ => return Err("操作无效".into()),
        }
        let enabled =
            access
                .settings
                .query_row("SELECT EXISTS(SELECT 1 FROM protection)", [], |r| r.get(0))?;
        Ok((enabled, access.locked))
    }
}

#[tauri::command]
pub async fn protection(
    db: tauri::State<'_, Db>,
    action: String,
    password: String,
    next: String,
) -> std::result::Result<(bool, bool), String> {
    db.update(&action, &password, &next)
        .map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lock_guards_database() -> Result<()> {
        let db = Db::new(Connection::open_in_memory()?, Connection::open_in_memory()?)?;
        let sample = "local-test-pass";
        db.update("set", "", sample)?;
        assert_eq!(db.update("lock", "", "")?, (true, true));
        assert!(db.lock().is_err());
        assert!(db.update("disable", sample, "").is_err());
        assert!(db.update("unlock", "incorrect", "").is_err());
        assert!(db.lock().is_err());
        assert_eq!(db.update("unlock", sample, "")?, (true, false));
        assert!(db.lock().is_ok());
        assert_eq!(db.update("disable", sample, "")?, (false, false));
        Ok(())
    }
}
