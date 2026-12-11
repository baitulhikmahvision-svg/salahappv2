import { setBranchActive } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can pause a branch.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string" || typeof body.active !== "boolean") {
      throw new ApiError(400, "Choose a branch.");
    }
    await setBranchActive(body.id, body.active);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
