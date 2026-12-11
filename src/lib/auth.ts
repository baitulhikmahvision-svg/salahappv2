import "server-only";

import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "@/lib/db";
import { ApiError, readSessionCookie } from "@/lib/http";
import type { Role, Viewer } from "@/lib/types";

const scryptAsync = promisify(scrypt);
const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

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

export function generatePassword(): string {
  const bytes = randomBytes(10);
  let raw = "";
  for (let i = 0; i < 10; i += 1) raw += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  return raw;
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

export function cleanUsername(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return null;
  return username;
}

export function cleanBranchName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) return null;
  return name;
}

export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length < 1 || text.length > max) return null;
  return text;
}

type SessionRow = {
  id: string;
  role: string;
  username: string;
  display_name: string;
  branch_id: string | null;
  branch_name: string | null;
  active: boolean;
  branch_active: boolean | null;
};

function isRole(value: string): value is Role {
  return value === "super" || value === "branch_admin" || value === "student";
}

export async function viewerFromRequest(request: Request): Promise<Viewer | null> {
  const token = readSessionCookie(request);
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  await sql("delete from user_sessions where expires_at < now()");
  const rows = await sql<SessionRow>(
    `select u.id, u.role, u.username, u.display_name, u.branch_id, b.name as branch_name,
            u.active, b.active as branch_active
     from user_sessions s
     join users u on u.id = s.user_id
     left join branches b on b.id = u.branch_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row || !row.active || !isRole(row.role)) return null;
  if (row.role !== "super" && row.branch_active === false) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.display_name,
    username: row.username,
    branchId: row.branch_id,
    branchName: row.branch_name,
  };
}

export async function requireViewer(request: Request): Promise<Viewer> {
  const viewer = await viewerFromRequest(request);
  if (!viewer) throw new ApiError(401, "Sign in to continue.");
  return viewer;
}

export async function openSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await sql("insert into user_sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [
    tokenHash,
    userId,
    expires,
  ]);
  return token;
}

export async function closeSession(request: Request): Promise<void> {
  const token = readSessionCookie(request);
  if (!token) return;
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  await sql("delete from user_sessions where token_hash = $1", [tokenHash]);
}

export async function dropSessions(userId: string): Promise<void> {
  await sql("delete from user_sessions where user_id = $1", [userId]);
}

export async function dropOtherSessions(userId: string, request: Request): Promise<void> {
  const token = readSessionCookie(request);
  if (!token) {
    await dropSessions(userId);
    return;
  }
  const tokenHash = createHash("sha256").update(token).digest("base64url");
  await sql("delete from user_sessions where user_id = $1 and token_hash <> $2", [userId, tokenHash]);
}

export function sameSecret(given: string, expected: string): boolean {
  const left = createHash("sha256").update(given).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

const DUMMY_HASH = "scrypt$tzR-aay996bUn3Tjc6nFew$8-XOVLkE7hYKVawJdWJ4kkD-sqTysR94FgKPJxzCofQ";

export async function verifyLoginSecret(secret: string, stored: string | null): Promise<boolean> {
  if (!stored) {
    await verifySecret(secret, DUMMY_HASH);
    return false;
  }
  return verifySecret(secret, stored);
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const address = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "unknown";
  return address.slice(0, 80);
}

export async function assertAttemptsAllowed(keys: string[]): Promise<void> {
  for (const key of keys) {
    const rows = await sql<{ locked_until: string | null }>(
      "select locked_until::text as locked_until from login_attempts where attempt_key = $1",
      [key],
    );
    const lockedUntil = rows[0]?.locked_until;
    if (lockedUntil && Date.parse(lockedUntil) > Date.now()) {
      throw new ApiError(429, "Too many sign-in attempts. Try again later.");
    }
  }
}

export async function recordAttemptFailure(key: string, limit: number): Promise<void> {
  await sql(
    `insert into login_attempts (attempt_key, failures, locked_until, updated_at)
     values ($1, 1, case when 1 >= $2 then now() + interval '15 minutes' else null end, now())
     on conflict (attempt_key) do update set
       failures = case
         when login_attempts.updated_at < now() - interval '15 minutes' then 1
         else login_attempts.failures + 1
       end,
       locked_until = case
         when (
           case
             when login_attempts.updated_at < now() - interval '15 minutes' then 1
             else login_attempts.failures + 1
           end
         ) >= $2 then now() + interval '15 minutes'
         else login_attempts.locked_until
       end,
       updated_at = now()`,
    [key, limit],
  );
}

export async function clearAttemptFailures(key: string): Promise<void> {
  await sql("delete from login_attempts where attempt_key = $1", [key]);
}

export function loginAttemptKeys(request: Request, role: string, username: string): { user: string; ip: string } {
  return {
    user: `user:${role}:${username}`.slice(0, 120),
    ip: `ip:${clientAddress(request)}`,
  };
}

export async function noteLoginFailure(keys: { user: string; ip: string }): Promise<void> {
  await recordAttemptFailure(keys.user, 5);
  await recordAttemptFailure(keys.ip, 20);
  await new Promise((resolve) => setTimeout(resolve, 400));
}

export function canManageBranch(viewer: Viewer, branchId: string): boolean {
  if (viewer.role === "super") return true;
  return viewer.role === "branch_admin" && viewer.branchId === branchId;
}
