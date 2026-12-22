use crate::{daily, ledger::Result, Db};
use rusqlite::{params, Connection, TransactionBehavior};
use serde::{Deserialize, Serialize};
#[derive(Deserialize, Serialize)]
pub struct Journal {
    date: String,
    #[serde(default)]
    clock: String,
    replace: Option<i64>,
    note: String,
    activity: String,
    lines: Vec<(String, String, String)>,
}

pub fn post(db: &mut Connection, revision: i64, x: Journal) -> Result<daily::State> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let state = daily::snapshot(&tx)?;
    if state.revision != revision {
        return Err("账本已更新，请重新打开".into());
    }
    let order = if let Some(old) = x.replace {
        daily::reverse(&tx, &state, old, true)?.2
    } else {
        0
    };
    let day = chrono::NaiveDate::parse_from_str(&x.date, "%Y-%m-%d")?;
    if day.to_string() != x.date
        || x.date < state.opening.date
        || day > chrono::Local::now().date_naive()
    {
        return Err("日期须在起账日至今天之间".into());
    }
    if !(2..=50).contains(&x.lines.len())
        || x.note.trim().is_empty()
        || x.note.chars().count() > 200
    {
        return Err("请填写摘要和 2 至 50 条分录".into());
    }
    let mut balance = 0i64;
    let mut cash = false;
    let mut lines = Vec::new();
    for (name, kind, text) in &x.lines {
        let amount = text.parse::<i64>()?;
        if amount == 0 || amount.unsigned_abs() > 99_999_999_999_999 {
            return Err("金额应为非零有效金额".into());
        }
        balance += amount;
        let id: i64 = match kind.as_str() {
            "收入" | "支出" => {
                if name.trim().is_empty() || name.chars().count() > 30 {
                    return Err("请检查收支分类".into());
                }
                tx.execute(
                    "INSERT OR IGNORE INTO accounts(name,kind) VALUES (?,?)",
                    params![name, kind],
                )?;
                tx.query_row(
                    "SELECT id FROM accounts WHERE name=? AND kind=?",
                    params![name, kind],
                    |r| r.get(0),
                )?
            }
            "银行" | "电子钱包" | "现金" | "投资" | "实物资产" | "房贷" | "车贷" | "其他借款" =>
            {
                cash |= matches!(kind.as_str(), "银行" | "电子钱包" | "现金");
                tx.query_row("SELECT a.id FROM opening_accounts o JOIN accounts a ON a.id=o.account_id WHERE o.voucher_id=? AND a.name=? AND a.kind=?",params![state.opening.revision,name,kind],|r|r.get(0))?
            }
            _ => return Err("此科目请使用专用记账入口".into()),
        };
        if lines.iter().any(|(a, _)| *a == id) {
            return Err("同一科目请合并为一行".into());
        }
        lines.push((id, amount));
    }
    if balance != 0 {
        return Err("借贷不平衡".into());
    }
    if cash == (x.activity == "非现金") {
        return Err("现金流分类与所选账户不匹配".into());
    }
    tx.execute(
        "INSERT INTO vouchers(entry_date,kind) VALUES (?,'DAILY')",
        [&x.date],
    )?;
    let id = tx.last_insert_rowid();
    tx.execute(
        "INSERT INTO manual_entries VALUES (?,?,?)",
        params![id, x.note, x.activity],
    )?;
    for (account, cents) in lines {
        tx.execute(
            "INSERT INTO postings VALUES (?,?,?)",
            params![id, account, cents],
        )?;
    }
    tx.execute(
        "INSERT INTO audit_logs(action,voucher_id,snapshot) VALUES ('高级凭证',?,?)",
        params![id, serde_json::to_string(&x)?],
    )?;
    daily::stamp(&tx, id, &x.clock, order, None)?;
    let result = daily::snapshot(&tx)?;
    tx.commit()?;
    Ok(result)
}

#[tauri::command]
pub fn journal(
    db: tauri::State<Db>,
    revision: i64,
    input: Journal,
) -> std::result::Result<daily::State, String> {
    let mut conn = db.lock()?;
    post(&mut conn, revision, input).map_err(|e| e.to_string())
}
