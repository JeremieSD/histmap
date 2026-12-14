INSERT INTO items_fts(rowid, label, title, globe) SELECT rid, label, COALESCE(title, label), globe FROM items WHERE rid BETWEEN 1000001 AND 1000008;
