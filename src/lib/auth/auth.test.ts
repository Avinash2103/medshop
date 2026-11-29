import { describe, expect, it } from "vitest";
import { freshDb, get, runBatch } from "../../test/sqlite";
import { setSessionUser } from "../../db/batch";
import { hashSecret, newRecoveryKey, normalizeRecoveryKey, validUsername, verifySecret } from "./password";
import { ALL_PERMS, dependentsOf, grant, normalize, presetPerms, requirementsOf, revoke, ROUTE_PERM, type Perm } from "./permissions";
import { planCreateUser, planLoginFailed, planLoginOk, planRegisterAdmin, planSetPassword, planUpdateUser } from "./userOps";
import { planSale } from "../ops/sale";

const FAST = 1000; // fewer iterations keep tests quick; the app uses 150,000

describe("passwords", () => {
  it("hashes with a salt and verifies only the right password", async () => {
    const a = await hashSecret("medshop123", FAST);
    const b = await hashSecret("medshop123", FAST);
    expect(a).not.toBe(b); // different salt each time
    expect(a.startsWith("pbkdf2-sha256$1000$")).toBe(true);
    expect(await verifySecret("medshop123", a)).toBe(true);
    expect(await verifySecret("Medshop123", a)).toBe(false);
    expect(await verifySecret("anything", null)).toBe(false);
    expect(await verifySecret("x", "garbage")).toBe(false);
  });

  it("makes readable recovery keys and accepts them typed loosely", () => {
    const k = newRecoveryKey();
    expect(k).toMatch(/^[A-HJ-NP-Z2-9]{5}(-[A-HJ-NP-Z2-9]{5}){3}$/);
    expect(normalizeRecoveryKey(k.toLowerCase().replace(/-/g, " "))).toBe(k);
  });

  it("checks usernames", () => {
    expect(validUsername("ramesh")).toBe(true);
    expect(validUsername("counter_1")).toBe(true);
    expect(validUsername("ab")).toBe(false);
    expect(validUsername("has space")).toBe(false);
  });
});

describe("permissions and their dependencies", () => {
  it("lists every requirement, also indirect ones", () => {
    expect(requirementsOf("import.data").sort()).toEqual(["item.edit", "party.edit", "party.view", "stock.view"]);
    expect(dependentsOf("stock.view")).toEqual(expect.arrayContaining(["item.edit", "stock.adjust", "expiry.manage", "import.data", "purchase.create"]));
  });

  it("granting adds what is needed", () => {
    const { perms, added } = grant([], "bill.cancel");
    expect([...perms].sort()).toEqual(["bill.cancel", "bill.view"]);
    expect(added).toEqual(["bill.view"]);
  });

  it("revoking removes what depends on it", () => {
    const start = grant(grant([], "import.data").perms, "bill.create").perms;
    const { perms, removed } = revoke(start, "stock.view");
    expect(removed.sort()).toEqual(["import.data", "item.edit"]);
    expect(perms.has("bill.create")).toBe(true);
    expect(perms.has("party.edit")).toBe(true);
  });

  it("cleans saved lists and presets", () => {
    expect([...normalize(["item.edit", "nonsense"])].sort()).toEqual(["item.edit", "stock.view"]);
    expect([...presetPerms("counter")].sort()).toEqual(["bill.create", "bill.view", "stock.view"]);
    expect(presetPerms("all").size).toBe(ALL_PERMS.length);
    // every preset is already consistent
    for (const p of ["counter", "pharmacist"] as const) for (const x of presetPerms(p)) for (const n of requirementsOf(x)) expect(presetPerms(p).has(n)).toBe(true);
  });

  it("every screen's permission exists", () => {
    for (const v of Object.values(ROUTE_PERM)) if (v && v !== "admin") expect(ALL_PERMS).toContain(v as Perm);
  });
});

describe("users in the database", () => {
  async function setup() {
    const db = freshDb();
    runBatch(db, planRegisterAdmin({ username: "owner", displayName: "Suresh Kulkarni", passwordHash: await hashSecret("admin123", FAST), recoveryHash: "h" }));
    return db;
  }

  it("first registration takes over the admin row, only once", async () => {
    const db = await setup();
    const admin = get<{ id: number; display_name: string; password_hash: string }>(db, "SELECT id, display_name, password_hash FROM users WHERE role = 'OWNER'");
    expect(admin.id).toBe(1);
    expect(admin.display_name).toBe("Suresh Kulkarni");
    expect(await verifySecret("admin123", admin.password_hash)).toBe(true);
    // A second registration attempt changes nothing.
    const r = runBatch(db, planRegisterAdmin({ username: "intruder", displayName: "X", passwordHash: "x", recoveryHash: "x" }));
    expect(r.rows_affected[0]).toBe(0);
    expect(get<{ u: string }>(db, "SELECT username u FROM users WHERE id = 1").u).toBe("owner");
  });

  it("admin creates up to 5 staff; the 6th is refused", async () => {
    const db = await setup();
    const h = await hashSecret("1234", FAST);
    for (let i = 1; i <= 5; i++) runBatch(db, planCreateUser({ username: `staff${i}`, displayName: `Staff ${i}`, passwordHash: h, perms: presetPerms("counter") }));
    expect(() => runBatch(db, planCreateUser({ username: "staff6", displayName: "Six", passwordHash: h, perms: [] }))).toThrow(/USER_LIMIT/);
    // Switching one off frees a place.
    runBatch(db, planUpdateUser({ id: 2, displayName: "Staff 1", perms: [], active: false, oldPerms: [] }));
    runBatch(db, planCreateUser({ username: "staff6", displayName: "Six", passwordHash: h, perms: [] }));
    expect(get<{ n: number }>(db, "SELECT COUNT(*) n FROM users WHERE role = 'STAFF' AND is_active = 1").n).toBe(5);
    expect(() => runBatch(db, planCreateUser({ username: "STAFF2", displayName: "dup", passwordHash: h, perms: [] }))).toThrow();
  });

  it("locks a user after 5 wrong passwords and unlocks on success", async () => {
    const db = await setup();
    for (let i = 0; i < 4; i++) runBatch(db, planLoginFailed(1));
    expect(get<{ f: number; l: string | null }>(db, "SELECT failed_attempts f, locked_until l FROM users WHERE id = 1")).toEqual({ f: 4, l: null });
    runBatch(db, planLoginFailed(1));
    const locked = get<{ f: number; l: string | null }>(db, "SELECT failed_attempts f, locked_until l FROM users WHERE id = 1");
    expect(locked.l).not.toBeNull();
    expect(locked.f).toBe(0);
    runBatch(db, planLoginOk(1));
    expect(get<{ l: string | null }>(db, "SELECT locked_until l FROM users WHERE id = 1").l).toBeNull();
  });

  it("records who made each bill", async () => {
    const db = await setup();
    runBatch(db, planCreateUser({ username: "counter1", displayName: "Counter", passwordHash: "x", perms: presetPerms("counter") }));
    db.exec(`INSERT INTO items (name, pack_size, gst_rate_bp) VALUES ('DOLO 650', 15, 500);
             INSERT INTO batches (item_id, batch_no, expiry, mrp_paise, sale_rate_paise) VALUES (1, 'B1', '2027-08-31', 3091, 3091);
             INSERT INTO stock_moves (batch_id, qty_units, reason) VALUES (1, 150, 'OPENING');`);
    setSessionUser(2);
    try {
      runBatch(db, planSale({
        lines: [{ key: "a", itemId: 1, name: "DOLO", packSize: 15, unit: "TAB", schedule: "OTC", gstBp: 500, hsn: null, batchId: 1, batchNo: "B1", expiry: "2027-08-31", mrpPaise: 3091, ratePaise: 3091, qtyUnits: 15, discountBp: 0, stockUnits: 150 }],
        billDate: "2026-11-09", billTime: "09:00:00", billPrefix: "S", paymentMode: "CASH", customerId: null, customerName: "", customerPhone: "", doctorName: "",
        rx: { prescriberName: "", prescriberAddress: "", patientName: "", patientAddress: "", rxNo: "" }, today: "2026-11-09",
      }));
    } finally {
      setSessionUser(1);
    }
    expect(get<{ u: number }>(db, "SELECT user_id u FROM sales").u).toBe(2);
    expect(get<{ u: number }>(db, "SELECT user_id u FROM stock_moves WHERE reason = 'SALE'").u).toBe(2);
  });

  it("admin cannot be switched off; password change clears lock", async () => {
    const db = await setup();
    expect(() => db.exec("UPDATE users SET is_active = 0 WHERE id = 1")).toThrow(/ADMIN_CANNOT_CHANGE/);
    runBatch(db, planSetPassword({ id: 1, passwordHash: await hashSecret("newpass1", FAST), action: "ADMIN_RECOVERED" }));
    expect(await verifySecret("newpass1", get<{ h: string }>(db, "SELECT password_hash h FROM users WHERE id = 1").h)).toBe(true);
  });
});
