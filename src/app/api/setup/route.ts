import { createSuper, presidentExists, presidentHash, requirePassword, superExists } from "@/lib/accounts";
import {
  assertAttemptsAllowed,
  cleanName,
  cleanUsername,
  loginAttemptKeys,
  noteLoginFailure,
  openSession,
  sameSecret,
  verifyLoginSecret,
} from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

function setupSecret(): string {
  return process.env.SETUP_SECRET?.trim() ?? "";
}

function setupAllowedWithoutCode(): boolean {
  return setupSecret() === "" && (process.env.CURSOR_APP_ID?.trim() ?? "") === "";
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    if (await superExists()) throw new ApiError(409, "The super admin account is already set.");
    const body = await readJson(request);
    if (!isRecord(body)) throw new ApiError(400, "Send the super admin details.");
    const username = cleanUsername(body.username);
    const name = cleanName(body.name) ?? "Super admin";
    const password = requirePassword(body.password);
    if (!username) throw new ApiError(400, "Use a username of 3 to 32 letters, numbers, dots, or dashes.");
    const keys = loginAttemptKeys(request, "setup", username);
    await assertAttemptsAllowed([keys.user, keys.ip]);
    if (await presidentExists()) {
      const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const stored = await presidentHash();
      if (!(await verifyLoginSecret(current, stored))) {
        await noteLoginFailure(keys);
        throw new ApiError(401, "The current president password is not right.");
      }
    } else if (!setupAllowedWithoutCode()) {
      const expected = setupSecret();
      const given = typeof body.setupCode === "string" ? body.setupCode : "";
      if (!expected || given.length < 1 || given.length > 200 || !sameSecret(given, expected)) {
        await noteLoginFailure(keys);
        throw new ApiError(403, "The setup code is not right.");
      }
    }
    const id = await createSuper(username, password, name);
    const token = await openSession(id);
    return json({ ok: true }, { token });
  } catch (error) {
    return fail(error);
  }
}
