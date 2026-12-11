import { assertBranchAccess, getUser, resetPassword } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string") throw new ApiError(400, "Choose an account.");
    const user = await getUser(body.id);
    if (!user || !user.branch_id) throw new ApiError(404, "That account is not on the list.");
    if (viewer.role === "branch_admin" && user.role !== "student") {
      throw new ApiError(403, "A branch admin can reset only student passwords.");
    }
    if (viewer.role === "student") throw new ApiError(403, "Students cannot reset passwords.");
    assertBranchAccess(viewer, user.branch_id);
    const password = await resetPassword(body.id);
    return json({ username: user.username, password });
  } catch (error) {
    return fail(error);
  }
}
