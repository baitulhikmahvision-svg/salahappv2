import { findLogin } from "@/lib/accounts";
import {
  assertAttemptsAllowed,
  cleanUsername,
  clearAttemptFailures,
  loginAttemptKeys,
  noteLoginFailure,
  openSession,
  verifyLoginSecret,
} from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import type { Role } from "@/lib/types";

function isRole(value: unknown): value is Role {
  return value === "super" || value === "branch_admin" || value === "student";
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const body = await readJson(request);
    if (!isRecord(body) || !isRole(body.role) || typeof body.password !== "string") {
      throw new ApiError(400, "Choose a role and enter your username and password.");
    }
    const username = cleanUsername(body.username) ?? "invalid";
    const password = body.password;
    const keys = loginAttemptKeys(request, body.role, username);
    await assertAttemptsAllowed([keys.user, keys.ip]);
    if (username === "invalid" || password.length < 1 || password.length > 72) {
      await noteLoginFailure(keys);
      throw new ApiError(401, "That username or password is not right.");
    }
    const user = await findLogin(username, body.role);
    const accepted = await verifyLoginSecret(password, user?.password_hash ?? null);
    if (!user || !accepted || !user.active || (user.role !== "super" && user.branch_active === false)) {
      await noteLoginFailure(keys);
      throw new ApiError(401, "That username or password is not right.");
    }
    await clearAttemptFailures(keys.user);
    const token = await openSession(user.id);
    return json({ ok: true }, { token });
  } catch (error) {
    return fail(error);
  }
}
