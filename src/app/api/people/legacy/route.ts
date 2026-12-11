import { assignLegacyStudent } from "@/lib/accounts";
import { cleanUsername, requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can give a student a username.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.studentId !== "string" || typeof body.branchId !== "string") {
      throw new ApiError(400, "Choose a student and a branch.");
    }
    const username = cleanUsername(body.username);
    if (!username) throw new ApiError(400, "Use a username of 3 to 32 letters, numbers, dots, or dashes.");
    return json(await assignLegacyStudent(body.studentId, body.branchId, username));
  } catch (error) {
    return fail(error);
  }
}
