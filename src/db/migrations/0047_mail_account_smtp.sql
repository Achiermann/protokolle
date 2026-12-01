-- Migration 0047: outgoing server of the connected mailbox, for Mailout ›
-- "Jetzt senden". Same login (username / password) as IMAP. NULL = sending
-- not set up (only drafts).

ALTER TABLE protokoll_app.booking_mail_accounts
    ADD COLUMN IF NOT EXISTS smtp_host TEXT,
    ADD COLUMN IF NOT EXISTS smtp_port INTEGER;
