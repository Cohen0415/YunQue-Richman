-- NULL：保留旧账本按数量管理的展示规则，直至用户明确选择。
ALTER TABLE asset_profiles ADD COLUMN portfolio INTEGER CHECK(portfolio IN (0,1));
PRAGMA user_version=10;
