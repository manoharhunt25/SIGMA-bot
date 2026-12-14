-- Small key/value store (e.g. the last alert level sent, so alerts only fire when health changes).
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
