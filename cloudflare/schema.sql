CREATE TABLE IF NOT EXISTS event_parts (
  event TEXT NOT NULL,
  part INTEGER NOT NULL,
  ciphertext TEXT NOT NULL,
  PRIMARY KEY(event,part)
);
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, ciphertext TEXT NOT NULL);
