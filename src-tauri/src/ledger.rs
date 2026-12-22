use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
pub const SCHEMA: &str = include_str!("../migrations/001.sql");
pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
#[derive(Serialize, Deserialize, Debug)]
pub struct Profile {
    pub category: String,
    pub liquid: bool,
    pub earning: bool,
    pub upkeep: bool,
    pub depreciating: bool,
    pub personal: bool,
    pub portfolio: Option<bool>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct Account {
    pub profile: Option<Profile>,
    pub name: String,
    pub kind: String,
    pub cents: String,
    pub position: Option<crate::position::Position>,
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Book {
    pub revision: i64,
    pub date: String,
    pub rows: Vec<Account>,
}

pub fn read(db: &Connection) -> Result<Option<Book>> {
    let head = db
        .query_row(
            "SELECT id,entry_date FROM vouchers WHERE kind='OPENING' ORDER BY id DESC LIMIT 1",
            [],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()?;
    let Some((revision, date)) = head else {
        return Ok(None);
    };
    let mut stmt = db.prepare(
        "SELECT a.name,a.kind,abs(coalesce(p.cents,0)) FROM opening_accounts o
 JOIN accounts a ON a.id=o.account_id LEFT JOIN postings p USING(voucher_id,account_id)
 WHERE o.voucher_id=? ORDER BY o.rowid",
    )?;
    let mut rows = stmt
        .query_map([revision], |r| {
            Ok(Account {
                profile: None,
                position: None,
                name: r.get(0)?,
                kind: r.get(1)?,
                cents: r.get::<_, i64>(2)?.to_string(),
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    if db.table_exists(None, "opening_positions")? {
        crate::position::load(db, revision, &mut rows)?;
    }
    if db.table_exists(None, "asset_profiles")? {
        let mut stmt=db.prepare("SELECT a.name,p.category,p.liquid,p.earning,p.upkeep,p.depreciating,p.personal,p.portfolio FROM asset_profiles p JOIN accounts a ON a.id=p.account_id JOIN opening_accounts o ON o.account_id=a.id WHERE o.voucher_id=?")?;
        let mut records = stmt.query([revision])?;
        while let Some(r) = records.next()? {
            let name: String = r.get(0)?;
            let row = rows
                .iter_mut()
                .find(|a| a.name == name)
                .ok_or("找不到资产账户")?;
            row.profile = Some(Profile {
                category: r.get(1)?,
                liquid: r.get(2)?,
                earning: r.get(3)?,
                upkeep: r.get(4)?,
                depreciating: r.get(5)?,
                personal: r.get(6)?,
                portfolio: r.get(7)?,
            });
        }
    }
    Ok(Some(Book {
        revision,
        date,
        rows,
    }))
}

fn save_profiles(db: &Connection, rows: &[Account]) -> Result<()> {
    if !db.table_exists(None, "asset_profiles")? {
        return Ok(());
    }
    db.execute("DELETE FROM asset_profiles", [])?;
    for row in rows {
        let Some(p) = &row.profile else { continue };
        if !matches!(
            row.kind.as_str(),
            "现金" | "银行" | "电子钱包" | "投资" | "实物资产" | "应收款" | "预付"
        ) || p.category.chars().count() > 24
        {
            return Err("请检查资产分类".into());
        }
        db.execute("INSERT INTO asset_profiles VALUES ((SELECT id FROM accounts WHERE name=? AND kind=?),?,?,?,?,?,?,?)",params![row.name,row.kind,p.category.trim(),p.liquid,p.earning,p.upkeep,p.depreciating,p.personal,p.portfolio])?;
    }
    Ok(())
}

pub fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.trim() == name
        && name.chars().count() <= 40
        && !matches!(name, "期初净资产" | "待摊余额（自动）" | "待收收入（自动）")
}

// 借方为正，贷方为负。零余额账户只登记，不生成零金额分录。
pub fn save(db: &mut Connection, mut book: Book) -> Result<Book> {
    let date = chrono::NaiveDate::parse_from_str(&book.date, "%Y-%m-%d")?;
    if date > chrono::Local::now().date_naive() || date.to_string() != book.date {
        return Err("请填写有效的起账日，不能晚于今天".into());
    }
    if !(1..=200).contains(&book.rows.len()) {
        return Err("请登记 1 至 200 个账户".into());
    }
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let old = read(&tx)?;
    if old.as_ref().map_or(0, |b| b.revision) != book.revision {
        return Err("账本已更新，请重新打开".into());
    }
    if let Some(prev) = old {
        // 仅顺序和分类变化时保留原凭证。按名称一一匹配，不能重复利用同一账户。
        let mut previous: HashMap<_, _> = prev.rows.iter().map(|a| (&a.name, a)).collect();
        if prev.date == book.date
            && prev.rows.len() == book.rows.len()
            && book.rows.iter().all(|b| {
                previous.remove(&b.name).is_some_and(|a| {
                    a.kind == b.kind && a.cents == b.cents && a.position == b.position
                })
            })
        {
            let reordered = prev
                .rows
                .iter()
                .zip(&book.rows)
                .any(|(a, b)| a.name != b.name);
            if reordered {
                // opening_accounts 的行序决定展示顺序，账户 ID 和分录均不变。
                tx.execute(
                    "DELETE FROM opening_accounts WHERE voucher_id=?",
                    [prev.revision],
                )?;
                let mut insert = tx.prepare(
                    "INSERT INTO opening_accounts(voucher_id,account_id)
                     VALUES (?,(SELECT id FROM accounts WHERE name=? AND kind=?))",
                )?;
                for row in &book.rows {
                    insert.execute(params![prev.revision, row.name, row.kind])?;
                }
            }
            save_profiles(&tx, &book.rows)?;
            tx.execute(
                "INSERT INTO audit_logs(action,voucher_id,snapshot) VALUES (?,?,?)",
                params![
                    if reordered {
                        "账户排序"
                    } else {
                        "资产分类"
                    },
                    prev.revision,
                    serde_json::to_string(&book)?
                ],
            )?;
            let saved = read(&tx)?.ok_or("未找到建账凭证")?;
            tx.commit()?;
            return Ok(saved);
        }
        if tx.table_exists(None, "reconciliations")? {
            tx.execute("DELETE FROM reconciliations", [])?;
        }
        tx.execute(
            "INSERT INTO vouchers(entry_date,kind,reversed_id) VALUES (?,'REVERSAL',?)",
            params![prev.date, prev.revision],
        )?;
        let rev = tx.last_insert_rowid();
        tx.execute(
            "INSERT INTO postings SELECT ?,account_id,-cents FROM postings WHERE voucher_id=?",
            params![rev, prev.revision],
        )?;
    }
    tx.execute(
        "INSERT INTO vouchers(entry_date,kind) VALUES (?,'OPENING')",
        [&book.date],
    )?;
    let id = tx.last_insert_rowid();
    let mut net = 0i64;
    let mut seen = HashSet::new();
    for row in &mut book.rows {
        row.name = row.name.trim().to_owned();
        if !valid_name(&row.name) || !seen.insert(row.name.clone()) {
            return Err("账户名称不能为空、重复或使用保留名称".into());
        }
        let amount = row.cents.parse::<i64>()?;
        if !(0..=99_999_999_999_999).contains(&amount) {
            return Err("金额超出范围".into());
        }
        let signed = match row.kind.as_str() {
            "信用卡" | "车贷" | "房贷" | "其他借款" | "应付款" => -amount,
            "现金" | "银行" | "电子钱包" | "投资" | "实物资产" | "应收款" | "预付" => {
                amount
            }
            _ => return Err("未知账户类型".into()),
        };
        tx.execute(
            "INSERT OR IGNORE INTO accounts(name,kind) VALUES (?,?)",
            params![row.name, row.kind],
        )?;
        let account = tx
            .query_row(
                "SELECT id FROM accounts WHERE name=? AND kind=?",
                params![row.name, row.kind],
                |r| r.get::<_, i64>(0),
            )
            .optional()?
            .ok_or("无法登记账户")?;
        tx.execute(
            "INSERT INTO opening_accounts VALUES (?,?)",
            params![id, account],
        )?;
        if let Some(position) = &row.position {
            position.save(&tx, id, account, &row.kind, amount)?;
        }
        if signed != 0 {
            tx.execute(
                "INSERT INTO postings VALUES (?,?,?)",
                params![id, account, signed],
            )?;
        }
        net += signed;
    }
    save_profiles(&tx, &book.rows)?;
    if net != 0 {
        tx.execute("INSERT INTO postings VALUES (?,0,?)", params![id, -net])?;
    }
    if tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM postings GROUP BY voucher_id HAVING sum(cents)!=0)",
        [],
        |r| r.get::<_, bool>(0),
    )? {
        return Err("凭证借贷不平衡".into());
    }
    tx.execute(
        "INSERT INTO audit_logs(action,voucher_id,snapshot) VALUES (?,?,?)",
        params![
            if book.revision == 0 {
                "建账"
            } else {
                "更正期初"
            },
            id,
            serde_json::to_string(&book)?
        ],
    )?;
    let saved = read(&tx)?.ok_or("未找到建账凭证")?;
    if tx.table_exists(None, "transactions")? {
        crate::daily::snapshot(&tx)?;
    }
    tx.commit()?;
    Ok(saved)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn book() -> Book {
        let rows = [
            ("银行", "活期", "10001"),
            ("信用卡", "卡", "16000"),
            ("现金", "零钱", "0"),
        ]
        .map(|(kind, name, cents)| Account {
            profile: None,
            position: None,
            kind: kind.into(),
            name: name.into(),
            cents: cents.into(),
        })
        .into_iter()
        .collect();
        Book {
            date: "2024-02-29".into(),
            revision: 0,
            rows,
        }
    }

    #[test]
    fn reopening_and_correction() -> Result<()> {
        let mut db = Connection::open_in_memory()?;
        db.execute_batch(SCHEMA)?;
        let mut b = save(&mut db, book())?;
        assert_eq!(b.rows.len(), 3);
        let equity = |db: &Connection| {
            db.query_row(
                "SELECT -sum(cents) FROM postings WHERE account_id=0",
                [],
                |r| r.get::<_, i64>(0),
            )
        };
        assert_eq!(equity(&db)?, -5999);
        b.rows[0].cents = "20002".into();
        save(&mut db, b)?;
        assert_eq!(equity(&db)?, 4002);
        assert_eq!(
            db.query_row("SELECT count(*) FROM audit_logs", [], |r| r
                .get::<_, i64>(0))?,
            2
        );
        assert!(save(&mut db, book()).is_err());
        assert!(db.execute("DELETE FROM postings", []).is_err());
        Ok(())
    }

    #[test]
    fn rollback_after_reversal() -> Result<()> {
        let mut db = Connection::open_in_memory()?;
        db.execute_batch(SCHEMA)?;
        let mut b = save(&mut db, book())?;
        b.rows[1].name = "活期".into();
        assert!(save(&mut db, b).is_err());
        assert_eq!(
            db.query_row("SELECT count(*) FROM vouchers", [], |r| r.get::<_, i64>(0))?,
            1
        );
        assert_eq!(read(&db)?.unwrap().rows[1].name, "卡");
        Ok(())
    }
}
