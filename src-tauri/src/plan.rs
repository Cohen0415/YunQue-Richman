use crate::{daily, ledger::Result, Db};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Serialize, Deserialize)]
struct Term {
    kind: String,
    name: String,
    month: String,
    scope: String,
    amount: String,
    reserve: bool,
}
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Plan {
    revision: i64,
    terms: Vec<Term>,
    reviews: BTreeMap<String, String>,
    targets: BTreeMap<String, String>,
    muted: bool,
    essential: Vec<String>,
}

fn amount(s: &str) -> bool {
    s.parse::<u64>().is_ok_and(|n| n <= 99_999_999_999_999)
}

fn validate(plan: &Plan) -> Result<()> {
    if plan.terms.iter().any(|t| {
        !matches!(t.scope.as_str(), "current" | "long" | "split" | "unknown")
            || t.name.chars().count() > 40
            || !amount(&t.amount)
            || chrono::NaiveDate::parse_from_str(&format!("{}-01", t.month), "%Y-%m-%d").is_err()
            || (t.reserve && !matches!(t.kind.as_str(), "现金" | "银行" | "电子钱包"))
    }) || plan.targets.values().any(|v| !amount(v))
    {
        return Err("请检查期限和目标金额".into());
    }
    Ok(())
}

pub fn read(db: &Connection) -> Result<Plan> {
    let row = db
        .query_row(
            "SELECT revision,body FROM finance_plan WHERE id=1",
            [],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()?;
    let Some((revision, body)) = row else {
        return Ok(Plan::default());
    };
    let mut plan: Plan = serde_json::from_str(&body)?;
    plan.revision = revision;
    validate(&plan)?;
    Ok(plan)
}

fn save(db: &mut Connection, mut plan: Plan, revision: i64) -> Result<Plan> {
    let tx = db.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    if daily::snapshot(&tx)?.revision != revision || read(&tx)?.revision != plan.revision {
        return Err("账本已更新，请重新打开".into());
    }
    validate(&plan)?;
    plan.revision = plan.revision.checked_add(1).ok_or("版本超限")?;
    tx.execute(
        "INSERT OR REPLACE INTO finance_plan VALUES(1,?,?)",
        params![plan.revision, serde_json::to_string(&plan)?],
    )?;
    tx.execute(
        "INSERT INTO audit_logs(action,voucher_id,snapshot) VALUES('财务管理设置',?,?)",
        params![revision, plan.revision.to_string()],
    )?;
    tx.commit()?;
    Ok(plan)
}

#[tauri::command]
pub fn save_plan(
    db: tauri::State<Db>,
    plan: Plan,
    revision: i64,
) -> std::result::Result<Plan, String> {
    let mut conn = db.lock()?;
    save(&mut conn, plan, revision).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn save_is_versioned_and_does_not_touch_postings() -> Result<()> {
        let mut db = Connection::open_in_memory()?;
        daily::init(&mut db, std::path::Path::new("."))?;
        let book = serde_json::from_value(
            serde_json::json!({"date":"2024-01-01","revision":0,"rows":[{"name":"卡","kind":"银行","cents":"300000"}]}),
        )?;
        let rev = crate::ledger::save(&mut db, book)?.revision;
        let old = serde_json::to_value(daily::snapshot(&db)?)?;
        let plan = serde_json::from_value(
            serde_json::json!({"terms":[{"name":"卡","kind":"银行","scope":"current","month":"2024-02","amount":"0","reserve":true}],"targets":{"2024净资产":"500000"},"reviews":{"月度2024-01":"2024-02-01"}}),
        )?;
        save(&mut db, plan, rev)?;
        assert!(save(&mut db, Plan::default(), rev).is_err());
        let after = serde_json::to_value(daily::snapshot(&db)?)?;
        assert_eq!(old["balances"], after["balances"]);
        assert_eq!(after["plan"]["terms"][0]["reserve"], true);
        assert_eq!(after["plan"]["targets"]["2024净资产"], "500000");
        Ok(())
    }
}
