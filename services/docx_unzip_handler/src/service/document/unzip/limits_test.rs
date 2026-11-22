use std::io::{Cursor, Read, Write};

use zip::{ZipWriter, write::SimpleFileOptions};

use super::unzip;

const MIB: u64 = 1024 * 1024;

#[test]
fn refuses_more_parts_than_the_pipeline_handles() -> anyhow::Result<()> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for index in 0..=1000 {
        writer.start_file(
            format!("word/part-{index}.xml"),
            SimpleFileOptions::default(),
        )?;
        writer.write_all(b"x")?;
    }

    assert!(unzip(writer.finish()?.into_inner()).is_err());

    Ok(())
}

#[test]
fn refuses_content_that_expands_past_the_size_limit() -> anyhow::Result<()> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    writer.start_file("word/document.xml", SimpleFileOptions::default())?;
    std::io::copy(&mut std::io::repeat(0).take(65 * MIB), &mut writer)?;

    assert!(unzip(writer.finish()?.into_inner()).is_err());

    Ok(())
}

#[test]
fn refuses_an_archive_without_parts() -> anyhow::Result<()> {
    let writer = ZipWriter::new(Cursor::new(Vec::new()));

    assert!(unzip(writer.finish()?.into_inner()).is_err());

    Ok(())
}

#[test]
fn accepts_a_document_at_the_limits() -> anyhow::Result<()> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    writer.start_file("word/media/image.bin", SimpleFileOptions::default())?;
    std::io::copy(&mut std::io::repeat(0).take(63 * MIB), &mut writer)?;
    for index in 1..1000 {
        writer.start_file(
            format!("word/part-{index}.xml"),
            SimpleFileOptions::default(),
        )?;
        writer.write_all(b"x")?;
    }

    assert_eq!(unzip(writer.finish()?.into_inner())?.len(), 1000);

    Ok(())
}
