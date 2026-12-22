use super::*;
use crate::{manage, position::Position};
fn setup(name: &str) -> Result<Connection> {
    let mut db = Connection::open_in_memory()?;
    daily::init(&mut db, Path::new("."))?;
    budget::init(&db)?;
    ledger::save(
        &mut db,
        ledger::Book {
            date: "2024-01-01".into(),
            revision: 0,
            rows: vec![
                ledger::Account {
                    name: name.into(),
                    kind: "银行".into(),
                    cents: "100000".into(),
                    profile: None,
                    position: None,
                },
                ledger::Account {
                    name: "黄金".into(),
                    kind: "投资".into(),
                    cents: "80000".into(),
                    profile: None,
                    position: Some(Position {
                        unit: "克".into(),
                        quantity: "1000000".into(),
                        cost: None,
                    }),
                },
            ],
        },
    )?;
    let input = serde_json::from_value(
        serde_json::json!({"date":"2024-01-02","mode":"投资买入","account":name,"target":"黄金","quantity":"250000","cents":"20000","note":"加仓"}),
    )?;
    let rev = daily::snapshot(&db)?.revision;
    daily::change(&mut db, rev, Some(input), None)?;
    budget::apply(
        &mut db,
        "2024-01",
        Some(BTreeMap::from([("餐饮".to_owned(), "60000".to_owned())])),
    )?;
    let rev = daily::snapshot(&db)?.revision;
    let state = manage::close(&mut db, "2024-01", rev)?;
    let mut book = state.opening;
    book.rows[1].profile = Some(ledger::Profile {
        category: "贵金属".into(),
        liquid: true,
        earning: false,
        upkeep: false,
        depreciating: false,
        personal: false,
        portfolio: None,
    });
    let saved = ledger::save(&mut db, book)?;
    assert_eq!(saved.rows[1].profile.as_ref().unwrap().category, "贵金属");
    assert_eq!(daily::snapshot(&db)?.revision, rev);
    Ok(db)
}

fn rows(db: &Connection) -> Result<serde_json::Value> {
    Ok(serde_json::to_value(collect(db, prefs())?.tables)?)
}

fn prefs() -> Preferences {
    Preferences {
        theme: "#2363ad".into(),
        guide: true,
        order: 1,
    }
}

#[test]
fn legacy_transfer_without_profiles() -> Result<()> {
    let db = setup("活期")?;
    let mut old = collect(&db, prefs())?;
    old.version = "0.8.0".into();
    old.tables.remove("physical_events");
    old.tables.remove("finance_plan");
    old.tables.remove("movements");
    old.tables.remove("asset_profiles");
    old.tables.remove("event_details");
    old.tables.remove("reconciliations");
    let rebuilt = rebuild(&mut old)?;
    let state = daily::snapshot(&rebuilt)?;
    assert_eq!(state.closed, "2024-01");
    assert!(state.opening.rows[1].profile.is_none());
    Ok(())
}

#[test]
fn roundtrip_and_rollback() -> Result<()> {
    let dir = std::env::temp_dir().join(format!(
        "yunque-transfer-{}",
        chrono::Local::now().timestamp_micros()
    ));
    let old = setup("原账户")?;
    let mut new = setup("本机账户")?;
    let before = rows(&new)?;
    let pass = "迁移测试-123456";
    let bytes = std::fs::read(write_archive(&dir, "测试", &old, prefs(), pass)?)?;
    let mut damaged = bytes.clone();
    *damaged.last_mut().unwrap() ^= 1;
    assert!(decrypt(&mut damaged, pass).is_err());
    assert!(decrypt(&mut bytes.clone(), "wrong-password").is_err());
    let preview = restore(&mut new, &dir, bytes.clone(), pass, prefs(), None)?;
    assert_eq!(preview.transactions, 1);
    assert_eq!(preview.accounts, 2);
    assert_eq!(rows(&new)?, before);
    let info = restore(&mut new, &dir, bytes, pass, prefs(), Some(preview.token))?;
    assert_eq!(rows(&new)?, rows(&old)?);
    assert_eq!(info.settings.theme, "#2363ad");
    let mut backup = std::fs::read(info.backup.unwrap())?;
    assert_eq!(rows(&rebuild(&mut decrypt(&mut backup, pass)?)?)?, before);
    std::fs::remove_dir_all(dir)?;
    Ok(())
}

#[test]
fn reorder_closed_accounts_and_transfer() -> Result<()> {
    let mut db = setup("活期")?;
    let before = daily::snapshot(&db)?;
    let mut book = ledger::read(&db)?.unwrap();
    book.rows.swap(0, 1);
    let saved = ledger::save(&mut db, book)?;
    assert_eq!(saved.revision, before.opening.revision);
    let restored = rebuild(&mut collect(&db, prefs())?)?;
    let after = daily::snapshot(&restored)?;
    assert_eq!(after.revision, before.revision);
    assert_eq!(after.closed, before.closed);
    assert_eq!(after.opening.rows[0].name, "黄金");
    assert_eq!(
        after.opening.rows[0].profile.as_ref().unwrap().category,
        "贵金属"
    );
    let before = serde_json::to_value(before)?;
    let after = serde_json::to_value(after)?;
    assert_eq!(after["holdings"][0], before["holdings"][1]);
    assert_eq!(after["balances"][0], before["balances"][1]);
    assert_eq!(after["balances"][1], before["balances"][0]);
    let mut changed = saved;
    changed.rows.swap(0, 1);
    changed.rows[0].cents = "123".into();
    assert!(ledger::save(&mut db, changed).is_err());
    assert_eq!(ledger::read(&db)?.unwrap().rows[0].name, "黄金");
    Ok(())
}

#[test]
fn portfolio_visibility_survives_transfer_without_changing_positions() -> Result<()> {
    let mut db = setup("活期")?;
    let mut legacy = collect(&db, prefs())?;
    legacy.tables.get_mut("asset_profiles").unwrap()[0].pop();
    let old = rebuild(&mut legacy)?;
    let mut book = ledger::read(&old)?.unwrap();
    let profile = book.rows[1].profile.as_mut().unwrap();
    assert_eq!(profile.portfolio, None);
    profile.portfolio = Some(false);
    let before = serde_json::to_value(daily::snapshot(&db)?)?;
    ledger::save(&mut db, book)?;
    let restored = rebuild(&mut collect(&db, prefs())?)?;
    let after = serde_json::to_value(daily::snapshot(&restored)?)?;
    assert_eq!(after["opening"]["rows"][1]["profile"]["portfolio"], false);
    for field in ["holdings", "balances", "revision", "closed", "entries"] {
        assert_eq!(after[field], before[field]);
    }
    Ok(())
}

#[test]
fn plan_survives_transfer() -> Result<()> {
    let db = setup("储备")?;
    db.execute(
        "INSERT INTO finance_plan VALUES(1,3,?)",
        [r#"{"targets":{"2026":"12345"}}"#],
    )?;
    let mut a = collect(&db, prefs())?;
    let rebuilt = rebuild(&mut a)?;
    assert_eq!(rows(&db)?, rows(&rebuilt)?);
    Ok(())
}

#[test]
fn physical_events_roundtrip() -> Result<()> {
    let mut db = setup("活期")?;
    let mut rev = daily::snapshot(&db)?.revision;
    for input in [
        serde_json::json!({"date":"2024-02-01","mode":"资产购置","target":"自行车","account":"活期","cents":"20000","note":"","new_investment":{"category":"交通工具"}}),
        serde_json::json!({"date":"2024-02-12","mode":"资产出售","target":"自行车","account":"活期","cents":"18000","fee":"300","note":"卖出"}),
    ] {
        rev = daily::change(&mut db, rev, Some(serde_json::from_value(input)?), None)?.revision;
    }
    let mut archive = collect(&db, prefs())?;
    let restored = rebuild(&mut archive)?;
    assert_eq!(rows(&db)?, rows(&restored)?);
    let state = serde_json::to_value(daily::snapshot(&restored)?)?;
    assert_eq!(state["entries"][0]["fee"], "300");
    assert_eq!(state["balances"][2], "0");
    Ok(())
}
