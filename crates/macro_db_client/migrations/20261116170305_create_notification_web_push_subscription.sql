-- Browser push subscriptions. The endpoint is the upsert key and contains the
-- push token, so callers log endpoint_host instead of the URL.
-- The foreign key briefly locks the referenced user table against writes.

SET LOCAL lock_timeout = '2s';

CREATE TABLE notification_web_push_subscription (
  id UUID PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES "User" (id) ON DELETE CASCADE ON UPDATE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  endpoint_host TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_success_at TIMESTAMPTZ,
  failure_count INT NOT NULL DEFAULT 0
);

CREATE INDEX idx_notification_web_push_subscription_user_id
  ON notification_web_push_subscription (user_id, id);
