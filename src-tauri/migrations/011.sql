CREATE TABLE finance_plan(
 id INTEGER PRIMARY KEY CHECK(id=1),
 revision INTEGER NOT NULL,
 body TEXT NOT NULL CHECK(json_valid(body))
);
PRAGMA user_version=11;
