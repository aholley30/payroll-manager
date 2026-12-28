-- Each pay period owns its complete snapshot; no shared mutable personnel rows.
CREATE TABLE pay_periods (
    start_date TEXT PRIMARY KEY NOT NULL,
    entries_json TEXT NOT NULL
);
