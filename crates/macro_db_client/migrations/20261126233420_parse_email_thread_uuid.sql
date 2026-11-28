CREATE FUNCTION macro_try_parse_thread_uuid(thread_key text)
RETURNS uuid
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT CASE
        WHEN thread_key COLLATE "C" ~ '^[0-9A-Fa-f]{32}$' THEN thread_key::uuid
        WHEN thread_key COLLATE "C" ~ '^(?:urn:uuid:)?[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$'
            THEN right(thread_key, 36)::uuid
        WHEN thread_key COLLATE "C" ~ '^[{][0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}[}]$'
            THEN thread_key::uuid
    END
$$;
