-- 业务金额为成交总价（报废、赠出为结转账面价值）；实际资金变动由分录确定。
CREATE TABLE physical_events(
 voucher_id INTEGER PRIMARY KEY REFERENCES vouchers(id),
 mode TEXT NOT NULL CHECK(mode IN ('资产购置','资产出售','资产报废','资产赠出')),
 note TEXT NOT NULL,
 asset INTEGER NOT NULL REFERENCES accounts(id),
 wallet INTEGER REFERENCES accounts(id),
 cents INTEGER NOT NULL CHECK(cents>0),
 fee INTEGER NOT NULL CHECK(fee>=0 AND fee<cents),
 quantity INTEGER CHECK(quantity>0),
 unit TEXT,
 loan INTEGER REFERENCES accounts(id),
 CHECK((mode IN ('资产购置','资产出售'))=(wallet IS NOT NULL)),
 CHECK(mode='资产出售' OR (loan IS NULL AND fee=0))
);
CREATE VIEW ledger_events AS SELECT * FROM all_events UNION ALL
 SELECT v.id,v.entry_date,p.mode,p.note,p.asset,coalesce(p.wallet,p.asset),p.cents,0,NULL,p.mode
 FROM physical_events p JOIN vouchers v ON p.voucher_id=v.id
 WHERE NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id);
PRAGMA user_version=13;
