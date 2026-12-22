use super::*;
use ledger::Account;
fn setup() -> Result<Connection> {
    let mut db = Connection::open_in_memory()?;
    db.execute_batch(ledger::SCHEMA)?;
    let rows = [("银行", "10000"), ("现金", "0"), ("信用卡", "1000")]
        .into_iter()
        .map(|(k, c)| Account {
            profile: None,
            position: None,
            name: k.into(),
            kind: k.into(),
            cents: c.into(),
        })
        .collect();
    ledger::save(
        &mut db,
        Book {
            date: "2024-01-01".into(),
            revision: 0,
            rows,
        },
    )?;
    let dir = std::env::temp_dir().join(format!(
        "yunque-test-{}-{:?}-{}",
        std::process::id(),
        std::thread::current().id(),
        chrono::Utc::now().timestamp_nanos_opt().unwrap()
    ));
    std::fs::create_dir(&dir)?;
    init(&mut db, &dir)?;
    let file = std::fs::read_dir(&dir)?.next().unwrap()?.path();
    let original = Connection::open(&file)?;
    assert_eq!(ledger::read(&original)?.unwrap().rows.len(), 3);
    drop(original);
    std::fs::remove_file(file)?;
    std::fs::remove_dir(dir)?;
    Ok(db)
}

fn add(
    db: &mut Connection,
    mode: &str,
    account: &str,
    target: &str,
    cents: &str,
    date: &str,
) -> Result<State> {
    let rev = snapshot(db)?.revision;
    change(
        db,
        rev,
        Some(Input {
            fee: None,
            fee_included: false,
            loan: None,
            new_investment: None,
            clock: String::new(),
            refund_of: None,
            quantity: None,
            date: date.into(),
            mode: mode.into(),
            account: account.into(),
            target: target.into(),
            cents: cents.into(),
            note: String::new(),
            interest: "0".into(),
            months: 0,
            occurrence: String::new(),
        }),
        None,
    )
}

#[test]
fn migration_and_credit() -> Result<()> {
    let mut db = setup()?;
    let first = add(&mut db, "支出", "信用卡", "餐饮", "3000", "2024-12-01")?;
    add(&mut db, "支出", "信用卡", "交通", "2000", "2024-12-03")?;
    let s = add(
        &mut db,
        "信用卡还款",
        "银行",
        "信用卡",
        "4500",
        "2025-01-02",
    )?;
    assert_eq!(s.balances, ["5500", "0", "1500", "0", "0"]);
    assert_eq!(s.entries[0].allocation[2], ("交通".into(), "500".into()));
    assert!(change(&mut db, s.revision, None, Some(first.revision)).is_err());
    assert!(add(
        &mut db,
        "信用卡还款",
        "银行",
        "信用卡",
        "1501",
        "2025-01-03"
    )
    .is_err());
    let back = change(&mut db, s.revision, None, Some(s.revision))?;
    assert_eq!(back.balances, ["10000", "0", "6000", "0", "0"]);
    Ok(())
}

#[test]
fn transfer_and_guard() -> Result<()> {
    let mut db = setup()?;
    let date = "2024-02-29";
    add(&mut db, "收入", "银行", "工资", "125", "2024-02-28")?;
    add(&mut db, "转账", "银行", "现金", "300", date)?;
    let s = add(&mut db, "支出", "现金", "餐饮", "120", date)?;
    assert_eq!(s.balances, ["9825", "180", "1000", "0", "0"]);
    assert!(add(&mut db, "转账", "现金", "现金", "1", date).is_err());
    let mut opening = s.opening;
    opening.rows.remove(0);
    assert!(ledger::save(&mut db, opening).is_err());
    assert_eq!(snapshot(&db)?.balances, s.balances);
    Ok(())
}

#[test]
fn joint_scenario_and_close() -> Result<()> {
    let mut db = setup()?;
    let mut b = ledger::read(&db)?.unwrap();
    b.rows[0].cents = "2000000".into();
    b.rows[2].cents = "0".into();
    b.rows.push(Account {
        profile: None,
        position: None,
        name: "房贷".into(),
        kind: "房贷".into(),
        cents: "10000000".into(),
    });
    ledger::save(&mut db, b)?;
    add(&mut db, "支出", "信用卡", "餐饮", "300000", "2024-12-10")?;
    add(
        &mut db,
        "信用卡还款",
        "银行",
        "信用卡",
        "300000",
        "2025-01-06",
    )?;
    for (mode, target, cents) in [
        ("预付分摊", "保险", "1200000"),
        ("跨期收入", "工资", "800000"),
        ("偿还贷款", "房贷", "500000"),
    ] {
        let rev = snapshot(&db)?.revision;
        change(
            &mut db,
            rev,
            Some(Input {
                fee: None,
                fee_included: false,
                loan: None,
                new_investment: None,
                clock: String::new(),
                refund_of: None,
                quantity: None,
                mode: mode.into(),
                account: "银行".into(),
                target: target.into(),
                cents: cents.into(),
                date: "2025-01-05".into(),
                interest: "180000".into(),
                months: 12,
                occurrence: "2024-12-31".into(),
                note: String::new(),
            }),
            None,
        )?;
    }
    let s = snapshot(&db)?;
    assert_eq!(s.balances, ["800000", "0", "0", "9680000", "0", "0"]);
    let expense:i64=db.query_row("SELECT sum(p.cents) FROM postings p JOIN accounts a ON a.id=p.account_id JOIN vouchers v ON v.id=p.voucher_id WHERE a.kind='支出' AND v.entry_date LIKE '2025-01-%'",[],|r|r.get(0))?;
    assert_eq!(expense, 280000);
    if let Ok(path) = std::env::var("YUNQUE_TEST_FIXTURE") {
        std::fs::write(path, serde_json::to_vec(&s)?)?;
    }
    crate::manage::close(&mut db, "2024-12", s.revision)?;
    assert!(add(&mut db, "支出", "现金", "餐饮", "1", "2024-12-01").is_err());
    let salary = s
        .entries
        .iter()
        .find(|e| e.input.mode == "跨期收入")
        .unwrap()
        .id;
    assert!(change(&mut db, s.revision, None, Some(salary)).is_err());
    crate::manage::close(&mut db, "", s.revision)?;
    let after = change(&mut db, s.revision, None, Some(salary))?;
    assert_eq!(after.balances[0], "0");
    Ok(())
}

#[test]
fn backup_restore_and_rounding() -> Result<()> {
    let mut db = setup()?;
    let rev = snapshot(&db)?.revision;
    let s = change(
        &mut db,
        rev,
        Some(Input {
            fee: None,
            fee_included: false,
            loan: None,
            new_investment: None,
            clock: String::new(),
            refund_of: None,
            quantity: None,
            mode: "预付分摊".into(),
            account: "银行".into(),
            target: "保险".into(),
            cents: "100".into(),
            date: "2024-12-31".into(),
            interest: "0".into(),
            months: 3,
            occurrence: String::new(),
            note: String::new(),
        }),
        None,
    )?;
    assert_eq!(s.entries[0].input.cents, "34");
    let dir = std::env::temp_dir().join(format!(
        "yunque-restore-{}",
        chrono::Utc::now().timestamp_micros()
    ));
    let files = crate::manage::backup(&mut db, &dir, "create")?;
    add(&mut db, "支出", "现金", "餐饮", "20", "2025-01-01")?;
    let files2 = crate::manage::backup(&mut db, &dir, &files[1])?;
    assert_eq!(files2.len(), 3);
    assert_eq!(snapshot(&db)?.balances, s.balances);
    for f in &files2[1..] {
        std::fs::remove_file(dir.join(f))?;
    }
    std::fs::remove_dir(dir)?;
    Ok(())
}

#[test]
fn v2_history_and_investments() -> Result<()> {
    let mut db = Connection::open_in_memory()?;
    db.execute_batch(ledger::SCHEMA)?;
    let rows = [("银行", "10000"), ("投资", "500")]
        .into_iter()
        .map(|(k, c)| Account {
            profile: None,
            position: None,
            name: k.into(),
            kind: k.into(),
            cents: c.into(),
        })
        .collect();
    ledger::save(
        &mut db,
        Book {
            date: "2024-01-01".into(),
            revision: 0,
            rows,
        },
    )?;
    db.execute_batch("PRAGMA foreign_keys=OFF;")?;
    db.execute_batch(include_str!("../../migrations/002.sql"))?;
    db.execute_batch(
        "INSERT INTO accounts(name,kind) VALUES ('餐饮','支出');
 INSERT INTO vouchers(entry_date,kind) VALUES ('2024-01-02','DAILY');
 INSERT INTO postings VALUES(2,3,50),(2,1,-50);
 INSERT INTO transactions VALUES(2,'支出','早餐');",
    )?;
    let dir = std::env::temp_dir().join(format!(
        "yunque-v2-{}",
        chrono::Utc::now().timestamp_micros()
    ));
    std::fs::create_dir(&dir)?;
    init(&mut db, &dir)?;
    let s = snapshot(&db)?;
    assert_eq!(s.balances[0], "9950");
    assert_eq!(s.entries[0].input.note, "早餐");
    let date = "2024-01-03";
    add(&mut db, "投资买入", "银行", "投资", "1000", date)?;
    assert!(add(&mut db, "投资赎回", "银行", "投资", "1501", date).is_err());
    let end = add(&mut db, "投资赎回", "银行", "投资", "1500", date)?;
    assert_eq!(end.balances[0], "10450");
    let file = std::fs::read_dir(&dir)?.next().unwrap()?.path();
    std::fs::remove_file(file)?;
    std::fs::remove_dir(dir)?;
    Ok(())
}

#[test]
fn monthly_limits_are_atomic_and_obey_closure() -> Result<()> {
    let mut db = setup()?;
    let m = "2024-02";
    let v = std::collections::BTreeMap::from([("餐饮".into(), "10001".into())]);
    crate::budget::apply(&mut db, m, Some(v.clone()))?;
    let bad = std::collections::BTreeMap::from([("交通".into(), "0".into())]);
    assert!(crate::budget::apply(&mut db, m, Some(bad)).is_err());
    assert_eq!(crate::budget::apply(&mut db, m, None)?, v);
    assert!(crate::budget::apply(&mut db, "2024-03", None)?.is_empty());
    let rev = snapshot(&db)?.revision;
    crate::manage::close(&mut db, m, rev)?;
    assert!(crate::budget::apply(&mut db, m, Some(Default::default())).is_err());
    assert_eq!(crate::budget::apply(&mut db, m, None)?, v);
    Ok(())
}

#[test]
fn value_changes_and_reversal() -> Result<()> {
    let mut db = setup()?;
    let mut book = ledger::read(&db)?.unwrap();
    book.rows.push(Account {
        profile: None,
        position: None,
        name: "车辆".into(),
        kind: "实物资产".into(),
        cents: "100000".into(),
    });
    ledger::save(&mut db, book)?;
    let a = add(
        &mut db,
        "资产估值",
        "车辆",
        "估值变动",
        "80000",
        "2025-01-01",
    )?;
    assert_eq!(a.balances[3], "80000");
    let b = add(
        &mut db,
        "资产估值",
        "车辆",
        "估值变动",
        "99000",
        "2025-01-02",
    )?;
    assert_eq!(b.balances[3], "99000");
    assert!(change(&mut db, b.revision, None, Some(a.revision)).is_err());
    let c = change(&mut db, b.revision, None, Some(b.revision))?;
    assert_eq!(c.balances[3], "80000");
    Ok(())
}

#[test]
fn position_cost_and_reversal() -> Result<()> {
    let mut db = setup()?;
    let mut b = ledger::read(&db)?.unwrap();
    b.rows.push(Account {
        name: "黄金".into(),
        kind: "投资".into(),
        cents: "837000".into(),
        profile: None,
        position: Some(crate::position::Position {
            unit: "克".into(),
            quantity: "10000000".into(),
            cost: Some("700000".into()),
        }),
    });
    ledger::save(&mut db, b)?;
    let trade = |db: &mut Connection, mode: &str, quantity: &str, cents: &str| -> Result<State> {
        let x = serde_json::from_value(
            serde_json::json!({"date":"2025-02-01","mode":mode,"account":"银行","target":"黄金","quantity":quantity,"cents":cents,"note":""}),
        )?;
        let rev = snapshot(db)?.revision;
        change(db, rev, Some(x), None)
    };
    trade(&mut db, "投资买入", "500000", "40000")?;
    let s = add(
        &mut db,
        "资产估值",
        "黄金",
        "估值变动",
        "945000",
        "2025-02-01",
    )?;
    assert_eq!(
        s.holdings[3].as_ref().unwrap().cost.as_deref(),
        Some("740000")
    );
    assert!(trade(&mut db, "投资赎回", "11000000", "945000").is_err());
    assert!(trade(&mut db, "投资赎回", "3500000", "300000").is_err());
    let s = trade(&mut db, "投资赎回", "3500000", "315000")?;
    let p = s.holdings[3].as_ref().unwrap();
    assert_eq!(
        (&p.quantity[..], p.cost.as_deref().unwrap()),
        ("7000000", "493333")
    );
    assert_eq!(s.balances[3], "630000");
    let full = trade(&mut db, "投资赎回", "7000000", "630000")?;
    assert_eq!(
        full.holdings[3].as_ref().unwrap().cost.as_deref(),
        Some("0")
    );
    let undo = change(&mut db, full.revision, None, Some(full.revision))?;
    assert_eq!(undo.balances, s.balances);
    assert_eq!(
        undo.holdings[3].as_ref().unwrap().cost.as_deref(),
        Some("493333")
    );
    // 清除期初成本后重新回放加仓、估值及部分赎回，不应凭空产生收益。
    let mut book = undo.opening;
    book.rows[3].position.as_mut().unwrap().cost = None;
    ledger::save(&mut db, book)?;
    let unknown = snapshot(&db)?;
    assert_eq!(unknown.balances, s.balances);
    assert_eq!(unknown.holdings[3].as_ref().unwrap().cost, None);
    trade(&mut db, "投资赎回", "7000000", "630000")?;
    let fresh = trade(&mut db, "投资买入", "1000000", "92000")?;
    assert_eq!(
        fresh.holdings[3].as_ref().unwrap().cost.as_deref(),
        Some("92000")
    );
    Ok(())
}

#[test]
fn split_posting() -> Result<()> {
    let mut db = setup()?;
    let rev = snapshot(&db)?.revision;
    let input = |amount: &str| {
        serde_json::from_value(serde_json::json!({"date":"2024-03-02","note":"超市","activity":"日常","lines":[["餐饮","支出","100"],["购物","支出","200"],["银行","银行",amount],["现金","现金","-50"]]})).unwrap()
    };
    assert!(crate::manual::post(&mut db, rev, input("-249")).is_err());
    let s = crate::manual::post(&mut db, rev, input("-250"))?;
    assert_eq!(&s.balances[..2], ["9750", "-50"]);
    assert_eq!(s.entries[0].lines.len(), 4);
    let back = change(&mut db, s.revision, None, Some(s.revision))?;
    assert_eq!(back.balances[0], "10000");
    Ok(())
}

#[test]
fn timed_replacement_refunds_and_checks() -> Result<()> {
    let mut db = setup()?;
    let make = |clock: &str, n: &str, refund: Option<i64>| {
        serde_json::from_value::<Input>(serde_json::json!({
        "mode":if refund.is_some(){"退款"}else{"支出"},"account":"银行","date":"2025-02-01","target":"餐饮","note":"午餐","cents":n,"clock":clock,"refund_of":refund
    })).unwrap()
    };
    let rev = snapshot(&db)?.revision;
    let noon = change(&mut db, rev, Some(make("12:12", "1500", None)), None)?;
    let lunch = noon.entries[0].id;
    let morning = change(
        &mut db,
        noon.revision,
        Some(make("08:47", "300", None)),
        None,
    )?;
    assert_eq!(morning.entries[0].id, lunch);
    let ids = vec![lunch, morning.entries[1].id];
    assert!(reconcile_account(
        &mut db,
        morning.revision,
        "银行",
        ids.clone(),
        Some("8500".into())
    )
    .is_err());
    reconcile_account(&mut db, morning.revision, "银行", ids, Some("8200".into()))?;
    assert!(change(
        &mut db,
        morning.revision,
        Some(make("25:00", "1200", None)),
        Some(lunch)
    )
    .is_err());
    let intact = snapshot(&db)?;
    assert_eq!(intact.checks["银行"].checked.len(), 2);
    assert_eq!(intact.balances[0], "8200");
    let edited = change(
        &mut db,
        morning.revision,
        Some(make("08:00", "1200", None)),
        Some(lunch),
    )?;
    assert_eq!(edited.checks["银行"].checked.len(), 1);
    assert_eq!(edited.balances[0], "8500");
    let id = edited.entries[1].id;
    assert!(change(
        &mut db,
        edited.revision,
        Some(make("07:59", "100", Some(id))),
        None
    )
    .is_err());
    let partial = change(
        &mut db,
        edited.revision,
        Some(make("12:20", "100", Some(id))),
        None,
    )?;
    assert_eq!(partial.balances[0], "8600");
    assert_eq!(partial.entries[0].input.account, "银行");
    assert_eq!(partial.entries[0].input.mode, "退款");
    assert!(change(&mut db, partial.revision, None, Some(id)).is_err());
    assert!(change(
        &mut db,
        partial.revision,
        Some(make("12:30", "1101", Some(id))),
        None
    )
    .is_err());
    let full = change(
        &mut db,
        partial.revision,
        Some(make("12:30", "1100", Some(id))),
        None,
    )?;
    assert_eq!(full.balances[0], "9700");
    crate::manage::close(&mut db, "2025-02", full.revision)?;
    assert!(change(
        &mut db,
        full.revision,
        Some(make("12:30", "100", None)),
        Some(full.entries[0].id)
    )
    .is_err());
    assert_eq!(snapshot(&db)?.balances, full.balances);
    Ok(())
}

#[test]
fn refund_after_credit_payment() -> Result<()> {
    let mut db = setup()?;
    let card = add(&mut db, "支出", "信用卡", "餐饮", "200", "2025-01-02")?;
    let paid = add(
        &mut db,
        "信用卡还款",
        "银行",
        "信用卡",
        "1200",
        "2025-01-03",
    )?;
    let refund = serde_json::from_value(
        serde_json::json!({"mode":"退款","account":"信用卡","target":"餐饮","date":"2025-02-01","note":"","cents":"200","refund_of":card.revision}),
    )?;
    let s = change(&mut db, paid.revision, Some(refund), None)?;
    assert_eq!(s.balances[2], "-200");
    add(&mut db, "支出", "信用卡", "交通", "300", "2025-02-02")?;
    let end = add(&mut db, "信用卡还款", "银行", "信用卡", "100", "2025-02-03")?;
    assert_eq!(end.balances[2], "0");
    assert_eq!(
        end.entries[0].allocation,
        vec![("交通".to_string(), "100".to_string())]
    );
    Ok(())
}

#[test]
fn upgrade_v8_keeps_unknown_time_and_restores_backup() -> Result<()> {
    let mut db = setup()?;
    let old = add(&mut db, "支出", "银行", "餐饮", "235", "2025-01-01")?;
    db.execute_batch(
        "DROP VIEW ledger_events; DROP TABLE physical_events; DROP VIEW all_events; DROP TABLE movements; DROP TABLE finance_plan; ALTER TABLE asset_profiles DROP COLUMN portfolio; DROP TABLE event_details; DROP TABLE reconciliations; PRAGMA user_version=8;",
    )?;
    let dir = tempfile::tempdir()?;
    init(&mut db, dir.path())?;
    let migrated = snapshot(&db)?;
    assert_eq!(old.balances, migrated.balances);
    assert!(migrated.entries[0].input.clock.is_empty());
    let backup = std::fs::read_dir(dir.path())?.next().unwrap()?.path();
    let source = Connection::open(&backup)?;
    assert_eq!(
        source.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))?,
        8
    );
    drop(source);
    std::fs::copy(&backup, dir.path().join("yunque-legacy.db"))?;
    add(&mut db, "支出", "银行", "交通", "100", "2025-02-10")?;
    crate::manage::backup(&mut db, dir.path(), "yunque-legacy.db")?;
    assert_eq!(snapshot(&db)?.balances, old.balances);
    Ok(())
}

#[test]
fn first_buy_registers_account_atomically() -> Result<()> {
    let mut db = setup()?;
    let initial = snapshot(&db)?;
    let s = crate::manage::close(&mut db, "2024-01", initial.revision)?;
    let buy = |date: &str, qty: &str| Input {
        fee: None,
        fee_included: false,
        loan: None,
        new_investment: Some(NewInvestment {
            category: "贵金属".into(),
            unit: Some("克".into()),
        }),
        date: date.into(),
        mode: "投资买入".into(),
        account: "银行".into(),
        target: "黄金".into(),
        cents: "8000".into(),
        quantity: Some(qty.into()),
        note: String::new(),
        interest: "0".into(),
        months: 0,
        occurrence: String::new(),
        clock: String::new(),
        refund_of: None,
    };
    for x in [buy("2024-01-31", "100000"), buy("2024-02-01", "0")] {
        assert!(change(&mut db, s.revision, Some(x), None).is_err());
        assert_eq!(snapshot(&db)?.opening.rows.len(), 3);
    }
    let after = change(&mut db, s.revision, Some(buy("2024-02-01", "100000")), None)?;
    assert_eq!(after.opening.revision, initial.opening.revision);
    assert_eq!(after.closed, "2024-01");
    assert_eq!(after.balances, ["2000", "0", "1000", "8000", "0", "0"]);
    let gold = &after.opening.rows[3];
    assert_eq!(gold.cents, "0");
    assert_eq!(gold.profile.as_ref().unwrap().portfolio, Some(true));
    assert_eq!(gold.position.as_ref().unwrap().quantity, "0");
    let pos = after.holdings[3].as_ref().unwrap();
    assert_eq!(pos.quantity, "100000");
    assert_eq!(pos.cost.as_deref(), Some("8000"));
    assert!(change(
        &mut db,
        after.revision,
        Some(buy("2024-02-02", "100000")),
        None
    )
    .is_err());
    Ok(())
}

#[test]
fn loans_gift_and_sale() -> Result<()> {
    let mut db = setup()?;
    let mut b = snapshot(&db)?.opening;
    for k in ["其他借款", "应收款", "实物资产", "投资"] {
        b.rows.push(Account {
            name: k.into(),
            kind: k.into(),
            cents: if k == "投资" {
                "800000".into()
            } else {
                "0".into()
            },
            profile: None,
            position: (k == "投资").then(|| crate::position::Position {
                unit: "克".into(),
                quantity: "10000000".into(),
                cost: Some("800000".into()),
            }),
        });
    }
    ledger::save(&mut db, b)?;
    let date = "2024-02-01";
    add(&mut db, "取得借款", "银行", "其他借款", "50000", date)?;
    add(&mut db, "借出款项", "银行", "应收款", "30000", date)?;
    assert!(add(&mut db, "收回借款", "银行", "应收款", "30001", date).is_err());
    add(&mut db, "收回借款", "银行", "应收款", "10000", date)?;
    add(
        &mut db,
        "非现金赠与",
        "实物资产",
        "非现金赠与",
        "6000",
        date,
    )?;
    let state = add(&mut db, "资产估值", "投资", "估值变动", "900000", date)?;
    let sale: Input = serde_json::from_value(
        serde_json::json!({"date":date,"mode":"投资卖出","account":"银行","target":"投资","quantity":"4000000","cents":"359900","fee":"100","note":""}),
    )?;
    let end = change(&mut db, state.revision, Some(sale), None)?;
    assert_eq!(end.entries[0].realized.as_deref(), Some("39900"));
    assert_eq!(
        end.balances,
        ["399900", "0", "1000", "50000", "20000", "6000", "540000", "0", "0"]
    );
    assert_eq!(
        end.holdings[6].as_ref().unwrap().cost.as_deref(),
        Some("480000")
    );
    if let Ok(path) = std::env::var("YUNQUE_TEST_FIXTURE") {
        std::fs::write(format!("{path}.sale"), serde_json::to_vec(&end)?)?;
    }
    let undo = change(&mut db, end.revision, None, Some(end.revision))?;
    assert_eq!(undo.balances, state.balances);
    Ok(())
}

#[test]
fn physical_disposal_and_reversal() -> Result<()> {
    let mut db = setup()?;
    let mut book = snapshot(&db)?.opening;
    for (kind, name, cents) in [("实物资产", "汽车", "900000"), ("车贷", "贷款", "300000")]
    {
        book.rows.push(Account {
            kind: kind.into(),
            name: name.into(),
            cents: cents.into(),
            profile: None,
            position: None,
        });
    }
    ledger::save(&mut db, book)?;
    let day = "2024-02-01";
    let initial = snapshot(&db)?;
    let sale = |fee: &str, loan: Option<&str>| -> Input {
        serde_json::from_value(serde_json::json!({"mode":"资产出售","date":day,"target":"汽车","account":"银行","cents":"800000","fee":fee,"loan":loan,"note":""})).unwrap()
    };
    let first = change(&mut db, initial.revision, Some(sale("0", None)), None)?;
    assert_eq!(first.balances[0], "810000");
    assert_eq!(first.balances[3], "0");
    assert_eq!(
        first.entries[0]
            .lines
            .iter()
            .find(|(_, k, _)| k == "净资产")
            .unwrap()
            .2,
        "100000"
    );
    assert!(change(&mut db, first.revision, Some(sale("0", None)), None).is_err());
    let back = change(&mut db, first.revision, None, Some(first.revision))?;
    assert_eq!(back.balances, initial.balances);
    let updated = add(&mut db, "资产估值", "汽车", "估值变动", "850000", day)?;
    assert!(change(&mut db, updated.revision, Some(sale("800000", None)), None).is_err());
    let sold = change(
        &mut db,
        updated.revision,
        Some(sale("10000", Some("贷款"))),
        None,
    )?;
    assert_eq!(&sold.balances[0..5], ["500000", "0", "1000", "0", "0"]);
    assert_eq!(sold.entries[0].input.loan.as_deref(), Some("贷款"));
    if let Ok(path) = std::env::var("YUNQUE_TEST_FIXTURE") {
        std::fs::write(format!("{path}.car"), serde_json::to_vec(&sold)?)?;
    }
    let edited = change(
        &mut db,
        sold.revision,
        Some(sale("0", Some("贷款"))),
        Some(sold.revision),
    )?;
    assert_eq!(edited.balances[0], "510000");
    let restored = change(&mut db, edited.revision, None, Some(edited.revision))?;
    assert_eq!(restored.balances, updated.balances);
    let buy: Input = serde_json::from_value(
        serde_json::json!({"mode":"资产购置","date":day,"target":"电脑","account":"银行","cents":"10000","quantity":"2000000","note":"","new_investment":{"category":"电子设备","unit":"件"}}),
    )?;
    let mut s = change(&mut db, restored.revision, Some(buy), None)?;
    for mode in ["资产赠出", "资产报废"] {
        let item: Input = serde_json::from_value(
            serde_json::json!({"mode":mode,"date":day,"target":"电脑","account":"","cents":"5000","quantity":"1000000","note":""}),
        )?;
        s = change(&mut db, s.revision, Some(item), None)?;
    }
    assert_eq!(s.balances[5], "0");
    assert_eq!(s.holdings[5].as_ref().unwrap().quantity, "0");
    Ok(())
}

#[test]
fn wallet_transfer_fee() -> Result<()> {
    let mut db = setup()?;
    let mut book = snapshot(&db)?.opening;
    book.rows[0].cents = "0".into();
    book.rows.push(Account {
        name: "微信".into(),
        kind: "电子钱包".into(),
        cents: "1000000".into(),
        profile: None,
        position: None,
    });
    ledger::save(&mut db, book)?;
    let initial = snapshot(&db)?;
    let transfer = |cents: &str, fee: &str, included: bool| -> Input {
        serde_json::from_value(serde_json::json!({"mode":"转账","date":"2024-02-01","account":"微信","target":"银行","cents":cents,"fee":fee,"fee_included":included,"note":""})).unwrap()
    };
    let s = change(
        &mut db,
        initial.revision,
        Some(transfer("800800", "800", false)),
        None,
    )?;
    assert_eq!(s.entries.len(), 1);
    assert_eq!(s.entries[0].lines.len(), 3);
    assert_eq!(s.entries[0].input.fee.as_deref(), Some("800"));
    assert_eq!(s.entries[0].input.interest, "0");
    assert_eq!(s.balances[3], "199200");
    assert_eq!(s.balances[0], "800000");
    if let Ok(path) = std::env::var("YUNQUE_TEST_FIXTURE") {
        std::fs::write(format!("{path}.fee"), serde_json::to_vec(&s)?)?;
    }
    for fee in ["-1", "800000", "800001"] {
        assert!(change(
            &mut db,
            s.revision,
            Some(transfer("800000", fee, true)),
            Some(s.entries[0].id)
        )
        .is_err());
        assert_eq!(snapshot(&db)?.balances, s.balances);
    }
    let edited = change(
        &mut db,
        s.revision,
        Some(transfer("800000", "800", true)),
        Some(s.entries[0].id),
    )?;
    assert_eq!(edited.entries.len(), 1);
    assert!(edited.entries[0].input.fee_included);
    assert_eq!(edited.balances[3], "200000");
    assert_eq!(edited.balances[0], "799200");
    let undone = change(&mut db, edited.revision, None, Some(edited.entries[0].id))?;
    assert_eq!(undone.balances, initial.balances);
    Ok(())
}
