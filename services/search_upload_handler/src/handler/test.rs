use super::*;

#[test]
fn a_later_version_still_notifies_search_without_upload_metadata() {
    let original = DocumentKey::from_s3_key("owner/doc-1/10").unwrap();
    let edited = DocumentKey::from_s3_key("owner/doc-1/11").unwrap();
    let request = content_uploaded_request(&original, FileType::Pdf, Some(10), false, Some(42));
    assert_eq!(
        request.original_mime_type.as_deref(),
        Some("application/pdf")
    );
    assert_eq!(request.original_size_bytes, Some(42));

    let request = content_uploaded_request(&edited, FileType::Pdf, Some(10), false, Some(72));
    assert_eq!(request.document_version_id.as_deref(), Some("11"));
    assert_eq!(request.file_type, FileType::Pdf);
    assert_eq!(request.original_mime_type, None);
    assert_eq!(request.original_size_bytes, None);
}

#[test]
fn converted_pdf_reports_the_db_file_type_and_ignores_the_pdf_size() {
    let key = DocumentKey::from_s3_key("owner/doc-1/converted.pdf").unwrap();
    let request = content_uploaded_request(&key, FileType::Docx, None, false, Some(100_000));
    assert_eq!(request.document_version_id.as_deref(), Some("converted"));
    assert_eq!(
        request.original_mime_type.as_deref(),
        Some("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    );
    assert_eq!(request.original_size_bytes, None);
}

#[test]
fn copying_an_object_does_not_count_as_an_upload() {
    let key = DocumentKey::from_s3_key("owner/doc-1/10").unwrap();
    let request = content_uploaded_request(&key, FileType::Pdf, Some(10), true, Some(42));
    assert_eq!(request.document_version_id.as_deref(), Some("10"));
    assert_eq!(request.original_mime_type, None);
    assert_eq!(request.original_size_bytes, None);
}
