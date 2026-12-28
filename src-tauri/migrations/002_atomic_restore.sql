-- One restore request is one SQLite statement and transaction. A failure in
-- any insert rolls back the preceding deletion as well as the entire request.
CREATE TABLE payroll_restore_requests (
    payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'array')
);

CREATE TRIGGER restore_payroll_history
AFTER INSERT ON payroll_restore_requests
BEGIN
    DELETE FROM pay_periods;
    INSERT INTO pay_periods (start_date, entries_json)
        SELECT json_extract(value, '$.startDate'), json_extract(value, '$.entriesJson')
        FROM json_each(NEW.payload);
    DELETE FROM payroll_restore_requests WHERE rowid = NEW.rowid;
END;
