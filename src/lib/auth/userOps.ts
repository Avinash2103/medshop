// Writes for users and login bookkeeping. Pure: build a Batch; tested against real SQLite.
import { Batch } from "../../db/batch";
import type { Perm } from "./permissions";

export const MAX_ATTEMPTS = 5;
export const LOCK_SECONDS = 60;

/** First run: the admin takes over the OWNER row created by migration 001 (id 1). */
export function planRegisterAdmin(p: { username: string; displayName: string; passwordHash: string; recoveryHash: string }): Batch {
  const b = new Batch();
  b.add(
    `UPDATE users SET username = $1, display_name = $2, password_hash = $3, is_active = 1, failed_attempts = 0, locked_until = NULL
     WHERE role = 'OWNER' AND (password_hash IS NULL OR password_hash = '')`,
    [p.username.trim(), p.displayName.trim(), p.passwordHash],
  );
  b.add(`INSERT INTO settings (key, value) VALUES ('admin_recovery_hash', $1) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [p.recoveryHash]);
  b.add(`INSERT INTO audit_log (user_id, action, entity, entity_id) SELECT id, 'ADMIN_CREATED', 'users', id FROM users WHERE role = 'OWNER'`);
  return b;
}

export function planCreateUser(p: { username: string; displayName: string; passwordHash: string; perms: Iterable<Perm> }): Batch {
  const b = new Batch();
  b.add(
    `INSERT INTO users (username, display_name, role, password_hash, permissions, is_active, created_at)
     VALUES ($1, $2, 'STAFF', $3, $4, 1, datetime('now','localtime'))`,
    [p.username.trim(), p.displayName.trim(), p.passwordHash, JSON.stringify([...p.perms].sort())],
  );
  b.add(`INSERT INTO audit_log (user_id, action, entity, entity_id, new_value) VALUES (:uid, 'USER_CREATED', 'users', last_insert_rowid(), $1)`, [
    JSON.stringify({ username: p.username, perms: [...p.perms].sort() }),
  ]);
  return b;
}

export function planUpdateUser(p: { id: number; displayName: string; perms: Iterable<Perm>; active: boolean; oldPerms: Iterable<Perm> }): Batch {
  const b = new Batch();
  b.add(`UPDATE users SET display_name = $2, permissions = $3, is_active = $4 WHERE id = $1 AND role = 'STAFF'`, [
    p.id,
    p.displayName.trim(),
    JSON.stringify([...p.perms].sort()),
    p.active ? 1 : 0,
  ]);
  b.add(`INSERT INTO audit_log (user_id, action, entity, entity_id, old_value, new_value) VALUES (:uid, 'USER_UPDATED', 'users', $1, $2, $3)`, [
    p.id,
    JSON.stringify({ perms: [...p.oldPerms].sort() }),
    JSON.stringify({ perms: [...p.perms].sort(), active: p.active }),
  ]);
  return b;
}

/** Admin sets a staff password, a user changes their own, or the recovery key resets the admin's. */
export function planSetPassword(p: { id: number; passwordHash: string; action: "PASSWORD_RESET" | "PASSWORD_CHANGED" | "ADMIN_RECOVERED" }): Batch {
  const b = new Batch();
  b.add(`UPDATE users SET password_hash = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1`, [p.id, p.passwordHash]);
  b.add(`INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1, $2, 'users', $1)`, [p.id, p.action]);
  return b;
}

export function planLoginOk(id: number): Batch {
  const b = new Batch();
  b.add(`UPDATE users SET last_login_at = datetime('now','localtime'), failed_attempts = 0, locked_until = NULL WHERE id = $1`, [id]);
  b.add(`INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1, 'LOGIN', 'users', $1)`, [id]);
  return b;
}

/** A wrong password: after MAX_ATTEMPTS in a row, the user is locked for LOCK_SECONDS. */
export function planLoginFailed(id: number): Batch {
  const b = new Batch();
  b.add(
    `UPDATE users SET failed_attempts = failed_attempts + 1,
       locked_until = CASE WHEN failed_attempts + 1 >= ${MAX_ATTEMPTS}
                           THEN datetime('now','localtime','+${LOCK_SECONDS} seconds') ELSE locked_until END
     WHERE id = $1`,
    [id],
  );
  b.add(`UPDATE users SET failed_attempts = 0 WHERE id = $1 AND failed_attempts >= ${MAX_ATTEMPTS}`, [id]);
  b.add(`INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1, 'LOGIN_FAILED', 'users', $1)`, [id]);
  return b;
}
