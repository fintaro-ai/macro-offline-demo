INSERT INTO macro_user (id, username, email, stripe_customer_id) VALUES
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid, 'consent', 'consent@example.com', 'cus_consent');

INSERT INTO "User" (id, email, macro_user_id) VALUES
    ('macro|consent@example.com', 'consent@example.com', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid);
