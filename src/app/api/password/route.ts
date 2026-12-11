import { cleanPassword, verifySecret, hashSecret, viewerFromRequest } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { presidentHash, setPresidentHash } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const body = await readJson(request);
    if (!isRecord(body)) throw new ApiError(400, "Send the current password and a new one.");
    const current = typeof body.current === "string" ? body.current : "";
    const next = cleanPassword(body.next);
    if (!next) throw new ApiError(400, "Use a new password of 8 to 72 characters.");
    const stored = await presidentHash();
    if (!stored || !(await verifySecret(current, stored))) {
      throw new ApiError(401, "The current password is not right.");
    }
    await setPresidentHash(await hashSecret(next));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
