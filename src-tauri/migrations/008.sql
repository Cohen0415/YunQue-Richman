CREATE TABLE asset_profiles(
    account_id INTEGER PRIMARY KEY REFERENCES accounts(id),
    category TEXT NOT NULL CHECK(length(category)<=24),
    liquid INTEGER NOT NULL CHECK(liquid IN (0,1)),
    earning INTEGER NOT NULL CHECK(earning IN (0,1)),
    upkeep INTEGER NOT NULL CHECK(upkeep IN (0,1)),
    depreciating INTEGER NOT NULL CHECK(depreciating IN (0,1)),
    personal INTEGER NOT NULL CHECK(personal IN (0,1))
);
PRAGMA user_version=8;
