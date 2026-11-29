import { query, queryOne } from "./index";

export interface UserRow {
  id: number;
  username: string;
  display_name: string;
  role: "OWNER" | "STAFF" | "PHARMACIST";
  is_active: number;
  permissions: string;
  password_hash: string | null;
  last_login_at: string | null;
  failed_attempts: number;
  locked_until: string | null;
  created_at: string | null;
}

/** True once the admin account has a password (first-run setup done). */
export async function adminExists(): Promise<boolean> {
  const r = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'OWNER' AND password_hash IS NOT NULL AND password_hash <> ''");
  return (r?.n ?? 0) > 0;
}

export async function findUser(username: string): Promise<UserRow | null> {
  return queryOne<UserRow>("SELECT * FROM users WHERE username = $1", [username.trim()]);
}

export async function getUser(id: number): Promise<UserRow | null> {
  return queryOne<UserRow>("SELECT * FROM users WHERE id = $1", [id]);
}

export async function listUsers(): Promise<UserRow[]> {
  return query<UserRow>("SELECT * FROM users WHERE password_hash IS NOT NULL ORDER BY role = 'OWNER' DESC, is_active DESC, display_name");
}

/** Names on the login screen, so staff tap their name instead of typing it. */
export async function loginChoices(): Promise<{ username: string; display_name: string }[]> {
  return query("SELECT username, display_name FROM users WHERE is_active = 1 AND password_hash IS NOT NULL ORDER BY role = 'OWNER' DESC, display_name");
}

export async function activeStaffCount(): Promise<number> {
  const r = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role <> 'OWNER' AND is_active = 1");
  return r?.n ?? 0;
}

/** Seconds left on a lock, using the database clock (same clock that set it). */
export async function lockSecondsLeft(id: number): Promise<number> {
  const r = await queryOne<{ s: number | null }>(
    "SELECT CAST(strftime('%s', locked_until) - strftime('%s', datetime('now','localtime')) AS INTEGER) AS s FROM users WHERE id = $1 AND locked_until IS NOT NULL",
    [id],
  );
  return Math.max(0, r?.s ?? 0);
}

export async function recoveryHash(): Promise<string> {
  const r = await queryOne<{ value: string }>("SELECT value FROM settings WHERE key = 'admin_recovery_hash'");
  return r?.value ?? "";
}

export async function adminUser(): Promise<UserRow | null> {
  return queryOne<UserRow>("SELECT * FROM users WHERE role = 'OWNER'");
}

export async function userNames(): Promise<Record<number, string>> {
  const rows = await query<{ id: number; display_name: string }>("SELECT id, display_name FROM users");
  return Object.fromEntries(rows.map((r) => [r.id, r.display_name]));
}
