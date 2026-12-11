import { findLogin } from "@/lib/accounts";
import { cleanUsername, openSession, verifySecret } from "@/lib/auth";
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
    const username = cleanUsername(body.username);
    const password = body.password;
    if (!username || password.length < 1 || password.length > 72) {
      throw new ApiError(401, "That username or password is not right.");
    }
    const user = await findLogin(username, body.role);
    if (!user || !user.active || (user.role !== "super" && user.branch_active === false)) {
      throw new ApiError(401, "That username or password is not right.");
    }
    if (!(await verifySecret(password, user.password_hash))) {
      throw new ApiError(401, "That username or password is not right.");
    }
    const token = await openSession(user.id);
    return json({ ok: true }, { token });
  } catch (error) {
    return fail(error);
  }
}
