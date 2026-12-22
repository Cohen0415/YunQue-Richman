use crate::ledger::{self, Book, Result};
use rusqlite::{params, Connection, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::path::Path;
mod physical;
#[cfg(test)]
mod tests;

pub fn init(db: &mut Connection, dir: &Path) -> Result<()> {
    let version: i64 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if version > 14 {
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
    if version < 9 {
        if version == 8 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v8-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/009.sql"))?;
        tx.commit()?;
    }
    if version < 10 {
        if version == 9 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v9-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/010.sql"))?;
        tx.commit()?;
    }
    if version < 11 {
        if version == 10 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v10-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/011.sql"))?;
        tx.commit()?;
    }
    if version < 12 {
        if version == 11 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v11-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/012.sql"))?;
        tx.commit()?;
    }
    if version < 13 {
        if version == 12 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v12-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/013.sql"))?;
        tx.commit()?;
    }
    if version < 14 {
        if version == 13 {
            db.backup(
                "main",
                dir.join(format!(
                    "ledger-v13-{}.db",
                    chrono::Local::now().timestamp_micros()
                )),
                None,
            )?;
        }
        let tx = db.transaction()?;
        tx.execute_batch(include_str!("../migrations/014.sql"))?;
        tx.commit()?;
    }
    Ok(())
}

#[derive(Deserialize, Serialize, Debug)]
pub struct NewInvestment {
    pub category: String,
    pub unit: Option<String>,
}

impl NewInvestment {
    // 仅登记零余额账户，不重建期初凭证或清除已有对账记录。
    fn register(
        &self,
        tx: &rusqlite::Transaction,
        book: &Book,
        name: &str,
        kind: &str,
    ) -> Result<()> {
        if book.rows.len() >= 200 {
            return Err("账户数量已达上限（200 个）".into());
        }
        if !ledger::valid_name(name) || book.rows.iter().any(|row| row.name == name) {
            return Err("请使用未重复的账户名称，不能使用保留名称".into());
        }
        if self.category.chars().count() > 24 {
            return Err("请检查资产分类".into());
        }
        tx.execute(
            "INSERT OR IGNORE INTO accounts(name,kind) VALUES (?,?)",
            [name, kind],
        )?;
        let account: i64 = tx.query_row(
            "SELECT id FROM accounts WHERE name=? AND kind=?",
            [name, kind],
            |r| r.get(0),
        )?;
        tx.execute(
            "INSERT INTO opening_accounts(voucher_id,account_id) VALUES (?,?)",
            params![book.revision, account],
        )?;
        tx.execute("INSERT INTO asset_profiles(account_id,category,liquid,earning,upkeep,depreciating,personal,portfolio) VALUES (?,?,0,0,0,0,0,?)",params![account,self.category.trim(),kind=="投资"])?;
        if let Some(unit) = &self.unit {
            crate::position::Position {
                unit: unit.clone(),
                quantity: "0".into(),
                cost: Some("0".into()),
            }
            .save(tx, book.revision, account, kind, 0)?;
        }
        Ok(())
    }
}

#[derive(Deserialize, Serialize, Debug)]
pub struct Input {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub new_investment: Option<NewInvestment>,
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
    pub fee: Option<String>,
    #[serde(default)]
    pub fee_included: bool,
    pub loan: Option<String>,
    #[serde(default)]
    pub clock: String,
    pub refund_of: Option<i64>,
}
#[derive(Serialize, Debug)]
struct Entry {
    realized: Option<String>,
    holding_cost: Option<String>,
    sort_id: i64,
    recorded: String,
    valuation: Option<String>,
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
    plan: crate::plan::Plan,
    pub opening: Book,
    checks: HashMap<String, Check>,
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
    let mut cards = HashMap::<usize, VecDeque<(String, i64, i64)>>::new();
    for (i, row) in opening.rows.iter().enumerate() {
        let n = row.cents.parse::<i64>()?;
        amounts.push(n);
        positions.insert((row.name.as_str(), row.kind.as_str()), i);
        if row.kind == "信用卡" {
            let q = cards.entry(i).or_default();
            if n > 0 {
                q.push_back(("期初欠款".into(), n, 0));
            }
        }
    }
    for (name, kind) in [("待摊余额（自动）", "预付"), ("待收收入（自动）", "应收款")]
    {
        positions.insert((name, kind), amounts.len());
        amounts.push(0);
    }
    let mut stmt=db.prepare("SELECT t.id,t.entry_date,t.mode,t.note,t.cents,d.name,d.kind,c.name,c.kind,t.interest,t.parent,t.category,
        (SELECT value FROM valuations WHERE voucher_id=t.id), coalesce(m.clock,''),m.refund_of,coalesce(m.sort_id,t.id),datetime(v.created_at,'localtime'),coalesce((SELECT fee FROM movements WHERE voucher_id=t.id AND mode='投资卖出'),(SELECT fee FROM physical_events WHERE voucher_id=t.id)),(SELECT a.name FROM physical_events p JOIN accounts a ON a.id=p.loan WHERE p.voucher_id=t.id)
        FROM ledger_events t JOIN accounts d ON d.id=t.debit JOIN accounts c ON c.id=t.credit
        JOIN vouchers v ON v.id=t.id LEFT JOIN event_details m ON m.voucher_id=t.id
        ORDER BY t.entry_date,coalesce(m.clock,''),coalesce(m.sort_id,t.id),t.id")?;
    let mut lines=db.prepare("SELECT a.name,a.kind,p.cents FROM postings p JOIN accounts a ON p.account_id=a.id WHERE p.voucher_id=? ORDER BY p.cents DESC")?;
    let mut quantities =
        db.prepare("SELECT quantity,unit FROM trade_quantities WHERE voucher_id=?1 UNION ALL SELECT quantity,unit FROM movements WHERE voucher_id=?1 AND quantity IS NOT NULL UNION ALL SELECT quantity,unit FROM physical_events WHERE voucher_id=?1 AND quantity IS NOT NULL")?;
    let mut rows = stmt.query([])?;
    let mut entries = Vec::new();
    let today = chrono::Local::now().date_naive().to_string();
    while let Some(r) = rows.next()? {
        let date: String = r.get(1)?;
        if date < opening.date {
            return Err("起账日不能晚于已有流水".into());
        }
        let refund_of: Option<i64> = r.get(14)?;
        let mode: String = if refund_of.is_some() {
            "退款".into()
        } else {
            r.get(2)?
        };
        let n: i64 = r.get(4)?;
        let (d, dk, c, _ck): (String, String, String, String) =
            (r.get(5)?, r.get(6)?, r.get(7)?, r.get(8)?);
        let difference: i64 = r.get(9)?;
        let transfer_fee = mode == "转账" && difference > 0;
        let category: String = r.get(11)?;
        let (interest, fee) = if transfer_fee {
            (0, Some(difference))
        } else {
            (difference, r.get::<_, Option<i64>>(17)?)
        };
        use rusqlite::OptionalExtension;
        let trade = if physical::is_event(&mode)
            || matches!(
                mode.as_str(),
                "投资买入" | "投资赎回" | "非现金赠与" | "投资卖出"
            ) {
            quantities
                .query_row([r.get::<_, i64>(0)?], |t| {
                    Ok((t.get::<_, i64>(0)?.to_string(), t.get::<_, String>(1)?))
                })
                .optional()?
        } else {
            None
        };
        let mut realized = None;
        let mut holding_cost = None;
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
                    // 先用之前退款形成的溢缴款，再把新增欠款加入还款队列。
                    let unpaid = n.min(amounts[i].max(0));
                    if unpaid > 0 {
                        q.push_back((d.clone(), unpaid, r.get(0)?));
                    }
                } else if let Some(original) = refund_of {
                    // 优先抵消原消费，再抵扣其他欠款。已还清时留作卡内溢缴款。
                    let mut left = n;
                    for (_, due, _) in q.iter_mut().filter(|(_, _, id)| *id == original) {
                        let part = left.min(*due);
                        *due -= part;
                        left -= part;
                    }
                    for (_, due, _) in q.iter_mut() {
                        if left == 0 {
                            break;
                        }
                        let part = left.min(*due);
                        *due -= part;
                        left -= part;
                    }
                    q.retain(|(_, amount, _)| *amount > 0);
                } else {
                    let mut left = n;
                    while left > 0 {
                        let (label, due, _) = q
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
                if kind == "实物资产" && physical::is_event(&mode) {
                    if trade.is_some() != holdings[i].is_some() {
                        return Err("请保留原有实物资产的数量设置".into());
                    }
                    if mode != "资产购置" && trade.is_none() && amounts[i] != -delta {
                        return Err("账面余额已变动，请先撤销后续资产处置".into());
                    }
                }
                if let Some(Some(position)) = holdings.get_mut(i) {
                    let before = position
                        .cost
                        .as_deref()
                        .map(str::parse::<i64>)
                        .transpose()?;
                    position.apply(&mode, trade.as_ref(), amounts[i], delta)?;
                    holding_cost = position.cost.clone();
                    if matches!(mode.as_str(), "投资卖出" | "投资赎回") {
                        if let (Some(basis), Some(left)) = (before, &position.cost) {
                            realized = Some((n - basis + left.parse::<i64>()?).to_string());
                        }
                    }
                } else if kind == "投资" && trade.is_some() {
                    return Err("存在已记录数量的交易，请保留期初持仓设置".into());
                }
                amounts[i] = amounts[i].checked_add(delta).ok_or("余额超限")?;
                if mode == "资产估值" && amounts[i] != r.get::<_, i64>(12)? {
                    return Err("此更改会影响后续估值，请先按日期从后往前撤销估值".into());
                }
                if kind == "应收款" && mode == "收回借款" && amounts[i] < 0 {
                    return Err("收回金额超过当时的应收余额".into());
                }
                if kind == "投资" && amounts[i] < 0 {
                    return Err("赎回本金超过投资余额，收益请另记为投资收益".into());
                }
            }
        }
        let (account, target) = if (mode == "资产估值" && dk != "净资产")
            || matches!(
                mode.as_str(),
                "退款"
                    | "收入"
                    | "跨期收入"
                    | "确认收入"
                    | "投资赎回"
                    | "投资卖出"
                    | "取得借款"
                    | "收回借款"
                    | "非现金赠与"
            ) {
            (d, c)
        } else {
            (c, d)
        };
        entries.push(Entry {
            realized,
            holding_cost,
            id: r.get(0)?,
            sort_id: r.get(15)?,
            recorded: r.get(16)?,
            valuation: r.get::<_, Option<i64>>(12)?.map(|v| v.to_string()),
            input: Input {
                new_investment: None,
                clock: r.get(13)?,
                refund_of,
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
                fee: fee.map(|v| v.to_string()),
                fee_included: transfer_fee && category == "转账手续费（内扣）",
                loan: r.get(18)?,
            },
            allocation,
            parent: r.get(10)?,
            category: if transfer_fee {
                "转账手续费".into()
            } else {
                category
            },
            lines: details,
        });
    }
    let mut remaining = HashMap::new();
    for e in &entries {
        if e.input.mode == "支出" {
            remaining.insert(
                e.id,
                (
                    &e.input.account,
                    &e.input.target,
                    e.input.cents.parse::<i64>()?,
                ),
            );
        } else if let Some(original) = e.input.refund_of {
            let (account, target, left) = remaining
                .get_mut(&original)
                .ok_or("退款不能早于原支出，且需保留原支出")?;
            *left -= e.input.cents.parse::<i64>()?;
            if **account != e.input.account || **target != e.input.target || *left < 0 {
                return Err("退款必须退回原账户，且累计金额不能超过原支出".into());
            }
        }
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

    let mut checks = HashMap::new();
    let mut stmt=db.prepare("SELECT a.name,r.checked,r.completed,r.balance FROM reconciliations r JOIN accounts a ON r.account_id=a.id")?;
    let mut rows = stmt.query([])?;
    while let Some(r) = rows.next()? {
        checks.insert(
            r.get(0)?,
            Check {
                checked: serde_json::from_str(&r.get::<_, String>(1)?)?,
                completed: r.get(2)?,
                balance: r.get::<_, Option<i64>>(3)?.map(|n| n.to_string()),
            },
        );
    }
    Ok(State {
        plan: crate::plan::read(db)?,
        checks,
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
    let mut current = snapshot(&tx)?;
    if revision != current.revision {
        return Err("账本已更新，请重新打开".into());
    }
    if let Some(x) = &input {
        if let Some(new) = &x.new_investment {
            let kind = match x.mode.as_str() {
                "投资买入" => "投资",
                "资产购置" => "实物资产",
                _ => return Err("仅买入或购置时可以新增资产账户".into()),
            };
            new.register(&tx, &current.opening, &x.target, kind)?;
            current = snapshot(&tx)?;
        }
    }
    let replacing = undo.is_some() && input.is_some();
    let (old_id, old_log, sort_id) = if let Some(old) = undo {
        reverse(&tx, &current, old, false)?
    } else {
        (0, String::new(), 0)
    };
    let (id, log, action) = match input {
        Some(x) => {
            let refreshed;
            let current = if replacing
                && (physical::is_event(&x.mode)
                    || matches!(x.mode.as_str(), "资产估值" | "投资卖出"))
            {
                refreshed = snapshot(&tx)?;
                &refreshed
            } else {
                &current
            };
            let id = record(&tx, current, &x)?;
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
            stamp(&tx, id, &x.clock, sort_id, x.refund_of)?;
            (
                id,
                if replacing {
                    serde_json::json!({"before":serde_json::from_str::<serde_json::Value>(&old_log)?,"after":x}).to_string()
                } else {
                    serde_json::to_string(&x)?
                },
                if replacing {
                    "修改流水"
                } else {
                    "新增流水"
                },
            )
        }
        None if undo.is_some() => (old_id, old_log, "冲销流水"),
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
    if let Some(original) = x.refund_of {
        let e = current
            .entries
            .iter()
            .find(|v| v.id == original && v.input.mode == "支出")
            .ok_or("原支出不存在")?;
        if x.mode != "退款"
            || n <= 0
            || n > e.input.cents.parse::<i64>()?
            || x.note.chars().count() > 200
        {
            return Err("请检查退款金额和备注".into());
        }
        let (a, b): (i64, i64) = tx.query_row(
            "SELECT credit,debit FROM events WHERE id=?",
            [original],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        // 原支出反向分录，退款关联保存在 event_details。
        return post(
            tx,
            &x.date,
            "支出",
            &x.note,
            None,
            &e.input.target,
            &[(a, n), (b, -n)],
        );
    }
    if physical::is_event(&x.mode) {
        return physical::record(tx, current, x, n);
    }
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
    let a = if x.mode == "非现金赠与" {
        find(&x.account, &["投资", "实物资产"])?
    } else if x.mode == "支出" {
        find(&x.account, &["银行", "现金", "电子钱包", "信用卡"])?
    } else {
        find(&x.account, &cash)?
    };
    let root = |lines: &[(i64, i64)]| post(tx, &x.date, &x.mode, &x.note, None, &x.target, lines);
    match x.mode.as_str() {
        "取得借款" | "借出款项" | "收回借款" | "非现金赠与" | "投资卖出" => {
            let (debit, credit) = match x.mode.as_str() {
                "取得借款" => (a, find(&x.target, &["房贷", "车贷", "其他借款"])?),
                "借出款项" => (find(&x.target, &["应收款"])?, a),
                "收回借款" => (a, find(&x.target, &["应收款"])?),
                "非现金赠与" => (a, -3),
                _ => (a, find(&x.target, &["投资"])?),
            };
            let asset = if x.mode == "非现金赠与" {
                &x.account
            } else {
                &x.target
            };
            let pos = current
                .opening
                .rows
                .iter()
                .position(|r| r.name == *asset)
                .and_then(|i| current.holdings[i].as_ref());
            let quantity = if pos.is_some() {
                Some(x.quantity.as_ref().ok_or("请填写数量")?.parse::<i64>()?)
            } else {
                None
            };
            let (fee, carrying) = if x.mode == "投资卖出" {
                let pos = pos.ok_or("仅按数量管理的投资可按成交价卖出")?;
                let sold = quantity.ok_or("请填写卖出数量")?;
                let qty = pos.quantity.parse::<i64>()?;
                if sold <= 0 || sold > qty {
                    return Err("请检查卖出数量".into());
                }
                let fee = x.fee.as_deref().unwrap_or("0").parse::<i64>()?;
                if !(0..=99_999_999_999_999 - n).contains(&fee) {
                    return Err("手续费或成交金额超出范围".into());
                }
                if current.entries.iter().any(|e| {
                    (&e.input.date, &e.input.clock) > (&x.date, &x.clock)
                        && e.lines
                            .iter()
                            .any(|(name, k, _)| name == asset && k == "投资")
                }) {
                    return Err("卖出时间不能早于该持仓最近一次变动".into());
                }
                let i = current
                    .opening
                    .rows
                    .iter()
                    .position(|r| r.name == *asset)
                    .ok_or("投资账户不存在")?;
                let book = current.balances[i].parse::<i64>()?;
                let removed =
                    ((book as i128 * sold as i128 + qty as i128 / 2) / qty as i128) as i64;
                if removed <= 0 {
                    return Err("结转价值不足一分，请先更新估值或调整卖出数量".into());
                }
                (fee, removed)
            } else {
                (0, n)
            };
            tx.execute(
                "INSERT INTO vouchers(entry_date,kind) VALUES (?,'DAILY')",
                [&x.date],
            )?;
            let id = tx.last_insert_rowid();
            tx.execute(
                "INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?)",
                params![
                    id,
                    x.mode,
                    x.note,
                    debit,
                    credit,
                    n,
                    quantity,
                    pos.map(|p| &p.unit),
                    fee
                ],
            )?;
            tx.execute(
                "INSERT INTO postings VALUES (?1,?2,?3),(?1,?4,?5)",
                params![id, debit, n, credit, -carrying],
            )?;
            if carrying != n {
                tx.execute(
                    "INSERT INTO postings VALUES(?,-3,?)",
                    params![id, carrying - n],
                )?;
            }
            Ok(id)
        }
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
            // cents 是实际扣款，内扣与额外扣费只影响编辑时的金额回填。
            let fee = x.fee.as_deref().unwrap_or("0").parse::<i64>()?;
            if !(0..n).contains(&fee) {
                return Err("手续费不能为负，且实际到账必须大于零".into());
            }
            if fee == 0 {
                return root(&[(b, n), (a, -n)]);
            }
            let label = if x.fee_included {
                "转账手续费（内扣）"
            } else {
                "转账手续费"
            };
            post(
                tx,
                &x.date,
                &x.mode,
                &x.note,
                None,
                label,
                &[
                    (b, n - fee),
                    (category("转账手续费", "支出")?, fee),
                    (a, -n),
                ],
            )
        }
        _ => Err("交易类型错误".into()),
    }
}

pub fn stamp(
    tx: &Connection,
    id: i64,
    clock: &str,
    sort_id: i64,
    refund: Option<i64>,
) -> Result<()> {
    if !clock.is_empty()
        && !chrono::NaiveTime::parse_from_str(clock, "%H:%M")
            .is_ok_and(|t| t.format("%H:%M").to_string() == clock)
    {
        return Err("时间格式应为 HH:MM".into());
    }
    tx.execute(
        "INSERT INTO event_details VALUES(?,?,?,?)",
        params![id, clock, if sort_id == 0 { id } else { sort_id }, refund],
    )?;
    Ok(())
}

pub fn reverse(
    tx: &Connection,
    current: &State,
    old: i64,
    manual: bool,
) -> Result<(i64, String, i64)> {
    let e = current
        .entries
        .iter()
        .find(|e| e.id == old)
        .ok_or("流水已撤销")?;
    if current
        .entries
        .iter()
        .any(|v| v.input.refund_of == Some(old))
    {
        return Err("请先撤销关联退款".into());
    }
    if manual && e.input.mode != "高级凭证" {
        return Err("请使用普通流水编辑".into());
    }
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
        tx.execute(
            "INSERT INTO postings SELECT ?,account_id,-cents FROM postings WHERE voucher_id=?",
            params![rev, entry.id],
        )?;
    }

    tx.execute("UPDATE reconciliations SET checked=coalesce((SELECT json_group_array(value) FROM json_each(checked) WHERE value<>?),'[]') WHERE account_id IN (SELECT account_id FROM postings WHERE voucher_id=?)",params![old,old])?;
    Ok((id, serde_json::to_string(e)?, e.sort_id))
}

#[derive(Serialize)]
struct Check {
    checked: Vec<i64>,
    completed: Option<String>,
    balance: Option<String>,
}

#[tauri::command]
pub fn reconcile(
    db: tauri::State<crate::Db>,
    revision: i64,
    account: String,
    checked: Vec<i64>,
    actual: Option<String>,
) -> std::result::Result<State, String> {
    let mut conn = db.lock()?;
    reconcile_account(&mut conn, revision, &account, checked, actual).map_err(|e| e.to_string())
}

fn reconcile_account(
    db: &mut Connection,
    revision: i64,
    account: &str,
    mut checked: Vec<i64>,
    actual: Option<String>,
) -> Result<State> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let state = snapshot(&tx)?;
    if state.revision != revision {
        return Err("账本已更新，请重新打开".into());
    }
    let index = state
        .opening
        .rows
        .iter()
        .position(|a| a.name == account)
        .ok_or("账户不存在")?;
    let kind = &state.opening.rows[index].kind;
    let ids: std::collections::HashSet<_> = state
        .entries
        .iter()
        .filter(|e| {
            e.parent.is_none()
                && e.lines
                    .iter()
                    .any(|(name, k, _)| name == account && k == kind)
        })
        .map(|e| e.id)
        .collect();
    checked.sort_unstable();
    checked.dedup();
    if checked.iter().any(|i| !ids.contains(i)) {
        return Err("核对记录与账户不符".into());
    }
    let account_id: i64 = tx.query_row(
        "SELECT id FROM accounts WHERE name=? AND kind=?",
        params![account, kind],
        |r| r.get(0),
    )?;
    tx.execute("INSERT INTO reconciliations(account_id,checked) VALUES(?,?) ON CONFLICT(account_id) DO UPDATE SET checked=excluded.checked",params![account_id,serde_json::to_string(&checked)?])?;
    if let Some(text) = actual {
        let value = text.parse::<i64>()?;
        if value.to_string() != state.balances[index] || ids.len() != checked.len() {
            return Err("请核对全部流水并确认余额一致".into());
        }
        tx.execute("UPDATE reconciliations SET completed=datetime('now','localtime'),balance=? WHERE account_id=?",params![value,account_id])?;
        tx.execute(
            "INSERT INTO audit_logs(action,voucher_id,snapshot) VALUES('账户对账',?,?)",
            params![revision, account],
        )?;
    }
    let result = snapshot(&tx)?;
    tx.commit()?;
    Ok(result)
}
