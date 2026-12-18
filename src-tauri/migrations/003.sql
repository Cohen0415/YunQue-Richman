DROP VIEW active_daily;
ALTER TABLE transactions RENAME TO v2_transactions;
CREATE TABLE transactions(
 voucher_id INTEGER PRIMARY KEY REFERENCES vouchers(id),
 mode TEXT NOT NULL CHECK(mode IN ('收入','支出','转账','信用卡还款','偿还贷款','预付分摊','按月摊销','跨期收入','确认收入','投资买入','投资赎回')),
 note TEXT NOT NULL,
 parent INTEGER REFERENCES transactions(voucher_id),
 category TEXT NOT NULL DEFAULT ''
);
INSERT INTO transactions(voucher_id,mode,note) SELECT * FROM v2_transactions;
DROP TABLE v2_transactions;
CREATE INDEX related ON transactions(parent);
INSERT INTO accounts VALUES(-1,'待摊余额（自动）','预付'),(-2,'待收收入（自动）','应收款');
CREATE VIEW active_daily AS
 SELECT v.id,v.entry_date,t.mode,t.note,d.account_id AS debit,c.account_id AS credit,-c.cents AS cents,
 -c.cents-d.cents AS interest,t.parent,t.category
 FROM transactions t JOIN vouchers v ON t.voucher_id=v.id
 JOIN postings d ON d.voucher_id=v.id AND d.cents>0
 JOIN postings c ON c.voucher_id=v.id AND c.cents<0
 JOIN accounts a ON a.id=d.account_id
 WHERE (t.mode!='偿还贷款' OR a.kind!='支出')
 AND NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id);
CREATE TABLE controls(id INTEGER PRIMARY KEY, through TEXT NOT NULL DEFAULT '');
INSERT INTO controls(id) VALUES(1);
CREATE TRIGGER check_period BEFORE INSERT ON vouchers
 WHEN substr(NEW.entry_date,1,7)<=(SELECT through FROM controls WHERE id=1)
 BEGIN SELECT RAISE(ABORT,'该月已结账，请先反结账'); END;
PRAGMA user_version=3;
