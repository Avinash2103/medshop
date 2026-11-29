-- MedShop schema v4: login, users and permissions.
-- The admin is the single OWNER row (id 1, already created by 001, so old records stay linked).
-- Staff users have role STAFF and a JSON list of permissions. Never edit 001–003.

ALTER TABLE users ADD COLUMN password_hash TEXT;               -- "pbkdf2-sha256$<iterations>$<salt>$<hash>"
ALTER TABLE users ADD COLUMN permissions TEXT NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN created_at TEXT;
ALTER TABLE users ADD COLUMN last_login_at TEXT;
ALTER TABLE users ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until TEXT;                -- 'YYYY-MM-DD HH:MM:SS' local time

UPDATE users SET created_at = datetime('now','localtime') WHERE created_at IS NULL;

-- Exactly one admin, and it can never be switched off or turned into staff.
CREATE TRIGGER trg_users_one_owner BEFORE INSERT ON users
WHEN NEW.role = 'OWNER' AND EXISTS (SELECT 1 FROM users WHERE role = 'OWNER')
BEGIN
  SELECT RAISE(ABORT, 'ONE_ADMIN_ONLY');
END;

CREATE TRIGGER trg_users_owner_stays BEFORE UPDATE OF role, is_active ON users
WHEN OLD.role = 'OWNER' AND (NEW.role <> 'OWNER' OR NEW.is_active = 0)
BEGIN
  SELECT RAISE(ABORT, 'ADMIN_CANNOT_CHANGE');
END;

CREATE TRIGGER trg_users_staff_role BEFORE UPDATE OF role ON users
WHEN OLD.role <> 'OWNER' AND NEW.role = 'OWNER'
BEGIN
  SELECT RAISE(ABORT, 'ONE_ADMIN_ONLY');
END;

-- At most 5 active staff users. A switched-off user frees a place.
CREATE TRIGGER trg_users_limit_insert BEFORE INSERT ON users
WHEN NEW.role <> 'OWNER' AND NEW.is_active = 1
 AND (SELECT COUNT(*) FROM users WHERE role <> 'OWNER' AND is_active = 1) >= 5
BEGIN
  SELECT RAISE(ABORT, 'USER_LIMIT');
END;

CREATE TRIGGER trg_users_limit_reactivate BEFORE UPDATE OF is_active ON users
WHEN OLD.role <> 'OWNER' AND OLD.is_active = 0 AND NEW.is_active = 1
 AND (SELECT COUNT(*) FROM users WHERE role <> 'OWNER' AND is_active = 1) >= 5
BEGIN
  SELECT RAISE(ABORT, 'USER_LIMIT');
END;

-- Users are never deleted (bills and stock movements point to them); they are switched off.
CREATE TRIGGER trg_users_no_delete BEFORE DELETE ON users
BEGIN
  SELECT RAISE(ABORT, 'USERS_ARE_NOT_DELETED');
END;

-- Hash of the admin recovery key, shown once at setup.
INSERT OR IGNORE INTO settings (key, value) VALUES ('admin_recovery_hash', '');
