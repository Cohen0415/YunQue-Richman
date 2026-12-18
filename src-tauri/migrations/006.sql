CREATE TABLE opening_positions (
    voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    unit TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity >= 0),
    cost INTEGER NOT NULL CHECK(cost >= 0),
    PRIMARY KEY(voucher_id, account_id)
);
CREATE TABLE trade_quantities (
    voucher_id INTEGER PRIMARY KEY REFERENCES transactions(voucher_id),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit TEXT NOT NULL
);
PRAGMA user_version=6;
