-- Keep the recipient key so the hourly reminder job cannot redeliver a dismissed notice.
ALTER TABLE notification_deliveries ADD COLUMN deleted_at TIMESTAMPTZ;
