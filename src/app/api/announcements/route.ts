import { assertBranchAccess, getBranch } from "@/lib/accounts";
import { cleanText, requireViewer } from "@/lib/auth";
import { postAnnouncement } from "@/lib/desk";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role === "student") throw new ApiError(403, "Only an admin can send an announcement.");
    const body = await readJson(request);
    if (!isRecord(body)) throw new ApiError(400, "Write an announcement.");
    const text = cleanText(body.body, 1000);
    if (!text) throw new ApiError(400, "Write an announcement of up to 1000 characters.");
    const branchId = viewer.role === "branch_admin" ? viewer.branchId : body.branchId;
    if (typeof branchId !== "string") throw new ApiError(400, "Choose a branch.");
    assertBranchAccess(viewer, branchId);
    const branch = await getBranch(branchId);
    if (!branch) throw new ApiError(404, "That branch is not on the list.");
    await postAnnouncement(viewer, branchId, text);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
