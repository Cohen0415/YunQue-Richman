PRAGMA foreign_keys=ON;
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS accounts(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL
 CHECK(kind IN ('现金','银行','电子钱包','投资','实物资产','应收款','预付','信用卡','房贷','车贷','其他借款','应付款','净资产')),
 UNIQUE(name,kind)
);
INSERT OR IGNORE INTO accounts VALUES(0,'期初净资产','净资产');
CREATE TABLE IF NOT EXISTS vouchers(
 id INTEGER PRIMARY KEY, entry_date TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('OPENING','REVERSAL')),
 reversed_id INTEGER UNIQUE REFERENCES vouchers(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS postings(
 voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
 account_id INTEGER NOT NULL REFERENCES accounts(id),
 cents INTEGER NOT NULL CHECK(typeof(cents)='integer' AND cents!=0),
 PRIMARY KEY(voucher_id,account_id)
);
CREATE INDEX IF NOT EXISTS by_account ON postings(account_id);
CREATE TABLE IF NOT EXISTS opening_accounts(
 voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
 account_id INTEGER NOT NULL REFERENCES accounts(id),
 PRIMARY KEY(voucher_id,account_id)
);
CREATE TRIGGER IF NOT EXISTS immutable_update BEFORE UPDATE ON postings
 BEGIN SELECT RAISE(ABORT,'分录不可改写'); END;
CREATE TRIGGER IF NOT EXISTS immutable_delete BEFORE DELETE ON postings
 BEGIN SELECT RAISE(ABORT,'分录不可删除'); END;
CREATE TABLE IF NOT EXISTS audit_logs(
 id INTEGER PRIMARY KEY, action TEXT NOT NULL, voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
 snapshot TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
PRAGMA user_version=1;
COMMIT;
