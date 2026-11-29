import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useT } from "../i18n/I18nProvider";
import type { StringKey } from "../i18n/strings";
import { useAuth } from "../app/AuthContext";
import { getUser } from "../db/users";
import { hashSecret, MIN_ADMIN_PASSWORD, MIN_STAFF_PASSWORD, verifySecret } from "../lib/auth/password";
import { GROUPS, PERMS } from "../lib/auth/permissions";
import { planSetPassword } from "../lib/auth/userOps";
import { Banner, Button, Field, PageHeader, TextInput } from "../components/Form";
import { permLabel } from "./UsersPage";

/** Every user: change own password and see what they are allowed to do. */
export function AccountPage() {
  const { t } = useT();
  const { user } = useAuth();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  if (!user) return null;
  const min = user.isAdmin ? MIN_ADMIN_PASSWORD : MIN_STAFF_PASSWORD;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const row = await getUser(user.id);
    if (!(await verifySecret(cur, row?.password_hash))) return setMsg({ tone: "bad", text: t("errCurrentPw") });
    if (pw.length < min) return setMsg({ tone: "bad", text: t("errPwShort") });
    if (pw !== pw2) return setMsg({ tone: "bad", text: t("errPwMatch") });
    await planSetPassword({ id: user.id, passwordHash: await hashSecret(pw), action: "PASSWORD_CHANGED" }).run();
    setCur("");
    setPw("");
    setPw2("");
    setMsg({ tone: "ok", text: t("pwChanged") });
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("myAccount")} sub={`${user.displayName} · ${user.username} · ${user.isAdmin ? t("roleAdmin") : t("roleStaff")}`}
        actions={user.isAdmin ? <Link to="/users" className="self-center text-brand hover:underline">{t("users")} →</Link> : undefined} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-card p-5">
          <h2 className="font-semibold">{t("changePassword")}</h2>
          {msg && <Banner tone={msg.tone}>{msg.text}</Banner>}
          <Field label={t("fCurrentPw")} htmlFor="a-cur"><TextInput id="a-cur" type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></Field>
          <Field label={t("fNewPw")} htmlFor="a-pw" hint={user.isAdmin ? t("pwHintAdmin") : t("pwHintStaff")}><TextInput id="a-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <Field label={t("fPassword2")} htmlFor="a-pw2"><TextInput id="a-pw2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
          <Button kind="primary" type="submit">{t("changePassword")}</Button>
        </form>
        <section className="rounded-xl border border-line bg-card p-5">
          <h2 className="mb-2 font-semibold">{t("yourAccess")}</h2>
          {user.isAdmin ? <p className="text-ink-soft">{t("adminFull")}</p> : (
            <ul className="space-y-3">
              {GROUPS.map((g) => {
                const mine = PERMS.filter((p) => p.group === g && user.perms.has(p.id));
                if (!mine.length) return null;
                return (
                  <li key={g}>
                    <div className="text-sm font-semibold text-ink-soft">{t(`grp_${g}` as StringKey)}</div>
                    <ul className="list-disc pl-5">{mine.map((p) => <li key={p.id}>{t(permLabel(p.id))}</li>)}</ul>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
