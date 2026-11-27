INSERT INTO macro_user (id, username, email, stripe_customer_id) VALUES
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 'new', 'new@example.com', 'cus_terms_new'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2', 'existing', 'existing@example.com', 'cus_terms_existing');

INSERT INTO "User" (id, email, macro_user_id) VALUES
    ('macro|new@example.com', 'new@example.com', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1'),
    ('macro|existing@example.com', 'existing@example.com', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2');
