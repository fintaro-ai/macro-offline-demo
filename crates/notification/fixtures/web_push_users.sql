INSERT INTO macro_user (id, username, email, stripe_customer_id) VALUES
    ('60000000-0000-0000-0000-000000000011', 'first@example.com', 'first@example.com', 'cus_first'),
    ('60000000-0000-0000-0000-000000000012', 'second@example.com', 'second@example.com', 'cus_second'),
    ('60000000-0000-0000-0000-000000000013', 'owner@example.com', 'owner@example.com', 'cus_owner'),
    ('60000000-0000-0000-0000-000000000014', 'push@example.com', 'push@example.com', 'cus_push');

INSERT INTO "User" (id, email, macro_user_id) VALUES
    ('macro|first@example.com', 'first@example.com', '60000000-0000-0000-0000-000000000011'),
    ('macro|second@example.com', 'second@example.com', '60000000-0000-0000-0000-000000000012'),
    ('macro|owner@example.com', 'owner@example.com', '60000000-0000-0000-0000-000000000013'),
    ('macro|push@example.com', 'push@example.com', '60000000-0000-0000-0000-000000000014');
