# SQL search fixture

Output of `builder db` on the builder sample items (60 rows), plus a hand-made extra file pair.

Commands (WSL, from the repo root):

```
cd builder
T=$(mktemp -d)
cargo run --release -q -- extract --dump tests/fixtures/sample-dump.json --out $T/items.parquet --part-lines 10000
cargo run --release -q -- db --items $T/items.parquet --out ../web/test/fixtures/db
```

Hand-made (not from the builder): `items-9999.sql` and `fts-9999.sql` add 8 earth rows (rid 1000001 to 1000008):
Москва, Château d'If, Ōsaka, Goldberg, Gold, Καθεδρικός Ναός Αγίας Τριάδος, Национальный парк, Королев (Greek and
Cyrillic marks that FTS5 unicode61 does not fold). The sample has no such names. `report.json` was edited by hand
to match (items 68, earth 48, the two extra files in `files`).
