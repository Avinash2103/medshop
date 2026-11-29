import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useT } from "../../i18n/I18nProvider";
import { LANGS, type Lang } from "../../i18n/strings";
import { useAuth } from "../../app/AuthContext";
import { useSettings } from "../../app/SettingsContext";
import { adminUser, loginChoices, recoveryHash } from "../../db/users";
import { dbErrorKey } from "../../db/errors";
import { hashSecret, MIN_ADMIN_PASSWORD, newRecoveryKey, normalizeRecoveryKey, validUsername, verifySecret } from "../../lib/auth/password";
import { planRegisterAdmin, planSetPassword } from "../../lib/auth/userOps";
import { Banner, Button, Field, TextInput } from "../../components/Form";
import { CrossLogo } from "../../components/Icons";
import { PrintJob } from "../../components/Print";

/** Centered card used by the setup and login screens. */
function Shell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const { settings } = useSettings();
  return (
    <div className="grid min-h-screen place-items-center bg-paper px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-brand">
            <CrossLogo className="h-9 w-9" />
            <span className="text-xl font-semibold text-ink">{settings.shop_name || "MedShop"}</span>
          </div>
          <select aria-label={t("language")} value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded-md border border-line bg-card px-2 py-1 text-sm">
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </div>
        <section className="rounded-2xl border border-line bg-card p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">{title}</h1>
          {sub && <p className="mt-1 text-ink-soft">{sub}</p>}
          <div className="mt-5">{children}</div>
        </section>
      </div>
    </div>
  );
}

// ---------- First run: create the admin ----------

export function RegisterAdmin({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const [printing, setPrinting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setErr(t("errNameMissing"));
    if (!validUsername(username)) return setErr(t("errUsernameBad"));
    if (pw.length < MIN_ADMIN_PASSWORD) return setErr(t("errPwShort"));
    if (pw !== pw2) return setErr(t("errPwMatch"));
    setBusy(true);
    setErr(null);
    try {
      const recovery = newRecoveryKey();
      await planRegisterAdmin({ username, displayName: name, passwordHash: await hashSecret(pw), recoveryHash: await hashSecret(recovery) }).run();
      setKey(recovery);
    } catch (ex) {
      const { key: k, raw } = dbErrorKey(ex);
      setErr(t(k, { msg: raw }));
    } finally {
      setBusy(false);
    }
  }

  if (key)
    return (
      <Shell title={t("recoveryTitle")} sub={t("recoveryText")}>
        <p className="rounded-xl border-2 border-dashed border-brand bg-brand-soft px-4 py-5 text-center font-mono text-2xl font-bold tracking-wider select-all" data-testid="recovery-key">
          {key}
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <Button onClick={() => setPrinting(true)}>{t("printKey")}</Button>
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="h-4 w-4" />
            {t("recoveryAck")}
          </label>
          <Button kind="primary" disabled={!ack} onClick={onDone}>{t("continueBtn")}</Button>
        </div>
        {printing && (
          <PrintJob paper="A4" onDone={() => setPrinting(false)}>
            <div style={{ fontSize: 16 }}>
              <p style={{ fontWeight: 700 }}>MedShop — {t("recoveryTitle")}</p>
              <p>{t("fUsername")}: {username}</p>
              <p style={{ fontFamily: "monospace", fontSize: 24, margin: "16px 0" }}>{key}</p>
              <p>{t("recoveryText")}</p>
            </div>
          </PrintJob>
        )}
      </Shell>
    );

  return (
    <Shell title={t("regTitle")} sub={t("regSub")}>
      <form onSubmit={submit} className="space-y-4">
        {err && <Banner tone="bad">{err}</Banner>}
        <Field label={t("fOwnerName")} htmlFor="r-name" required>
          <TextInput id="r-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} />
        </Field>
        <Field label={t("fUsername")} htmlFor="r-user" required hint={t("usernameHint")}>
          <TextInput id="r-user" value={username} onChange={(e) => setUsername(e.target.value.replace(/\s/g, "").toLowerCase())} maxLength={20} />
        </Field>
        <Field label={t("fPassword")} htmlFor="r-pw" required hint={t("pwHintAdmin")}>
          <TextInput id="r-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label={t("fPassword2")} htmlFor="r-pw2" required>
          <TextInput id="r-pw2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </Field>
        <Button kind="primary" type="submit" disabled={busy}>{t("regBtn")}</Button>
      </form>
    </Shell>
  );
}

// ---------- Login ----------

export function LoginScreen() {
  const { t } = useT();
  const { login } = useAuth();
  const [choices, setChoices] = useState<{ username: string; display_name: string }[]>([]);
  const [username, setUsername] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recover, setRecover] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loginChoices().then((c) => {
      setChoices(c);
      if (c.length === 1) setUsername(c[0].username);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (username) pwRef.current?.focus();
  }, [username]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username || !pw || busy) return;
    setBusy(true);
    setErr(null);
    setHint(null);
    try {
      const r = await login(username, pw);
      if (!r.ok) {
        setPw("");
        if (r.reason === "locked") setErr(t("errLocked", { s: r.seconds }));
        else if (r.reason === "inactive") setErr(t("errInactive"));
        else {
          setErr(t("errLogin"));
          if (r.triesLeft !== null && r.triesLeft <= 3) setHint(t("triesLeft", { n: r.triesLeft }));
        }
        pwRef.current?.focus();
      }
    } catch (ex) {
      setErr(String(ex));
    } finally {
      setBusy(false);
    }
  }

  if (recover) return <RecoverAdmin onBack={(msg) => { setRecover(false); setDone(msg); }} />;

  return (
    <Shell title={t("loginTitle")}>
      <form onSubmit={submit} className="space-y-4">
        {done && <Banner tone="ok">{done}</Banner>}
        {err && <Banner tone="bad">{err}{hint ? ` ${hint}` : ""}</Banner>}
        {choices.length > 1 && (
          <div>
            <div className="mb-2 text-sm font-medium">{t("whoIs")}</div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("whoIs")}>
              {choices.map((c) => (
                <button key={c.username} type="button" role="radio" aria-checked={username === c.username} onClick={() => setUsername(c.username)}
                  className={"rounded-full border px-4 py-2 font-medium " + (username === c.username ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}>
                  {c.display_name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label={t("fUsername")} htmlFor="l-user">
          <TextInput id="l-user" value={username} onChange={(e) => setUsername(e.target.value.trim().toLowerCase())} autoFocus={!username} autoComplete="username" />
        </Field>
        <Field label={t("fPassword")} htmlFor="l-pw">
          <TextInput id="l-pw" ref={pwRef} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
        </Field>
        <Button kind="primary" type="submit" disabled={busy || !username || !pw}>{t("loginBtn")}</Button>
        <div className="space-y-1 border-t border-line pt-3 text-sm">
          <button type="button" className="text-brand hover:underline" onClick={() => setRecover(true)}>{t("forgotAdmin")}</button>
          <p className="text-ink-soft">{t("staffForgot")}</p>
        </div>
      </form>
    </Shell>
  );
}

function RecoverAdmin({ onBack }: { onBack: (msg: string | null) => void }) {
  const { t } = useT();
  const [key, setKey] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < MIN_ADMIN_PASSWORD) return setErr(t("errPwShort"));
    if (pw !== pw2) return setErr(t("errPwMatch"));
    setBusy(true);
    setErr(null);
    try {
      const [h, admin] = await Promise.all([recoveryHash(), adminUser()]);
      if (!admin || !(await verifySecret(normalizeRecoveryKey(key), h))) {
        setErr(t("errRecovery"));
        return;
      }
      await planSetPassword({ id: admin.id, passwordHash: await hashSecret(pw), action: "ADMIN_RECOVERED" }).run();
      onBack(t("recoverDone"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title={t("recoverTitle")} sub={t("recoverSub")}>
      <form onSubmit={submit} className="space-y-4">
        {err && <Banner tone="bad">{err}</Banner>}
        <Field label={t("fRecoveryKey")} htmlFor="rc-key">
          <TextInput id="rc-key" value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} autoFocus placeholder="XXXXX-XXXXX-XXXXX-XXXXX" className="font-mono" />
        </Field>
        <Field label={t("fNewPw")} htmlFor="rc-pw" hint={t("pwHintAdmin")}>
          <TextInput id="rc-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label={t("fPassword2")} htmlFor="rc-pw2">
          <TextInput id="rc-pw2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </Field>
        <div className="flex gap-2">
          <Button kind="primary" type="submit" disabled={busy}>{t("recoverBtn")}</Button>
          <Button onClick={() => onBack(null)}>{t("backToLogin")}</Button>
        </div>
      </form>
    </Shell>
  );
}
