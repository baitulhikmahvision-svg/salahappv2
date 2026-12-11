import "server-only";

import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "@/lib/db";
import { readSessionCookie } from "@/lib/http";

const scryptAsync = promisify(scrypt);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16).toString("base64url");
  const key = (await scryptAsync(secret, salt, 32)) as Buffer;
  return `scrypt$${salt}$${key.toString("base64url")}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [algo, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const key = (await scryptAsync(secret, salt, 32)) as Buffer;
  const expected = Buffer.from(hash, "base64url");
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}

export function generateCode(): string {
  const bytes = randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i += 1) raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function normalizeCode(input: string): string {
  return input.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function cleanPassword(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length < 8 || value.length > 72) return null;
  return value;
}

export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) return null;
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(name)) return null;
  return name;
}

type SessionRow = {
  role: string;
  student_id: string | null;
  name: string | null;
  active: boolean | null;
};

export type SessionViewer =
  | { role: "president" }
  | { role: "student"; studentId: string; name: string };

export async function viewerFromRequest(request: Request): Promise<SessionViewer | null> {
  const token = readSessionCookie(request);
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  await sql("delete from sessions where expires_at < now()");
  const rows = await sql<SessionRow>(
    `select s.role, s.student_id, st.name, st.active
     from sessions s
     left join students st on st.id = s.student_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row) return null;
  if (row.role === "president") return { role: "president" };
  if (row.role === "student" && row.student_id && row.name && row.active) {
    return { role: "student", studentId: row.student_id, name: row.name };
  }
  return null;
}

export async function openSession(role: "president" | "student", studentId: string | null): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await sql(
    "insert into sessions (token_hash, role, student_id, expires_at) values ($1, $2, $3, $4)",
    [tokenHash, role, studentId, expires],
  );
  return token;
}

export async function closeSession(request: Request): Promise<void> {
  const token = readSessionCookie(request);
  if (!token) return;
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  await sql("delete from sessions where token_hash = $1", [tokenHash]);
}
