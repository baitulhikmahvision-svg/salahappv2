import { moveStudent } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can move a student.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string" || typeof body.branchId !== "string") {
      throw new ApiError(400, "Choose a student and a branch.");
    }
    await moveStudent(body.id, body.branchId);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
