CREATE TABLE file_operation_budget (
  kind TEXT PRIMARY KEY CHECK(kind IN ('read','upload')),
  utc_day TEXT NOT NULL,
  used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 1000)
);
