import { useCallback, useEffect, useState } from "react";
import { useT } from "../i18n/I18nProvider";
import type { StringKey } from "../i18n/strings";
import { useAuth } from "../app/AuthContext";
import { listUsers, type UserRow } from "../db/users";
import { dbErrorKey } from "../db/errors";
import { hashSecret, MIN_STAFF_PASSWORD, validUsername } from "../lib/auth/password";
import { GROUPS, PERMS, grant, parsePerms, presetPerms, requirementsOf, revoke, type Perm } from "../lib/auth/permissions";
import { planCreateUser, planSetPassword, planUpdateUser } from "../lib/auth/userOps";
import { Banner, Button, Field, PageHeader, TextInput } from "../components/Form";
import { showDate } from "../components/ListTools";

const MAX_STAFF = 5;
export const permLabel = (p: Perm) => `perm_${p.replace(".", "_")}` as StringKey;

interface Draft {
  id: number | null;
  username: string;
  displayName: string;
  password: string;
  active: boolean;
  perms: Set<Perm>;
  oldPerms: Set<Perm>;
}

const EMPTY = (): Draft => ({ id: null, username: "", displayName: "", password: "", active: true, perms: presetPerms("counter"), oldPerms: new Set() });

export function UsersPage() {
  const { t } = useT();
  const { refresh } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const load = useCallback(() => listUsers().then(setUsers).catch(() => {}), []);
  useEffect(() => {
    load();
  }, [load]);

  const staffActive = users.filter((u) => u.role !== "OWNER" && u.is_active).length;
  const full = staffActive >= MAX_STAFF;
  const names = (ps: Perm[]) => ps.map((p) => t(permLabel(p))).join(", ");

  function edit(u: UserRow) {
    const perms = parsePerms(u.permissions);
    setDraft({ id: u.id, username: u.username, displayName: u.display_name, password: "", active: !!u.is_active, perms, oldPerms: perms });
    setNote(null);
    setMsg(null);
  }

  function toggle(p: Perm, on: boolean) {
    if (!draft) return;
    if (on) {
      const r = grant(draft.perms, p);
      setDraft({ ...draft, perms: r.perms });
      setNote(r.added.length ? t("autoAdded", { list: names(r.added) }) : null);
    } else {
      const r = revoke(draft.perms, p);
      setDraft({ ...draft, perms: r.perms });
      setNote(r.removed.length ? t("autoRemoved", { list: names(r.removed) }) : null);
    }
  }

  async function save() {
    if (!draft) return;
    setMsg(null);
    if (!draft.displayName.trim()) return setMsg({ tone: "bad", text: t("errNameMissing") });
    if (!draft.id && !validUsername(draft.username)) return setMsg({ tone: "bad", text: t("errUsernameBad") });
    if ((!draft.id || draft.password) && draft.password.length < MIN_STAFF_PASSWORD) return setMsg({ tone: "bad", text: t("errPwShort") });
    try {
      if (draft.id) {
        await planUpdateUser({ id: draft.id, displayName: draft.displayName, perms: draft.perms, active: draft.active, oldPerms: draft.oldPerms }).run();
        if (draft.password) await planSetPassword({ id: draft.id, passwordHash: await hashSecret(draft.password), action: "PASSWORD_RESET" }).run();
      } else {
        await planCreateUser({ username: draft.username, displayName: draft.displayName, passwordHash: await hashSecret(draft.password), perms: draft.perms }).run();
      }
      setMsg({ tone: "ok", text: t("userSaved") });
      setDraft(null);
      setNote(null);
      await load();
      await refresh();
    } catch (e) {
      const { key, raw } = dbErrorKey(e);
      setMsg({ tone: "bad", text: t(key, { msg: raw }) });
    }
  }

  const isAdminRow = (u: UserRow) => u.role === "OWNER";

  return (
    <div className="space-y-4">
      <PageHeader title={t("users")} sub={t("usersSub", { n: staffActive })}
        actions={<Button kind="primary" disabled={full} onClick={() => { setDraft(EMPTY()); setNote(null); setMsg(null); }}>{t("addUser")}</Button>} />
      {full && <Banner tone="info">{t("userLimit")}</Banner>}
      {msg && <Banner tone={msg.tone}>{msg.text}</Banner>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <ul className="divide-y divide-line self-start rounded-xl border border-line bg-card lg:col-span-2">
          {users.map((u) => (
            <li key={u.id}>
              <button type="button" disabled={isAdminRow(u)} onClick={() => edit(u)}
                className={"flex w-full items-center justify-between px-4 py-3 text-left enabled:hover:bg-paper " + (draft?.id === u.id ? "bg-brand-soft" : "")}>
                <span>
                  <span className="block font-medium">{u.display_name}</span>
                  <span className="text-sm text-ink-soft">{u.username} · {t("colLastLogin")}: {u.last_login_at ? `${showDate(u.last_login_at)} ${u.last_login_at.slice(11, 16)}` : t("never")}</span>
                </span>
                <span className={"rounded px-2 py-0.5 text-sm " + (isAdminRow(u) ? "bg-brand-soft text-brand-ink" : u.is_active ? "bg-paper text-ink" : "bg-bad-soft text-bad")}>
                  {isAdminRow(u) ? t("roleAdmin") : u.is_active ? t("roleStaff") : t("inactive")}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <section className="lg:col-span-3">
          {!draft ? (
            <div className="space-y-2 rounded-xl border border-dashed border-line bg-card p-6 text-ink-soft">
              <p>{t("adminFull")}</p>
              <p>{t("adminOnlyNote")}</p>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-line bg-card p-5">
              <h2 className="text-lg font-semibold">{draft.id ? t("editUserTitle", { name: draft.displayName }) : t("newUserTitle")}</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Field label={t("fDisplayName")} htmlFor="u-name" required>
                  <TextInput id="u-name" value={draft.displayName} onChange={(e) => setDraft({ ...draft, displayName: e.target.value })} maxLength={60} autoFocus />
                </Field>
                <Field label={t("fUsername")} htmlFor="u-user" required hint={draft.id ? undefined : t("usernameHint")}>
                  <TextInput id="u-user" value={draft.username} disabled={!!draft.id} onChange={(e) => setDraft({ ...draft, username: e.target.value.replace(/\s/g, "").toLowerCase() })} maxLength={20} />
                </Field>
                <Field label={draft.id ? t("setPassword") : t("fPassword")} htmlFor="u-pw" required={!draft.id} hint={draft.id ? t("setPasswordHint") : t("pwHintStaff")}>
                  <TextInput id="u-pw" type="password" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} autoComplete="new-password" />
                </Field>
                {draft.id && (
                  <label className="flex items-center gap-2 self-center font-medium">
                    <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} className="h-4 w-4" />
                    {t("activeUser")}
                  </label>
                )}
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="mr-2 font-semibold">{t("permissionsTitle")}</h3>
                  <span className="text-sm text-ink-soft">{t("presetLabel")}:</span>
                  {(["counter", "pharmacist", "all", "none"] as const).map((p) => (
                    <button key={p} type="button" onClick={() => { setDraft({ ...draft, perms: presetPerms(p) }); setNote(null); }}
                      className="rounded-full border border-line px-3 py-1 text-sm hover:border-brand">{t(`preset${p}` as StringKey)}</button>
                  ))}
                </div>
                {note && <div className="mb-2"><Banner tone="info">{note}</Banner></div>}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {GROUPS.map((g) => (
                    <fieldset key={g} className="rounded-lg border border-line p-3">
                      <legend className="px-1 text-sm font-semibold">{t(`grp_${g}` as StringKey)}</legend>
                      {PERMS.filter((p) => p.group === g).map((p) => {
                        const needs = requirementsOf(p.id);
                        return (
                          <div key={p.id} className="flex items-start gap-2 py-1">
                            <input id={`perm-${p.id}`} type="checkbox" className="mt-1 h-4 w-4" checked={draft.perms.has(p.id)} onChange={(e) => toggle(p.id, e.target.checked)}
                              aria-describedby={needs.length ? `perm-${p.id}-needs` : undefined} />
                            <div>
                              <label htmlFor={`perm-${p.id}`}>{t(permLabel(p.id))}</label>
                              {needs.length > 0 && <p id={`perm-${p.id}-needs`} className="text-xs text-ink-soft">{t("needsList", { list: names(needs) })}</p>}
                            </div>
                          </div>
                        );
                      })}
                    </fieldset>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button kind="primary" onClick={save}>{t("saveUser")}</Button>
                <Button onClick={() => { setDraft(null); setNote(null); }}>{t("cancel")}</Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
