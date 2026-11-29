import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useT } from "../i18n/I18nProvider";
import { useAuth } from "../app/AuthContext";

/** Shows the screen only if the logged-in user may open it (see ROUTE_PERM). */
export function Guard({ children }: { children: ReactNode }) {
  const { canOpen } = useAuth();
  const { pathname } = useLocation();
  const { t } = useT();
  if (canOpen(pathname)) return <>{children}</>;
  return (
    <div className="rounded-xl border border-line bg-card p-10 text-center" role="alert">
      <h1 className="text-2xl font-semibold">{t("noAccessTitle")}</h1>
      <p className="mt-2 text-ink-soft">{t("noAccessText")}</p>
      <Link to="/" className="mt-6 inline-block rounded-lg bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-ink">{t("home")}</Link>
    </div>
  );
}
