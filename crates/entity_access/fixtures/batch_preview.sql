-- SQL fixture shared by the document, project and chat batch preview tests.
--
-- People:
--   owner     owns every item; in the owner team and in the channel
--   teammate  in the owner team
--   member    in the channel only
--   other     in another team
--
-- Items NN, the same for each kind:
--   01 no share
--   02 team grant, inside 01
--   03 team link
--   04 channel grant
--   05 public link, inside 01
--   06 team grant inherited from project 02, inside 02
--   07 trashed, with a team grant and a public link
--   08 team grant, inside 07
--   09 user grant to `other`, inside 01
--   99 no row
--   legacy-item: no share, an id that is not a UUID

INSERT INTO macro_user (id, username, email, stripe_customer_id) VALUES
    ('a7000000-0000-0000-0000-000000000001', 'owner',    'owner@preview.test',    'cus_preview_owner'),
    ('a7000000-0000-0000-0000-000000000002', 'teammate', 'teammate@preview.test', 'cus_preview_teammate'),
    ('a7000000-0000-0000-0000-000000000003', 'member',   'member@preview.test',   'cus_preview_member'),
    ('a7000000-0000-0000-0000-000000000004', 'other',    'other@preview.test',    'cus_preview_other');

INSERT INTO "User" (id, email, macro_user_id) VALUES
    ('macro|owner@preview.test',    'owner@preview.test',    'a7000000-0000-0000-0000-000000000001'),
    ('macro|teammate@preview.test', 'teammate@preview.test', 'a7000000-0000-0000-0000-000000000002'),
    ('macro|member@preview.test',   'member@preview.test',   'a7000000-0000-0000-0000-000000000003'),
    ('macro|other@preview.test',    'other@preview.test',    'a7000000-0000-0000-0000-000000000004');

INSERT INTO team (id, name, owner_id) VALUES
    ('b7000000-0000-0000-0000-000000000001', 'Owner Team', 'macro|owner@preview.test'),
    ('b7000000-0000-0000-0000-000000000002', 'Other Team', 'macro|other@preview.test');

INSERT INTO team_user (user_id, team_id, team_role) VALUES
    ('macro|owner@preview.test',    'b7000000-0000-0000-0000-000000000001', 'owner'),
    ('macro|teammate@preview.test', 'b7000000-0000-0000-0000-000000000001', 'member'),
    ('macro|other@preview.test',    'b7000000-0000-0000-0000-000000000002', 'owner');

INSERT INTO comms_channels (id, channel_type, owner_id) VALUES
    ('c7000000-0000-0000-0000-000000000001', 'private', 'macro|owner@preview.test');

INSERT INTO comms_channel_participants (channel_id, role, user_id, left_at) VALUES
    ('c7000000-0000-0000-0000-000000000001', 'owner',  'macro|owner@preview.test',  NULL),
    ('c7000000-0000-0000-0000-000000000001', 'member', 'macro|member@preview.test', NULL);

INSERT INTO "Project" (id, name, "userId", "parentId", "deletedAt") VALUES
    ('f7000000-0000-0000-0000-000000000001', 'project 01', 'macro|owner@preview.test', NULL, NULL),
    ('f7000000-0000-0000-0000-000000000002', 'project 02', 'macro|owner@preview.test', 'f7000000-0000-0000-0000-000000000001', NULL),
    ('f7000000-0000-0000-0000-000000000003', 'project 03', 'macro|owner@preview.test', NULL, NULL),
    ('f7000000-0000-0000-0000-000000000004', 'project 04', 'macro|owner@preview.test', NULL, NULL),
    ('f7000000-0000-0000-0000-000000000005', 'project 05', 'macro|owner@preview.test', 'f7000000-0000-0000-0000-000000000001', NULL),
    ('f7000000-0000-0000-0000-000000000006', 'project 06', 'macro|owner@preview.test', 'f7000000-0000-0000-0000-000000000002', NULL),
    ('f7000000-0000-0000-0000-000000000007', 'project 07', 'macro|owner@preview.test', NULL, now()),
    ('f7000000-0000-0000-0000-000000000008', 'project 08', 'macro|owner@preview.test', 'f7000000-0000-0000-0000-000000000007', NULL),
    ('f7000000-0000-0000-0000-000000000009', 'project 09', 'macro|owner@preview.test', 'f7000000-0000-0000-0000-000000000001', NULL),
    ('legacy-item',                          'project legacy', 'macro|owner@preview.test', NULL, NULL);

INSERT INTO "Document" (id, name, "fileType", owner, "projectId", "deletedAt")
SELECT replace(id, 'f7000000', 'd7000000'), replace(name, 'project', 'document'), 'md', "userId", "parentId", "deletedAt"
FROM "Project";

INSERT INTO "Chat" (id, name, "userId", "projectId", "deletedAt")
SELECT replace(id, 'f7000000', 'e7000000'), replace(name, 'project', 'chat'), "userId", "parentId", "deletedAt"
FROM "Project";

-- Each share below applies to the item with that number of every kind.
INSERT INTO entity_access (entity_id, entity_type, source_id, source_type, access_level, granted_from_project_id)
SELECT
    (kind.prefix || '-0000-0000-0000-0000000000' || share.item)::uuid,
    kind.entity_type,
    share.source_id,
    share.source_type::entity_access_source_type,
    'view',
    share.from_project
FROM (VALUES
    ('d7000000', 'document'),
    ('f7000000', 'project'),
    ('e7000000', 'chat')
) AS kind(prefix, entity_type)
CROSS JOIN (VALUES
    ('02', 'b7000000-0000-0000-0000-000000000001', 'team',    NULL),
    ('04', 'c7000000-0000-0000-0000-000000000001', 'channel', NULL),
    ('06', 'b7000000-0000-0000-0000-000000000001', 'team',    'f7000000-0000-0000-0000-000000000002'),
    ('07', 'b7000000-0000-0000-0000-000000000001', 'team',    NULL),
    ('08', 'b7000000-0000-0000-0000-000000000001', 'team',    NULL),
    ('09', 'macro|other@preview.test',             'user',    NULL)
) AS share(item, source_id, source_type, from_project);

INSERT INTO "SharePermission" (id, "linkShare", "linkShareAccessLevel") VALUES
    ('document-03', 'TEAM',   'view'),
    ('document-05', 'PUBLIC', 'view'),
    ('document-07', 'PUBLIC', 'view'),
    ('project-03',  'TEAM',   'view'),
    ('project-05',  'PUBLIC', 'view'),
    ('project-07',  'PUBLIC', 'view'),
    ('chat-03',     'TEAM',   'view'),
    ('chat-05',     'PUBLIC', 'view'),
    ('chat-07',     'PUBLIC', 'view');

INSERT INTO "DocumentPermission" ("documentId", "sharePermissionId") VALUES
    ('d7000000-0000-0000-0000-000000000003', 'document-03'),
    ('d7000000-0000-0000-0000-000000000005', 'document-05'),
    ('d7000000-0000-0000-0000-000000000007', 'document-07');

INSERT INTO "ProjectPermission" ("projectId", "sharePermissionId") VALUES
    ('f7000000-0000-0000-0000-000000000003', 'project-03'),
    ('f7000000-0000-0000-0000-000000000005', 'project-05'),
    ('f7000000-0000-0000-0000-000000000007', 'project-07');

INSERT INTO "ChatPermission" ("chatId", "sharePermissionId") VALUES
    ('e7000000-0000-0000-0000-000000000003', 'chat-03'),
    ('e7000000-0000-0000-0000-000000000005', 'chat-05'),
    ('e7000000-0000-0000-0000-000000000007', 'chat-07');
