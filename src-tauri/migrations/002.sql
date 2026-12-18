-- 外键检查仅在重建两张带 CHECK 约束的父表期间关闭，由调用方在提交前检查。
CREATE TABLE accounts_v2(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL
 CHECK(kind IN ('现金','银行','电子钱包','投资','实物资产','应收款','预付','信用卡','房贷','车贷','其他借款','应付款','净资产','收入','支出')),
 UNIQUE(name,kind)
);
INSERT INTO accounts_v2 SELECT id,name,kind FROM accounts;
DROP TABLE accounts;
ALTER TABLE accounts_v2 RENAME TO accounts;

CREATE TABLE vouchers_v2(
 id INTEGER PRIMARY KEY, entry_date TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('OPENING','REVERSAL','DAILY')),
 reversed_id INTEGER UNIQUE REFERENCES vouchers_v2(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO vouchers_v2 SELECT id,entry_date,kind,reversed_id,created_at FROM vouchers;
DROP TABLE vouchers;
ALTER TABLE vouchers_v2 RENAME TO vouchers;
CREATE TABLE transactions(
 voucher_id INTEGER PRIMARY KEY REFERENCES vouchers(id),
 mode TEXT NOT NULL CHECK(mode IN ('收入','支出','转账','信用卡还款')),
 note TEXT NOT NULL
);
CREATE INDEX voucher_date ON vouchers(entry_date,id);
CREATE VIEW active_daily AS
 SELECT v.id,v.entry_date,t.mode,t.note,d.account_id AS debit,c.account_id AS credit,d.cents
 FROM transactions t JOIN vouchers v ON t.voucher_id=v.id
 JOIN postings d ON d.voucher_id=v.id AND d.cents>0
 JOIN postings c ON c.voucher_id=v.id AND c.cents<0
 WHERE NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id);
PRAGMA user_version=2;
