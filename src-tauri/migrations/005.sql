CREATE TABLE manual_entries(
 voucher_id INTEGER PRIMARY KEY REFERENCES vouchers(id),
 note TEXT NOT NULL,
 activity TEXT NOT NULL CHECK(activity IN ('日常','投资','借贷','非现金'))
);
CREATE VIEW events AS SELECT * FROM active_daily
UNION ALL
SELECT v.id,v.entry_date,'高级凭证',m.note,
 min(CASE WHEN p.cents>0 THEN p.account_id END),
 min(CASE WHEN p.cents<0 THEN p.account_id END),
 sum(CASE WHEN p.cents>0 THEN p.cents ELSE 0 END),0,NULL,m.activity
 FROM manual_entries m JOIN vouchers v ON m.voucher_id=v.id JOIN postings p ON p.voucher_id=v.id
 WHERE NOT EXISTS(SELECT 1 FROM vouchers r WHERE r.reversed_id=v.id)
 GROUP BY v.id;
PRAGMA user_version=5;
