use crate::ledger::{Account, Result};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

// 数量单位为百万分之一，成本单位为分。IPC 使用字符串，避免 JS 精度损失。
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
pub struct Position {
    pub unit: String,
    pub quantity: String,
    pub cost: Option<String>,
}

pub fn load(db: &Connection, revision: i64, rows: &mut [Account]) -> Result<()> {
    let mut stmt=db.prepare("SELECT a.name,p.unit,p.quantity,p.cost FROM opening_positions p JOIN accounts a ON a.id=p.account_id WHERE p.voucher_id=?")?;
    let mut records = stmt.query([revision])?;
    while let Some(r) = records.next()? {
        let name: String = r.get(0)?;
        let row = rows
            .iter_mut()
            .find(|a| a.name == name)
            .ok_or("持仓账户不存在")?;
        row.position = Some(Position {
            unit: r.get(1)?,
            quantity: r.get::<_, i64>(2)?.to_string(),
            cost: r.get::<_, Option<i64>>(3)?.map(|c| c.to_string()),
        });
    }
    Ok(())
}

impl Position {
    pub fn save(&self, db: &Connection, v: i64, a: i64, kind: &str, value: i64) -> Result<()> {
        let qty = self.quantity.parse::<i64>()?;
        let cost = self.cost.as_deref().map(str::parse::<i64>).transpose()?;
        if !matches!(kind, "投资" | "实物资产")
            || !matches!(
                self.unit.as_str(),
                "克" | "股" | "份" | "枚" | "件" | "盎司"
            )
            || qty < 0
            || cost.is_some_and(|c| !(0..=99_999_999_999_999).contains(&c))
            || (qty == 0 && (cost.unwrap_or(0) != 0 || value != 0))
        {
            return Err("请检查持仓单位、数量和成本；零持仓的成本和市值须为零".into());
        }
        db.execute(
            "INSERT INTO opening_positions VALUES (?,?,?,?,?)",
            params![v, a, self.unit, qty, cost],
        )?;
        Ok(())
    }

    pub fn apply(
        &mut self,
        mode: &str,
        trade: Option<&(String, String)>,
        before: i64,
        delta: i64,
    ) -> Result<()> {
        let qty = self.quantity.parse::<i64>()?;
        let cost = self.cost.as_deref().map(str::parse::<i64>).transpose()?;
        if mode == "资产估值" && qty > 0 {
            return Ok(());
        }
        if !matches!(
            mode,
            "投资买入"
                | "投资赎回"
                | "非现金赠与"
                | "投资卖出"
                | "资产购置"
                | "资产出售"
                | "资产报废"
                | "资产赠出"
        ) {
            return Err("持仓账户请使用投资买入、投资赎回或有持仓时的资产估值".into());
        }
        let (amount, unit) = trade
            .ok_or("此账户已有未记录数量的交易，不能直接启用期初持仓。请为新持仓单独建账。")?;
        if unit != &self.unit {
            return Err("交易单位与持仓单位不一致".into());
        }
        let n = amount.parse::<i64>()?;
        if n <= 0 {
            return Err("交易数量必须大于零".into());
        }
        let (remaining, basis) = if matches!(mode, "投资买入" | "非现金赠与" | "资产购置")
        {
            (
                qty.checked_add(n).ok_or("持仓数量超限")?,
                if mode == "非现金赠与" {
                    None
                } else if qty == 0 {
                    Some(delta)
                } else {
                    cost.map(|c| c.checked_add(delta).ok_or("成本超限"))
                        .transpose()?
                },
            )
        } else {
            if n > qty {
                return Err("赎回数量超过持仓".into());
            }
            // 按账面市值等比例转出，平均成本法结转成本。清仓时带走全部尾差。
            let portion =
                |value: i64| ((value as i128 * n as i128 + qty as i128 / 2) / qty as i128) as i64;
            if portion(before) != -delta {
                return Err("赎回金额与持仓市值不匹配，请先按成交价估值或检查后续赎回".into());
            }
            (
                qty - n,
                if n == qty {
                    Some(0)
                } else {
                    cost.map(|c| c - portion(c))
                },
            )
        };
        self.quantity = remaining.to_string();
        self.cost = basis.map(|c| c.to_string());
        Ok(())
    }
}
