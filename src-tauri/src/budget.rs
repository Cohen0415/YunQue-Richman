use crate::{ledger::Result, Db};
use rusqlite::{params, Connection, TransactionBehavior};
use std::collections::BTreeMap;
type Limits = BTreeMap<String, String>;

pub fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS budgets(month TEXT NOT NULL, category TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0 AND typeof(cents)='integer'),PRIMARY KEY(month,category))")?;
    Ok(())
}

pub fn apply(db: &mut Connection, month: &str, values: Option<Limits>) -> Result<Limits> {
    let date = chrono::NaiveDate::parse_from_str(&format!("{month}-01"), "%Y-%m-%d")?;
    if date.format("%Y-%m").to_string() != month {
        return Err("月份无效".into());
    }
    init(db)?;
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let before: Limits = {
        let mut stmt = tx.prepare("SELECT category,cents FROM budgets WHERE month=?")?;
        let rows = stmt.query_map([month], |r| {
            Ok((r.get(0)?, r.get::<_, i64>(1)?.to_string()))
        })?;
        rows.collect::<rusqlite::Result<Limits>>()?
    };
    let Some(after) = values else {
        return Ok(before);
    };
    let closed: String = tx.query_row("SELECT through FROM controls", [], |r| r.get(0))?;
    if month <= closed.as_str() {
        return Err("该月已结账，请先反结账".into());
    }
    if after.len() > 200 {
        return Err("预算分类过多".into());
    }
    tx.execute("DELETE FROM budgets WHERE month=?", [month])?;
    for (label, text) in &after {
        let cents = text.parse::<i64>()?;
        if label.trim().is_empty()
            || label.chars().count() > 30
            || !(1..=99_999_999_999_999).contains(&cents)
        {
            return Err("请检查预算分类和金额".into());
        }
        tx.execute(
            "INSERT INTO budgets VALUES (?,?,?)",
            params![month, label, cents],
        )?;
    }
    let detail = serde_json::json!({"month":month,"before":before,"after":after});
    tx.execute("INSERT INTO audit_logs(action,voucher_id,snapshot) SELECT '修改预算',max(id),? FROM vouchers",[detail.to_string()])?;
    tx.commit()?;
    Ok(after)
}

#[tauri::command]
pub fn budget(
    db: tauri::State<Db>,
    month: String,
    values: Option<Limits>,
) -> std::result::Result<Limits, String> {
    let mut conn = db.lock().map_err(|_| "数据库锁定")?;
    apply(&mut conn, &month, values).map_err(|e| e.to_string())
}
