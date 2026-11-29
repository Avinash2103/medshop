// What a staff user may do. The admin can do everything; settings, backup and users are admin-only.
// Some permissions need others to make sense ("cancel bills" needs "see old bills"), so granting one
// grants what it needs, and removing one removes what depends on it.

export type Perm =
  | "bill.create"
  | "bill.discount"
  | "bill.credit"
  | "bill.view"
  | "bill.return"
  | "bill.cancel"
  | "purchase.create"
  | "purchase.view"
  | "purchase.cancel"
  | "stock.view"
  | "item.edit"
  | "stock.adjust"
  | "expiry.manage"
  | "import.data"
  | "party.view"
  | "party.edit"
  | "payment.record"
  | "reports.view";

export type PermGroup = "billing" | "purchase" | "stock" | "parties" | "reports";

export interface PermDef {
  id: Perm;
  group: PermGroup;
  needs: Perm[];
}

export const PERMS: PermDef[] = [
  { id: "bill.create", group: "billing", needs: [] },
  { id: "bill.discount", group: "billing", needs: ["bill.create"] },
  { id: "bill.credit", group: "billing", needs: ["bill.create", "party.view"] },
  { id: "bill.view", group: "billing", needs: [] },
  { id: "bill.return", group: "billing", needs: ["bill.view"] },
  { id: "bill.cancel", group: "billing", needs: ["bill.view"] },
  { id: "purchase.create", group: "purchase", needs: ["stock.view", "party.view"] },
  { id: "purchase.view", group: "purchase", needs: [] },
  { id: "purchase.cancel", group: "purchase", needs: ["purchase.view"] },
  { id: "stock.view", group: "stock", needs: [] },
  { id: "item.edit", group: "stock", needs: ["stock.view"] },
  { id: "stock.adjust", group: "stock", needs: ["stock.view"] },
  { id: "expiry.manage", group: "stock", needs: ["stock.view", "party.view"] },
  { id: "import.data", group: "stock", needs: ["item.edit", "party.edit"] },
  { id: "party.view", group: "parties", needs: [] },
  { id: "party.edit", group: "parties", needs: ["party.view"] },
  { id: "payment.record", group: "parties", needs: ["party.view"] },
  { id: "reports.view", group: "reports", needs: [] },
];

export const GROUPS: PermGroup[] = ["billing", "purchase", "stock", "parties", "reports"];

const BY_ID = new Map(PERMS.map((p) => [p.id, p]));
export const ALL_PERMS: Perm[] = PERMS.map((p) => p.id);

export function isPerm(x: string): x is Perm {
  return BY_ID.has(x as Perm);
}

/** Everything `p` needs, directly or through other permissions. */
export function requirementsOf(p: Perm): Perm[] {
  const out = new Set<Perm>();
  const walk = (q: Perm) => {
    for (const n of BY_ID.get(q)?.needs ?? []) {
      if (!out.has(n)) {
        out.add(n);
        walk(n);
      }
    }
  };
  walk(p);
  return [...out];
}

/** Everything that stops working without `p`. */
export function dependentsOf(p: Perm): Perm[] {
  return ALL_PERMS.filter((q) => q !== p && requirementsOf(q).includes(p));
}

/** Turn one permission on: also turns on what it needs. Returns the new set and what was added automatically. */
export function grant(current: Iterable<Perm>, p: Perm): { perms: Set<Perm>; added: Perm[] } {
  const perms = new Set(current);
  const added = [p, ...requirementsOf(p)].filter((x) => !perms.has(x) && x !== p);
  perms.add(p);
  for (const x of added) perms.add(x);
  return { perms, added };
}

/** Turn one permission off: also turns off what depends on it. */
export function revoke(current: Iterable<Perm>, p: Perm): { perms: Set<Perm>; removed: Perm[] } {
  const perms = new Set(current);
  const removed = dependentsOf(p).filter((x) => perms.has(x));
  perms.delete(p);
  for (const x of removed) perms.delete(x);
  return { perms, removed };
}

/** Make any saved list consistent: unknown names dropped, requirements filled in. */
export function normalize(list: unknown): Set<Perm> {
  let perms = new Set<Perm>();
  if (Array.isArray(list)) for (const x of list) if (typeof x === "string" && isPerm(x)) perms = grant(perms, x).perms;
  return perms;
}

export function parsePerms(json: string | null | undefined): Set<Perm> {
  try {
    return normalize(JSON.parse(json || "[]"));
  } catch {
    return new Set();
  }
}

/** Quick starting points; the admin can adjust any box afterwards. */
export const PRESETS: Record<"counter" | "pharmacist" | "all" | "none", Perm[]> = {
  counter: ["bill.create", "bill.view", "stock.view"],
  pharmacist: ["bill.create", "bill.discount", "bill.view", "bill.return", "purchase.create", "purchase.view", "item.edit", "expiry.manage", "party.view", "reports.view"],
  all: ALL_PERMS,
  none: [],
};

export function presetPerms(name: keyof typeof PRESETS): Set<Perm> {
  return normalize(PRESETS[name]);
}

/** Which permission each screen needs. `admin` = admin only. */
export const ROUTE_PERM: Record<string, Perm | "admin" | null> = {
  "/": null,
  "/bill": "bill.create",
  "/bills": "bill.view",
  "/purchase": "purchase.create",
  "/purchases": "purchase.view",
  "/stock": "stock.view",
  "/low-stock": "stock.view",
  "/expiry": "expiry.manage",
  "/suppliers": "party.view",
  "/customers": "party.view",
  "/import": "import.data",
  "/reports": "reports.view",
  "/settings": "admin",
  "/users": "admin",
  "/account": null,
};
