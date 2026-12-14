INSERT INTO items_fts(rowid, label, title, globe) SELECT rid, label, COALESCE(title, label), globe FROM items WHERE rid BETWEEN 1 AND 60;
