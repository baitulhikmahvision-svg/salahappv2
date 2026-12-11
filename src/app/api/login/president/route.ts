import { openSession, verifySecret } from "@/lib/auth";
import { fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { presidentHash } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const body = await readJson(request);
    if (!isRecord(body)) return json({ error: "Send the president password." }, { status: 400 });
    const password = typeof body.password === "string" ? body.password : "";
    const stored = await presidentHash();
    const ok =
      Boolean(stored) &&
      password.length > 0 &&
      password.length <= 72 &&
      (await verifySecret(password, stored ?? ""));
    if (!ok) return json({ error: "That password is not right." }, { status: 401 });
    const token = await openSession("president", null);
    return json({ ok: true }, { token });
  } catch (error) {
    return fail(error);
  }
}
