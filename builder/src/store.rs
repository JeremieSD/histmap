//! items.parquet and the Stage A part files.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::{Context, Result};
use arrow::array::{
    Array, ArrayRef, AsArray, Float64Array, Int32Array, ListBuilder, StringArray, UInt8Array, UInt16Array,
    UInt32Array, UInt32Builder,
};
use arrow::datatypes::{DataType, Field, Float64Type, Int32Type, Schema, UInt8Type, UInt16Type, UInt32Type};
use arrow::record_batch::RecordBatch;
use parquet::arrow::ArrowWriter;
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use parquet::basic::{Compression, ZstdLevel};
use parquet::file::properties::WriterProperties;

use crate::model::Item;

pub const BATCH_ROWS: usize = 100_000;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Stage {
    /// Stage A part: has `p31`, no `group`.
    Part,
    /// Final items.parquet: has `group`, no `p31`.
    Final,
}

fn schema(stage: Stage) -> Arc<Schema> {
    let mut fields = vec![
        Field::new("qid", DataType::UInt32, false),
        Field::new("title", DataType::Utf8, false),
        Field::new("label", DataType::Utf8, false),
        Field::new("lat", DataType::Float64, false),
        Field::new("lon", DataType::Float64, false),
        Field::new("globe", DataType::UInt32, false),
        Field::new("start_year", DataType::Int32, true),
        Field::new("end_year", DataType::Int32, true),
        Field::new("importance", DataType::UInt16, false),
    ];
    match stage {
        Stage::Part => fields.push(Field::new(
            "p31",
            DataType::List(Arc::new(Field::new("item", DataType::UInt32, true))),
            false,
        )),
        Stage::Final => fields.push(Field::new("group", DataType::UInt8, false)),
    }
    Arc::new(Schema::new(fields))
}

fn to_batch(stage: Stage, items: &[Item]) -> Result<RecordBatch> {
    let mut cols: Vec<ArrayRef> = vec![
        Arc::new(UInt32Array::from_iter_values(items.iter().map(|i| i.qid))),
        Arc::new(StringArray::from_iter_values(items.iter().map(|i| i.title.as_str()))),
        Arc::new(StringArray::from_iter_values(items.iter().map(|i| i.label.as_str()))),
        Arc::new(Float64Array::from_iter_values(items.iter().map(|i| i.lat))),
        Arc::new(Float64Array::from_iter_values(items.iter().map(|i| i.lon))),
        Arc::new(UInt32Array::from_iter_values(items.iter().map(|i| i.globe))),
        Arc::new(Int32Array::from(items.iter().map(|i| i.start_year).collect::<Vec<_>>())),
        Arc::new(Int32Array::from(items.iter().map(|i| i.end_year).collect::<Vec<_>>())),
        Arc::new(UInt16Array::from_iter_values(items.iter().map(|i| i.importance))),
    ];
    match stage {
        Stage::Part => {
            let mut b = ListBuilder::new(UInt32Builder::new());
            for i in items {
                b.values().append_slice(&i.p31);
                b.append(true);
            }
            cols.push(Arc::new(b.finish()));
        }
        Stage::Final => {
            let groups = items
                .iter()
                .map(|i| i.group.with_context(|| format!("item Q{} has no group", i.qid)))
                .collect::<Result<Vec<u8>>>()?;
            cols.push(Arc::new(UInt8Array::from(groups)));
        }
    }
    Ok(RecordBatch::try_new(schema(stage), cols)?)
}

fn tmp_path(path: &Path) -> PathBuf {
    let mut s = path.as_os_str().to_owned();
    s.push(".tmp");
    PathBuf::from(s)
}

/// Writes items to `<path>.tmp`, then renames it to `path`.
pub fn write_items(path: &Path, stage: Stage, items: &[Item]) -> Result<()> {
    let tmp = tmp_path(path);
    let file = File::create(&tmp).with_context(|| format!("create {}", tmp.display()))?;
    let props = WriterProperties::builder()
        .set_compression(Compression::ZSTD(ZstdLevel::try_new(3)?))
        .build();
    let mut w = ArrowWriter::try_new(file, schema(stage), Some(props))?;
    for chunk in items.chunks(BATCH_ROWS) {
        w.write(&to_batch(stage, chunk)?)?;
    }
    w.close()?;
    std::fs::rename(&tmp, path).with_context(|| format!("rename to {}", path.display()))?;
    Ok(())
}

/// Reads a part file or a final file.
pub fn read_items(path: &Path) -> Result<Vec<Item>> {
    let file = File::open(path).with_context(|| format!("open {}", path.display()))?;
    let reader = ParquetRecordBatchReaderBuilder::try_new(file)?.with_batch_size(BATCH_ROWS).build()?;
    let mut out = Vec::new();
    for batch in reader {
        let b = batch?;
        let col = |name: &str| {
            b.column_by_name(name)
                .with_context(|| format!("column {name} is missing in {}", path.display()))
        };
        let qid = col("qid")?.as_primitive::<UInt32Type>();
        let title = col("title")?.as_string::<i32>();
        let label = col("label")?.as_string::<i32>();
        let lat = col("lat")?.as_primitive::<Float64Type>();
        let lon = col("lon")?.as_primitive::<Float64Type>();
        let globe = col("globe")?.as_primitive::<UInt32Type>();
        let start = col("start_year")?.as_primitive::<Int32Type>();
        let end = col("end_year")?.as_primitive::<Int32Type>();
        let importance = col("importance")?.as_primitive::<UInt16Type>();
        let p31 = b.column_by_name("p31").map(|c| c.as_list::<i32>());
        let group = b.column_by_name("group").map(|c| c.as_primitive::<UInt8Type>());
        for r in 0..b.num_rows() {
            out.push(Item {
                qid: qid.value(r),
                title: title.value(r).to_string(),
                label: label.value(r).to_string(),
                lat: lat.value(r),
                lon: lon.value(r),
                globe: globe.value(r),
                start_year: start.is_valid(r).then(|| start.value(r)),
                end_year: end.is_valid(r).then(|| end.value(r)),
                p31: p31
                    .map(|l| l.value(r).as_primitive::<UInt32Type>().values().to_vec())
                    .unwrap_or_default(),
                group: group.map(|g| g.value(r)),
                importance: importance.value(r),
            });
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Vec<Item> {
        vec![
            Item {
                qid: 1002, title: "Osaka Test Castle".into(), label: "Ōsaka Testcastle".into(),
                lat: 34.687, lon: 135.526, globe: 2, start_year: Some(1200), end_year: None,
                p31: vec![9001, 23413], group: None, importance: 1,
            },
            Item {
                qid: 1003, title: "Testcrater".into(), label: "Testcrater".into(),
                lat: -85.0, lon: 12.5, globe: 405, start_year: None, end_year: None,
                p31: vec![], group: None, importance: 1,
            },
            Item {
                qid: 1001, title: "Battle of Testmarathon".into(), label: "Battle of Testmarathon".into(),
                lat: 38.118, lon: 23.978, globe: 2, start_year: Some(-489), end_year: Some(-489),
                p31: vec![178561], group: None, importance: 3,
            },
        ]
    }

    #[test]
    fn roundtrip_part_and_final() {
        let dir = tempfile::tempdir().unwrap();
        let part = dir.path().join("items-0000.parquet");
        write_items(&part, Stage::Part, &sample()).unwrap();
        assert_eq!(read_items(&part).unwrap(), sample());
        assert!(!dir.path().join("items-0000.parquet.tmp").exists());

        let mut fin = sample();
        for (i, it) in fin.iter_mut().enumerate() {
            it.group = Some(i as u8);
            it.p31 = Vec::new();
        }
        let path = dir.path().join("items.parquet");
        write_items(&path, Stage::Final, &fin).unwrap();
        assert_eq!(read_items(&path).unwrap(), fin);
    }

    #[test]
    fn empty_file_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("empty.parquet");
        write_items(&path, Stage::Part, &[]).unwrap();
        assert!(read_items(&path).unwrap().is_empty());
    }

    #[test]
    fn final_without_group_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let err = write_items(&dir.path().join("x.parquet"), Stage::Final, &sample()).unwrap_err();
        assert!(err.to_string().contains("group"), "{err}");
    }

    #[test]
    fn many_rows_cross_batch_boundary() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("big.parquet");
        let base = sample()[0].clone();
        let items: Vec<Item> = (0..(BATCH_ROWS as u32 + 5)).map(|q| Item { qid: q, ..base.clone() }).collect();
        write_items(&path, Stage::Part, &items).unwrap();
        let back = read_items(&path).unwrap();
        assert_eq!(back.len(), items.len());
        assert_eq!(back.last().unwrap().qid, BATCH_ROWS as u32 + 4);
    }
}
