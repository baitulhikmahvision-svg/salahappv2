import { closeSession } from "@/lib/auth";
import { fail, json, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    await closeSession(request);
    return json({ ok: true }, { clear: true });
  } catch (error) {
    return fail(error);
  }
}
