-- Login and registration already treat email addresses as case insensitive.
-- Resolve legacy case-only duplicates before applying this migration.
CREATE UNIQUE INDEX uq_users_email_lower ON users (LOWER("email"));
