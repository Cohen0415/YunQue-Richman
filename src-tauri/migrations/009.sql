CREATE TABLE event_details(
 voucher_id INTEGER PRIMARY KEY REFERENCES vouchers(id),
 clock TEXT NOT NULL DEFAULT '',
 sort_id INTEGER NOT NULL REFERENCES vouchers(id),
 refund_of INTEGER REFERENCES transactions(voucher_id)
);
CREATE TABLE reconciliations(
 account_id INTEGER PRIMARY KEY REFERENCES accounts(id),
 checked TEXT NOT NULL,
 completed TEXT,
 balance INTEGER
);
PRAGMA user_version=9;
