// Passwords are never stored, only a salted PBKDF2-SHA256 hash (Web Crypto, built into the app's browser engine).
// Stored form: "pbkdf2-sha256$<iterations>$<salt base64>$<hash base64>".

const ITERATIONS = 150_000;
const enc = new TextEncoder();

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function derive(secret: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashSecret(secret: string, iterations = ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(secret, salt, iterations);
  return `pbkdf2-sha256$${iterations}$${b64(salt)}$${b64(hash)}`;
}

export async function verifySecret(secret: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [algo, it, salt, hash] = stored.split("$");
  if (algo !== "pbkdf2-sha256" || !it || !salt || !hash) return false;
  const want = unb64(hash);
  const got = await derive(secret, unb64(salt), Number(it));
  if (got.length !== want.length) return false;
  let diff = 0; // compare every byte, so timing does not reveal where it differs
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

/** Recovery key like "K7QX2-M9RDP-4HWNT-ZC3VA": no 0/O or 1/I/L, easy to copy by hand. */
export function newRecoveryKey(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]);
  return [0, 5, 10, 15].map((i) => chars.slice(i, i + 5).join("")).join("-");
}

/** Users type keys in any case and with or without dashes and spaces. */
export function normalizeRecoveryKey(k: string): string {
  const c = k.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 20 ? [0, 5, 10, 15].map((i) => c.slice(i, i + 5)).join("-") : c;
}

export const MIN_ADMIN_PASSWORD = 6;
export const MIN_STAFF_PASSWORD = 4;

/** 3–20 letters, numbers, dot or underscore. */
export function validUsername(u: string): boolean {
  return /^[A-Za-z0-9._]{3,20}$/.test(u);
}
