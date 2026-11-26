use super::*;

#[test]
fn custom_channel_links_resolve_to_the_same_route() {
    for input in [
        "macro:///channel/test%2Did?join_call=true#thread",
        "macro:///app/channel/test%2Did?join_call=true#thread",
    ] {
        let link = MacroScheme::new(Url::parse(input).unwrap()).unwrap();

        assert_eq!(link.path(), "/channel/test%2Did", "{input}");
        assert_eq!(link.query(), Some("join_call=true"));
        assert_eq!(link.fragment(), Some("thread"));
    }
}

#[test]
fn custom_links_strip_only_a_leading_app_segment_from_hostless_routes() {
    for (input, path) in [
        ("macro:///app", "/"),
        ("macro:///app/", "/"),
        ("macro:///app/app/channel/test-id", "/app/channel/test-id"),
        ("macro:///apple", "/apple"),
        ("macro:///app//example.com", "/app//example.com"),
        ("macro:///app/\\example.com", "/app/\\example.com"),
        ("macro://host/app/channel/test-id", "/app/channel/test-id"),
    ] {
        let link = MacroScheme::new(Url::parse(input).unwrap()).unwrap();

        assert_eq!(link.path(), path, "{input}");
    }
}
