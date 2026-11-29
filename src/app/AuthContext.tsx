import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { setSessionUser } from "../db/batch";
import { hasDatabase } from "../db";
import { findUser, getUser, lockSecondsLeft, type UserRow } from "../db/users";
import { verifySecret } from "../lib/auth/password";
import { ALL_PERMS, parsePerms, ROUTE_PERM, type Perm } from "../lib/auth/permissions";
import { MAX_ATTEMPTS, planLoginFailed, planLoginOk } from "../lib/auth/userOps";

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  perms: Set<Perm>;
}

export type LoginResult =
  | { ok: true }
  | { ok: false; reason: "bad"; triesLeft: number | null }
  | { ok: false; reason: "locked"; seconds: number }
  | { ok: false; reason: "inactive" };

interface Ctx {
  user: SessionUser | null;
  login: (username: string, password: string) => Promise<LoginResult>;
  logout: () => void;
  can: (p: Perm) => boolean;
  canOpen: (path: string) => boolean;
  refresh: () => Promise<void>;
}

const AuthCtx = createContext<Ctx | null>(null);

function toSession(u: UserRow): SessionUser {
  const isAdmin = u.role === "OWNER";
  return { id: u.id, username: u.username, displayName: u.display_name, isAdmin, perms: isAdmin ? new Set(ALL_PERMS) : parsePerms(u.permissions) };
}

// In a plain browser (no desktop app, no database) the screens are shown as admin, for design work only.
const BROWSER_PREVIEW: SessionUser = { id: 1, username: "preview", displayName: "Preview", isAdmin: true, perms: new Set(ALL_PERMS) };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(hasDatabase() ? null : BROWSER_PREVIEW);

  const login = useCallback(async (username: string, password: string): Promise<LoginResult> => {
    const u = await findUser(username);
    // Same answer for unknown user and wrong password, so names cannot be guessed.
    if (!u || !u.password_hash) return { ok: false, reason: "bad", triesLeft: null };
    const locked = await lockSecondsLeft(u.id);
    if (locked > 0) return { ok: false, reason: "locked", seconds: locked };
    if (!(await verifySecret(password, u.password_hash))) {
      await planLoginFailed(u.id).run();
      const after = await lockSecondsLeft(u.id);
      if (after > 0) return { ok: false, reason: "locked", seconds: after };
      return { ok: false, reason: "bad", triesLeft: MAX_ATTEMPTS - (u.failed_attempts + 1) };
    }
    if (!u.is_active) return { ok: false, reason: "inactive" };
    await planLoginOk(u.id).run();
    setSessionUser(u.id);
    setUser(toSession(u));
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!user || !hasDatabase()) return;
    const u = await getUser(user.id);
    if (!u || !u.is_active) setUser(null);
    else setUser(toSession(u));
  }, [user]);

  const value = useMemo<Ctx>(() => {
    const can = (p: Perm) => !!user && (user.isAdmin || user.perms.has(p));
    const canOpen = (path: string) => {
      if (!user) return false;
      const root = "/" + (path.split("/").filter(Boolean)[0] ?? "");
      const need = ROUTE_PERM[root];
      if (need === undefined || need === null) return true;
      if (need === "admin") return user.isAdmin;
      return can(need);
    };
    return { user, login, logout, can, canOpen, refresh };
  }, [user, login, logout, refresh]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
