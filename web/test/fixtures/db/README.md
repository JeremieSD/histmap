# SQL search fixture

Output of `builder db` on the builder sample items (60 rows), plus a hand-made extra file pair.

Commands (WSL, from the repo root):

```
cd builder
T=$(mktemp -d)
cargo run --release -q -- extract --dump tests/fixtures/sample-dump.json --out $T/items.parquet --part-lines 10000
cargo run --release -q -- db --items $T/items.parquet --out ../web/test/fixtures/db
```

Hand-made (not from the builder): `items-9999.sql` and `fts-9999.sql` add 5 earth rows (rid 1000001 to 1000005):
Москва, Château d'If, Ōsaka, Goldberg, Gold. The sample has no such names. `report.json` was edited by hand
to match (items 65, earth 45, the two extra files in `files`).
