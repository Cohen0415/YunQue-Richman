-- 扩展交易保留独立的业务金额。卖出时到账金额不一定等于结转的账面价值。
CREATE TABLE movements(
 voucher_id INTEGER PRIMARY KEY REFERENCES vouchers(id),
 mode TEXT NOT NULL CHECK(mode IN ('取得借款','借出款项','收回借款','非现金赠与','投资卖出')),
 note TEXT NOT NULL,
 debit INTEGER NOT NULL REFERENCES accounts(id),
 credit INTEGER NOT NULL REFERENCES accounts(id),
 cents INTEGER NOT NULL CHECK(cents>0),
 quantity INTEGER CHECK(quantity>0),
 unit TEXT,
 fee INTEGER NOT NULL DEFAULT 0 CHECK(fee>=0)
);
CREATE VIEW all_events AS SELECT * FROM events UNION ALL
 SELECT v.id,v.entry_date,m.mode,m.note,m.debit,m.credit,m.cents,0,NULL,m.mode
 FROM movements m JOIN vouchers v ON v.id=m.voucher_id
 WHERE NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id);
PRAGMA user_version=12;
