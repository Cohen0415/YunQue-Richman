use super::{Input, Result, State};
use rusqlite::{params, Connection};

pub(super) fn is_event(mode: &str) -> bool {
    matches!(mode, "资产购置" | "资产出售" | "资产报废" | "资产赠出")
}

pub(super) fn record(tx: &Connection, s: &State, x: &Input, n: i64) -> Result<i64> {
    let buy = x.mode == "资产购置";
    let sell = x.mode == "资产出售";
    let lookup = |name: &str, kinds: &[&str]| -> Result<(usize, i64)> {
        let i = s
            .opening
            .rows
            .iter()
            .position(|a| a.name == name && kinds.contains(&a.kind.as_str()))
            .ok_or("请选择有效的资产和相关账户")?;
        let id = tx.query_row(
            "SELECT id FROM accounts WHERE name=? AND kind=?",
            params![name, s.opening.rows[i].kind],
            |r| r.get(0),
        )?;
        Ok((i, id))
    };
    let (i, asset) = lookup(&x.target, &["实物资产"])?;
    let wallet = if buy || sell {
        Some(lookup(&x.account, &["银行", "现金", "电子钱包"])?.1)
    } else {
        None
    };
    let fee = x.fee.as_deref().unwrap_or("0").parse::<i64>()?;
    if !(1..=99_999_999_999_999).contains(&n)
        || fee < 0
        || fee >= n
        || (!sell && (fee != 0 || x.loan.is_some()))
        || x.note.chars().count() > 200
    {
        return Err("请检查交易金额、手续费与备注".into());
    }
    let (loan, principal) = if let Some(name) = &x.loan {
        let (j, id) = lookup(name, &["车贷"])?;
        let principal = s.balances[j].parse::<i64>()?;
        if principal <= 0 {
            return Err("该车贷无待还本金".into());
        }
        (Some(id), principal)
    } else {
        (None, 0)
    };
    if s.entries.iter().any(|e| {
        (&e.input.date, &e.input.clock) > (&x.date, &x.clock)
            && e.lines.iter().any(|(name, k, _)| {
                (name == &x.target && k == "实物资产")
                    || (k == "车贷" && x.loan.as_ref() == Some(name))
            })
    }) {
        return Err("交易时间不能早于该资产或关联贷款的最近变动".into());
    }
    let book = s.balances[i].parse::<i64>()?;
    let mut carrying = book;
    let (quantity, unit) = if let Some(p) = &s.holdings[i] {
        let qty = p.quantity.parse::<i64>()?;
        let count = x
            .quantity
            .as_ref()
            .ok_or("请填写交易数量")?
            .parse::<i64>()?;
        if count <= 0 || (!buy && count > qty) {
            return Err("请检查资产数量".into());
        }
        if !buy {
            carrying = ((book as i128 * count as i128 + qty as i128 / 2) / qty as i128) as i64;
            if carrying == book && count < qty {
                return Err("剩余价值不足一分，请调整处置数量".into());
            }
        }
        (Some(count), Some(&p.unit))
    } else {
        if x.quantity.is_some() {
            return Err("该资产未启用数量管理".into());
        }
        (None, None)
    };
    if !buy && (carrying <= 0 || (!sell && n != carrying)) {
        return Err("请核对处置前账面价值".into());
    }
    let net = if sell { n - fee } else { 0 };
    let adjustment = if buy { 0 } else { carrying - net };
    tx.execute(
        "INSERT INTO vouchers(entry_date,kind) VALUES (?,'DAILY')",
        [&x.date],
    )?;
    let id = tx.last_insert_rowid();
    tx.execute(
        "INSERT INTO physical_events VALUES(?,?,?,?,?,?,?,?,?,?)",
        params![id, x.mode, x.note, asset, wallet, n, fee, quantity, unit, loan],
    )?;
    let post = |account: i64, amount: i64| -> Result<()> {
        if amount != 0 {
            tx.execute(
                "INSERT INTO postings VALUES(?,?,?)",
                params![id, account, amount],
            )?;
        }
        Ok(())
    };
    post(asset, if buy { n } else { -carrying })?;
    if let Some(a) = wallet {
        post(a, if buy { -n } else { net - principal })?;
    }
    if let Some(a) = loan {
        post(a, principal)?;
    }
    if adjustment != 0 {
        tx.execute(
            "INSERT OR IGNORE INTO accounts(name,kind) VALUES('实物资产处置','净资产')",
            [],
        )?;
        let account = tx.query_row(
            "SELECT id FROM accounts WHERE name='实物资产处置' AND kind='净资产'",
            [],
            |r| r.get(0),
        )?;
        post(account, adjustment)?;
    }
    Ok(id)
}
