import { cleanPassword, hashSecret, openSession } from "@/lib/auth";
import { fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { createPresident, presidentExists } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    if (await presidentExists()) {
      return json({ error: "The president password is already set." }, { status: 409 });
    }
    const body = await readJson(request);
    if (!isRecord(body)) return json({ error: "Send a password." }, { status: 400 });
    const password = cleanPassword(body.password);
    if (!password) return json({ error: "Use a password of 8 to 72 characters." }, { status: 400 });
    const created = await createPresident(await hashSecret(password));
    if (!created) return json({ error: "The president password is already set." }, { status: 409 });
    const token = await openSession("president", null);
    return json({ ok: true }, { token });
  } catch (error) {
    return fail(error);
  }
}
