import { assertBranchAccess, getUser, setUserActive } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string" || typeof body.active !== "boolean") {
      throw new ApiError(400, "Choose an account.");
    }
    const user = await getUser(body.id);
    if (!user || !user.branch_id) throw new ApiError(404, "That account is not on the list.");
    if (viewer.role === "student") throw new ApiError(403, "Students cannot pause accounts.");
    if (viewer.role === "branch_admin" && user.role !== "student") {
      throw new ApiError(403, "A branch admin can pause only students.");
    }
    assertBranchAccess(viewer, user.branch_id);
    await setUserActive(body.id, body.active);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
