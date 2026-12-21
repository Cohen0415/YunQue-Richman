-- 贷款利息和转账手续费都是附加分录，只用主分录生成流水。
DROP VIEW active_daily;
CREATE VIEW active_daily AS
 SELECT v.id,v.entry_date,t.mode,t.note,d.account_id AS debit,c.account_id AS credit,-c.cents AS cents,
 -c.cents-d.cents AS interest,t.parent,t.category
 FROM transactions t JOIN vouchers v ON t.voucher_id=v.id
 JOIN postings d ON d.voucher_id=v.id AND d.cents>0
 JOIN postings c ON c.voucher_id=v.id AND c.cents<0
 JOIN accounts a ON a.id=d.account_id
 WHERE (t.mode NOT IN ('偿还贷款','转账') OR a.kind!='支出')
 AND NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id)
 UNION ALL
 SELECT v.id,v.entry_date,'资产估值',t.note,d.account_id,c.account_id,d.cents,0,NULL,a.name
 FROM valuations t JOIN vouchers v ON t.voucher_id=v.id
 JOIN postings d ON d.voucher_id=v.id AND d.cents>0
 JOIN postings c ON c.voucher_id=v.id AND c.cents<0
 JOIN accounts a ON a.id=t.asset
 WHERE NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id);
PRAGMA user_version=14;
