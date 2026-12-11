import { changeOwnPassword, requirePassword } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.current !== "string") {
      throw new ApiError(400, "Send the current password and a new one.");
    }
    await changeOwnPassword(viewer.id, body.current, requirePassword(body.next), request);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
