import { createSuper, presidentExists, presidentHash, requirePassword, superExists } from "@/lib/accounts";
import { cleanName, cleanUsername, openSession, verifySecret } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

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
    if (await presidentExists()) {
      const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const stored = await presidentHash();
      if (!stored || !(await verifySecret(current, stored))) {
        throw new ApiError(401, "The current president password is not right.");
      }
    }
    const id = await createSuper(username, password, name);
    const token = await openSession(id);
    return json({ ok: true }, { token });
  } catch (error) {
    return fail(error);
  }
}
