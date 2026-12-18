-- NULL 表示未登记成本，0 表示明确登记为零成本。
ALTER TABLE opening_positions RENAME TO old_positions;
CREATE TABLE opening_positions (
    voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    unit TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity >= 0),
    cost INTEGER CHECK(cost >= 0),
    PRIMARY KEY(voucher_id, account_id)
);
INSERT INTO opening_positions SELECT voucher_id,account_id,unit,quantity,cost FROM old_positions;
DROP TABLE old_positions;
PRAGMA user_version=7;
