INSERT INTO "SharePermission" (id) VALUES ('canonical-thread-permission');

INSERT INTO "EmailThreadPermission" ("threadId", "sharePermissionId", "userId")
VALUES ('e2000000-0000-0000-0000-000000000011', 'canonical-thread-permission', 'macro|viewer@batch.test');

UPDATE "SharePermission"
SET "linkShare" = 'PUBLIC', "linkShareAccessLevel" = 'view'
WHERE id IN ('canonical-thread-permission', 'legacy-thread-permission');

INSERT INTO "ChannelSharePermission" (share_permission_id, channel_id, access_level)
VALUES ('canonical-thread-permission', 'c0000000-0000-0000-0000-000000000001', 'edit'),
       ('legacy-thread-permission', 'c0000000-0000-0000-0000-000000000001', 'edit');

INSERT INTO entity_access (entity_id, entity_type, source_id, source_type, access_level)
VALUES ('e2000000-0000-0000-0000-000000000011', 'email_thread',
        'c0000000-0000-0000-0000-000000000001', 'channel', 'edit');
