use crate::ledger::{self, Book, Result};
use rusqlite::{params, Connection, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::path::Path;
#[cfg(test)]
mod tests;

pub fn init(db: &mut Connection, dir: &Path) -> Result<()> {
    let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version > 8 {
        return Err("请用新版云雀打开账本".into());
    }
    db.execute_batch("PRAGMA foreign_keys=ON")?;
    if version == 0 {
        db.execute_batch(ledger::SCHEMA)?;
    }
    if !db.table_exists(None, "transactions")? {
        if version == 1 {
            let path = dir.join(format!(
                "ledger-v1-{}.db",
                chrono::Local::now().format("%Y%m%d-%H%M%S-%f")
            ));
            db.execute("VACUUM INTO ?", [path.to_str().ok_or("备份路径无效")?])?;
        }
        db.execute_batch("PRAGMA foreign_keys=OFF")?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute_batch(include_str!("../migrations/002.sql"))?;
        if tx.prepare("PRAGMA foreign_key_check")?.exists([])? {
            return Err("账本关联检查失败".into());
        }
        tx.commit()?;
        db.execute_batch("PRAGMA foreign_keys=ON")?;
    }
    if version < 3 {
        if version == 2 {
            db.execute(
                "VACUUM INTO ?",
                [dir.join(format!(
                    "ledger-v2-{}.db",
                    chrono::Local::now().timestamp_micros()
                ))
                .to_str()
                .ok_or("备份路径无效")?],
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/003.sql"))?;
        tx.commit()?;
    }
    if version < 4 {
        if version == 3 {
            let file = dir.join(format!(
                "ledger-v3-{}.db",
                chrono::Local::now().timestamp_micros()
            ));
            db.backup("main", file, None)?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/004.sql"))?;
        tx.commit()?;
    }
    if version < 5 {
        if version == 4 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v4-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/005.sql"))?;
        tx.commit()?;
    }
    if version < 6 {
        if version == 5 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v5-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/006.sql"))?;
        tx.commit()?;
    }
    if version < 7 {
        if version == 6 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v6-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/007.sql"))?;
        tx.commit()?;
    }
    if version < 8 {
        if version == 7 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v7-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/008.sql"))?;
        tx.commit()?;
    }
    Ok(())
}

#[derive(Deserialize, Serialize, Debug)]
pub struct Input {
    pub date: String,
    pub mode: String,
    pub account: String,
    pub target: String,
    pub cents: String,
    pub note: String,
    #[serde(default)]
    pub interest: String,
    #[serde(default)]
    pub months: u32,
    #[serde(default)]
    pub occurrence: String,
    pub quantity: Option<String>,
}
#[derive(Serialize, Debug)]
struct Entry {
    id: i64,
    #[serde(flatten)]
    input: Input,
    parent: Option<i64>,
    category: String,
    lines: Vec<(String, String, String)>,
    allocation: Vec<(String, String)>,
}
#[derive(Serialize)]
pub struct State {
    pub opening: Book,
    pub closed: String,
    pub issues: Vec<String>,
    pub revision: i64,
    balances: Vec<String>,
    holdings: Vec<Option<crate::position::Position>>,
    entries: Vec<Entry>,
}

pub fn snapshot(db: &Connection) -> Result<State> {
    let opening = ledger::read(db)?.ok_or("请先建账")?;
    let revision = db.query_row("SELECT max(id) FROM vouchers", [], |r| r.get(0))?;
    let mut holdings: Vec<_> = opening.rows.iter().map(|a| a.position.clone()).collect();
    let mut amounts = Vec::new();
    let mut positions = HashMap::new();
    let mut cards = HashMap::<usize, VecDeque<(String, i64)>>::new();
    for (i, row) in opening.rows.iter().enumerate() {
        let n = row.cents.parse::<i64>()?;
        amounts.push(n);
        positions.insert((row.name.as_str(), row.kind.as_str()), i);
        if row.kind == "信用卡" {
            let q = cards.entry(i).or_default();
            if n > 0 {
                q.push_back(("期初欠款".into(), n));
            }
        }
    }
    for (name, kind) in [("待摊余额（自动）", "预付"), ("待收收入（自动）", "应收款")]
    {
        positions.insert((name, kind), amounts.len());
        amounts.push(0);
    }
    let mut stmt=db.prepare("SELECT t.id,t.entry_date,t.mode,t.note,t.cents,d.name,d.kind,c.name,c.kind,t.interest,t.parent,t.category,(SELECT value FROM valuations WHERE voucher_id=t.id) FROM events t JOIN accounts d ON d.id=t.debit JOIN accounts c ON c.id=t.credit ORDER BY t.entry_date,t.id")?;
    let mut lines=db.prepare("SELECT a.name,a.kind,p.cents FROM postings p JOIN accounts a ON p.account_id=a.id WHERE p.voucher_id=? ORDER BY p.cents DESC")?;
    let mut quantities =
        db.prepare("SELECT quantity,unit FROM trade_quantities WHERE voucher_id=?")?;
    let mut rows = stmt.query([])?;
    let mut entries = Vec::new();
    let today = chrono::Local::now().date_naive().to_string();
    while let Some(r) = rows.next()? {
        let date: String = r.get(1)?;
        if date < opening.date {
            return Err("起账日不能晚于已有流水".into());
        }
        let mode: String = r.get(2)?;
        let n: i64 = r.get(4)?;
        let (d, dk, c, _ck): (String, String, String, String) =
            (r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?);
        let interest: i64 = r.get(9)?;
        use rusqlite::OptionalExtension;
        let trade = if matches!(mode.as_str(), "投资买入" | "投资赎回") {
            quantities
                .query_row([r.get::<_, i64>(0)?], |t| {
                    Ok((t.get::<_, i64>(0)?.to_string(), t.get::<_, String>(1)?))
                })
                .optional()?
        } else {
            None
        };
        let mut allocation = vec![];
        let details = lines
            .query_map([r.get::<_, i64>(0)?], |line| {
                Ok((
                    line.get::<_, String>(0)?,
                    line.get::<_, String>(1)?,
                    line.get::<_, i64>(2)?.to_string(),
                ))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        for (name, kind, text) in &details {
            let delta = text.parse::<i64>()?;
            if matches!(kind.as_str(), "收入" | "支出" | "净资产") {
                continue;
            }
            let i = *positions
                .get(&(name.as_str(), kind.as_str()))
                .ok_or("已有流水的账户不能移除、改名或更换类型")?;
            if let Some(q) = cards.get_mut(&i) {
                amounts[i] = amounts[i].checked_sub(delta).ok_or("余额超限")?;
                if delta < 0 {
                    q.push_back((d.clone(), n));
                } else {
                    let mut left = n;
                    while left > 0 {
                        let (label, due) = q
                            .front_mut()
                            .ok_or("还款超过当时欠款，请检查交易日期、金额和后续还款")?;
                        let part = left.min(*due);
                        allocation.push((label.clone(), part.to_string()));
                        left -= part;
                        *due -= part;
                        if *due == 0 {
                            q.pop_front();
                        }
                    }
                }
            } else if matches!(kind.as_str(), "房贷" | "车贷" | "其他借款") {
                amounts[i] -= delta;
                if amounts[i] < 0 {
                    return Err("偿还本金超过贷款余额".into());
                }
            } else {
                if date > today {
                    continue;
                }
                if let Some(Some(position)) = holdings.get_mut(i) {
                    position.apply(&mode, trade.as_ref(), amounts[i], delta)?;
                } else if kind == "投资" && trade.is_some() {
                    return Err("存在已记录数量的交易，请保留期初持仓设置".into());
                }
                amounts[i] = amounts[i].checked_add(delta).ok_or("余额超限")?;
                if mode == "资产估值" && amounts[i] != r.get::<_, i64>(12)? {
                    return Err("此更改会影响后续估值，请先按日期从后往前撤销估值".into());
                }
                if kind == "投资" && amounts[i] < 0 {
                    return Err("赎回本金超过投资余额，收益请另记为投资收益".into());
                }
            }
        }
        let (account, target) = if (mode == "资产估值" && dk != "净资产")
            || matches!(mode.as_str(), "收入" | "跨期收入" | "确认收入" | "投资赎回")
        {
            (d, c)
        } else {
            (c, d)
        };
        entries.push(Entry {
            id: r.get(0)?,
            input: Input {
                date,
                mode,
                account,
                target,
                cents: n.to_string(),
                note: r.get(3)?,
                interest: interest.to_string(),
                months: 0,
                occurrence: String::new(),
                quantity: trade.map(|t| t.0),
            },
            allocation,
            parent: r.get(10)?,
            category: r.get(11)?,
            lines: details,
        });
    }
    entries.reverse();
    let closed = db.query_row("SELECT through FROM controls", [], |r| r.get(0))?;
    let mut check=db.prepare("SELECT p.voucher_id,sum(p.cents) FROM postings p GROUP BY p.voucher_id HAVING sum(p.cents)!=0")?;
    let issues = check
        .query_map([], |r| {
            Ok(format!(
                "凭证 #{} 借贷差额 {} 分",
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(State {
        closed,
        issues,
        opening,
        revision,
        holdings,
        balances: amounts.iter().map(i64::to_string).collect(),
        entries,
    })
}

pub fn change(
    db: &mut Connection,
    revision: i64,
    input: Option<Input>,
    undo: Option<i64>,
) -> Result<State> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let current = snapshot(&tx)?;
    if revision != current.revision {
        return Err("账本已更新，请重新打开".into());
    }
    let (id, log, action) = match (input, undo) {
        (Some(x), None) => {
            let id = record(&tx, &current, &x)?;
            if matches!(x.mode.as_str(), "投资买入" | "投资赎回") {
                let i = current
                    .opening
                    .rows
                    .iter()
                    .position(|a| a.name == x.target)
                    .ok_or("投资账户不存在")?;
                if let Some(position) = &current.holdings[i] {
                    let quantity = x
                        .quantity
                        .as_ref()
                        .ok_or("请填写交易数量")?
                        .parse::<i64>()?;
                    if quantity <= 0 {
                        return Err("交易数量必须大于零".into());
                    }
                    tx.execute(
                        "INSERT INTO trade_quantities VALUES(?,?,?)",
                        params![id, quantity, position.unit],
                    )?;
                } else if x.quantity.is_some() {
                    return Err("请先启用持仓".into());
                }
            }
            (id, serde_json::to_string(&x)?, "新增流水")
        }
        (None, Some(old)) => {
            let e = current
                .entries
                .iter()
                .find(|e| e.id == old)
                .ok_or("流水已撤销")?;
            if e.parent.is_some() {
                return Err("请撤销关联的原交易".into());
            }
            let mut id = 0;
            for entry in current
                .entries
                .iter()
                .filter(|v| v.id == old || v.parent == Some(old))
            {
                tx.execute(
                    "INSERT INTO vouchers(entry_date,kind,reversed_id) VALUES (?,'REVERSAL',?)",
                    params![entry.input.date, entry.id],
                )?;
                let rev = tx.last_insert_rowid();
                if entry.id == old {
                    id = rev;
                }
                tx.execute("INSERT INTO postings SELECT ?,account_id,-cents FROM postings WHERE voucher_id=?",params![rev,entry.id])?;
            }
            (id, serde_json::to_string(e)?, "冲销流水")
        }
        _ => return Err("请选择一项操作".into()),
    };
    if !tx.query_row(
        "SELECT count(*)>=2 AND sum(cents)=0 FROM postings WHERE voucher_id=?",
        [id],
        |r| r.get::<_, bool>(0),
    )? {
        return Err("凭证不平衡".into());
    }
    tx.execute(
        "INSERT INTO audit_logs(action,voucher_id,snapshot) VALUES (?,?,?)",
        params![action, id, log],
    )?;
    let result = snapshot(&tx)?;
    tx.commit()?;
    Ok(result)
}
fn post(
    tx: &Connection,
    date: &str,
    mode: &str,
    note: &str,
    parent: Option<i64>,
    category: &str,
    lines: &[(i64, i64)],
) -> Result<i64> {
    if lines.iter().map(|(_, n)| *n).sum::<i64>() != 0 {
        return Err("凭证不平衡".into());
    }
    tx.execute(
        "INSERT INTO vouchers(entry_date,kind) VALUES (?,'DAILY')",
        [date],
    )?;
    let id = tx.last_insert_rowid();
    for (a, n) in lines {
        if *n != 0 {
            tx.execute("INSERT INTO postings VALUES (?,?,?)", params![id, a, n])?;
        }
    }
    tx.execute(
        "INSERT INTO transactions VALUES (?,?,?,?,?)",
        params![id, mode, note, parent, category],
    )?;
    Ok(id)
}
fn record(tx: &Connection, current: &State, x: &Input) -> Result<i64> {
    let date = chrono::NaiveDate::parse_from_str(&x.date, "%Y-%m-%d")?;
    if date.to_string() != x.date
        || x.date < current.opening.date
        || date > chrono::Local::now().date_naive()
    {
        return Err("日期须在起账日至今天之间".into());
    }
    let n = x.cents.parse::<i64>()?;
    if x.mode == "资产估值" {
        if !(0..=99_999_999_999_999).contains(&n) {
            return Err("请输入有效的估值金额".into());
        }
        let i = current
            .opening
            .rows
            .iter()
            .position(|a| a.name == x.account && matches!(a.kind.as_str(), "实物资产" | "投资"))
            .ok_or("请选择实物资产或投资账户")?;
        let id:i64=tx.query_row("SELECT a.id FROM accounts a JOIN opening_accounts o ON o.account_id=a.id WHERE o.voucher_id=? AND a.name=?",params![current.opening.revision,x.account],|r|r.get(0))?;
        if current.entries.iter().any(|e| {
            e.input.date > x.date
                && e.lines.iter().any(|(name, k, _)| {
                    name == &x.account && matches!(k.as_str(), "实物资产" | "投资")
                })
        }) {
            return Err("估值日期不能早于该资产最近一次变动".into());
        }
        let delta = n - current.balances[i].parse::<i64>()?;
        if delta == 0 {
            return Err("估值没有变化".into());
        }
        tx.execute(
            "INSERT INTO vouchers(entry_date,kind) VALUES (?,'DAILY')",
            [&x.date],
        )?;
        let v = tx.last_insert_rowid();
        tx.execute(
            "INSERT INTO postings VALUES (?1,?2,?3),(?1,-3,-?3)",
            params![v, id, delta],
        )?;
        tx.execute(
            "INSERT INTO valuations VALUES (?,?,?,?)",
            params![v, id, n, x.note],
        )?;
        return Ok(v);
    }
    if !(1..=99_999_999_999_999).contains(&n) || x.note.chars().count() > 200 {
        return Err("请检查金额和备注长度".into());
    }
    let find = |name: &str, kinds: &[&str]| -> Result<i64> {
        let (id,k):(i64,String)=tx.query_row("SELECT a.id,a.kind FROM accounts a JOIN opening_accounts o ON a.id=o.account_id WHERE o.voucher_id=? AND a.name=?",params![current.opening.revision,name],|r|Ok((r.get(0)?,r.get(1)?)))?;
        if kinds.contains(&k.as_str()) {
            Ok(id)
        } else {
            Err("账户类型不适用".into())
        }
    };
    let category = |label: &str, kind: &str| -> Result<i64> {
        if label.trim().is_empty() || label.chars().count() > 30 {
            return Err("请填写分类".into());
        }
        tx.execute(
            "INSERT OR IGNORE INTO accounts(name,kind) VALUES (?,?)",
            params![label, kind],
        )?;
        Ok(tx.query_row(
            "SELECT id FROM accounts WHERE name=? AND kind=?",
            params![label, kind],
            |r| r.get(0),
        )?)
    };
    let cash = ["银行", "现金", "电子钱包"];
    let a = if x.mode == "支出" {
        find(&x.account, &["银行", "现金", "电子钱包", "信用卡"])?
    } else {
        find(&x.account, &cash)?
    };
    let root = |lines: &[(i64, i64)]| post(tx, &x.date, &x.mode, &x.note, None, &x.target, lines);
    match x.mode.as_str() {
        "预付分摊" => {
            if !(2..=360).contains(&x.months) || n < x.months as i64 {
                return Err("分摊期数应为 2 至 360，每月至少一分".into());
            }
            let b = category(&x.target, "支出")?;
            let id = root(&[(-1, n), (a, -n)])?;
            let part = n / x.months as i64;
            for i in 0..x.months {
                let value = if i + 1 == x.months {
                    n - part * i as i64
                } else {
                    part
                };
                let day = if i == 0 {
                    date
                } else {
                    chrono::Datelike::with_day(&date, 1)
                        .unwrap()
                        .checked_add_months(chrono::Months::new(i))
                        .ok_or("分摊日期超限")?
                };
                post(
                    tx,
                    &day.to_string(),
                    "按月摊销",
                    &x.note,
                    Some(id),
                    &x.target,
                    &[(b, value), (-1, -value)],
                )?;
            }
            Ok(id)
        }
        "跨期收入" => {
            let day = chrono::NaiveDate::parse_from_str(&x.occurrence, "%Y-%m-%d")?;
            if day.to_string() != x.occurrence || x.occurrence < current.opening.date || day > date
            {
                return Err("归属日须在起账日至到账日之间".into());
            }
            let id = root(&[(a, n), (-2, -n)])?;
            post(
                tx,
                &x.occurrence,
                "确认收入",
                &x.note,
                Some(id),
                &x.target,
                &[(-2, n), (category(&x.target, "收入")?, -n)],
            )?;
            Ok(id)
        }
        "偿还贷款" => {
            let interest = x.interest.parse::<i64>()?;
            if interest < 0 || interest >= n {
                return Err("利息不能为负，且须小于还款总额".into());
            }
            root(&[
                (
                    find(&x.target, &["房贷", "车贷", "其他借款"])?,
                    n - interest,
                ),
                (category("贷款利息", "支出")?, interest),
                (a, -n),
            ])
        }
        "收入" => root(&[(a, n), (category(&x.target, "收入")?, -n)]),
        "支出" => root(&[(category(&x.target, "支出")?, n), (a, -n)]),
        "投资赎回" => root(&[(a, n), (find(&x.target, &["投资"])?, -n)]),
        "投资买入" => root(&[(find(&x.target, &["投资"])?, n), (a, -n)]),
        "信用卡还款" => root(&[(find(&x.target, &["信用卡"])?, n), (a, -n)]),
        "转账" => {
            let b = find(&x.target, &cash)?;
            if a == b {
                return Err("不能转入同一账户".into());
            }
            root(&[(b, n), (a, -n)])
        }
        _ => Err("交易类型错误".into()),
    }
}
