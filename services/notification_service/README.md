# Notification Service

This service is responsible for processing and storing notifications.

## Notification digest emails

Set `DIGEST_EMAIL_ENABLED=true` and restart the notification service to enable
scheduling and sending digest emails. The default is `false`. While disabled,
the service discards ready Redis digest batches and rendered digest emails
when it processes the queues. If the service loads `APP_SECRETS_JSON`, set the
key there.

New accounts start with the **Email digest** preference off and can opt in
under **Settings → Notifications**. Sending requires both the service's setting
and the account's preference.

## Local Database Setup

From the repository root:

```bash
just run_dbs -d
just setup_macrodb
```

Now go to `services/notification_service`:

Set your DATABASE_URL environment variable:

```bash
cp ./.env.sample ./.env
```

To reset your local database, run the following commands:

```bash
sqlx database drop -y
```
