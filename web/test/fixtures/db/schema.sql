DROP TABLE IF EXISTS items_fts;
DROP TABLE IF EXISTS items;
CREATE TABLE items (
  rid   INTEGER PRIMARY KEY,
  qid   INTEGER NOT NULL UNIQUE,
  globe TEXT    NOT NULL,
  label TEXT    NOT NULL,
  title TEXT,
  norm  TEXT    NOT NULL,
  lat   REAL    NOT NULL,
  lon   REAL    NOT NULL,
  s     INTEGER,
  e     INTEGER,
  g     INTEGER NOT NULL,
  i     INTEGER NOT NULL
);
CREATE INDEX items_globe_norm ON items (globe, norm, rid);
CREATE VIRTUAL TABLE items_fts USING fts5(
  label, title, globe,
  content='items', content_rowid='rid',
  tokenize='unicode61 remove_diacritics 2', prefix='2 3'
);
