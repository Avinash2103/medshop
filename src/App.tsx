import { useEffect, useState } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { I18nProvider } from "./i18n/I18nProvider";
import type { Lang } from "./i18n/strings";
import { SettingsProvider, nearDaysOf, useSettings, type AppSettings } from "./app/SettingsContext";
import { AuthProvider, useAuth } from "./app/AuthContext";
import { LoginScreen, RegisterAdmin } from "./pages/auth/AuthScreens";
import { UsersPage } from "./pages/UsersPage";
import { AccountPage } from "./pages/AccountPage";
import { Guard } from "./components/Guard";
import { adminExists } from "./db/users";
import { AppShell } from "./components/AppShell";
import { Home } from "./pages/Home";
import { ItemsPage } from "./pages/ItemsPage";
import { ItemEditPage } from "./pages/ItemEditPage";
import { PartiesPage } from "./pages/PartiesPage";
import { ImportPage } from "./pages/ImportPage";
import { BillingPage } from "./pages/BillingPage";
import { BillsPage } from "./pages/BillsPage";
import { BillViewPage } from "./pages/BillViewPage";
import { PurchasePage } from "./pages/PurchasePage";
import { PurchasesPage, PurchaseViewPage } from "./pages/PurchasesPage";
import { ExpiryPage } from "./pages/ExpiryPage";
import { LowStockPage } from "./pages/LowStockPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { hasDatabase } from "./db";
import { getSettings } from "./db/repo";

type Boot = { status: "loading" } | { status: "ready"; settings: AppSettings } | { status: "error"; msg: string };

export default function App() {
  const [boot, setBoot] = useState<Boot>({ status: "loading" });

  useEffect(() => {
    if (!hasDatabase()) {
      setBoot({ status: "ready", settings: {} });
      return;
    }
    // First open runs the migrations, so this also creates or upgrades the database.
    getSettings()
      .then((settings) => setBoot({ status: "ready", settings: settings as AppSettings }))
      .catch((e) => setBoot({ status: "error", msg: String(e) }));
  }, []);

  if (boot.status === "loading") {
    return <div className="grid min-h-screen place-items-center text-ink-soft">MedShop…</div>;
  }
  if (boot.status === "error") {
    return (
      <div role="alert" className="m-10 rounded-xl bg-bad-soft p-6 text-bad">
        Database error: {boot.msg}
      </div>
    );
  }

  const lang = (["en", "hi", "mr"].includes(boot.settings.language ?? "") ? boot.settings.language : "hi") as Lang;
  return (
    <SettingsProvider initial={boot.settings}>
      <I18nProvider initial={lang}>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </I18nProvider>
    </SettingsProvider>
  );
}

/** No admin yet → create one. Not logged in → login screen. Otherwise the app. */
function AuthGate() {
  const { user } = useAuth();
  const [hasAdmin, setHasAdmin] = useState<boolean | null>(hasDatabase() ? null : true);
  useEffect(() => {
    if (hasDatabase()) adminExists().then(setHasAdmin).catch(() => setHasAdmin(true));
  }, []);
  if (hasAdmin === null) return <div className="grid min-h-screen place-items-center text-ink-soft">MedShop…</div>;
  if (!hasAdmin) return <RegisterAdmin onDone={() => setHasAdmin(true)} />;
  if (!user) return <LoginScreen />;
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}

function AppRoutes() {
  const { settings } = useSettings();
  const nearDays = nearDaysOf(settings);

  // Daily safety copy. Runs in the background; a failure never blocks the counter.
  useEffect(() => {
    if (hasDatabase()) invoke("backup_auto", { dir: settings.backup_dir?.trim() || null }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Routes>
      <Route element={<AppShell shopName={settings.shop_name ?? ""} />}>
        <Route index element={<Home nearDays={nearDays} />} />
        <Route path="bill" element={<Guard><BillingPage /></Guard>} />
        <Route path="bills" element={<Guard><BillsPage /></Guard>} />
        <Route path="bills/:id" element={<Guard><BillViewPage /></Guard>} />
        <Route path="purchase" element={<Guard><PurchasePage /></Guard>} />
        <Route path="purchases" element={<Guard><PurchasesPage /></Guard>} />
        <Route path="purchases/:id" element={<Guard><PurchaseViewPage /></Guard>} />
        <Route path="stock" element={<Guard><ItemsPage /></Guard>} />
        <Route path="stock/items/:id" element={<Guard><ItemEditPage /></Guard>} />
        <Route path="low-stock" element={<Guard><LowStockPage /></Guard>} />
        <Route path="suppliers" element={<Guard><PartiesPage table="suppliers" /></Guard>} />
        <Route path="customers" element={<Guard><PartiesPage table="customers" /></Guard>} />
        <Route path="import" element={<Guard><ImportPage /></Guard>} />
        <Route path="expiry" element={<Guard><ExpiryPage /></Guard>} />
        <Route path="reports" element={<Guard><ReportsPage /></Guard>} />
        <Route path="settings" element={<Guard><SettingsPage /></Guard>} />
        <Route path="users" element={<Guard><UsersPage /></Guard>} />
        <Route path="account" element={<AccountPage />} />
        <Route path="*" element={<Home nearDays={nearDays} />} />
      </Route>
    </Routes>
  );
}
