import { viewerFromRequest } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { resetStudentCode } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string") throw new ApiError(400, "Choose a student.");
    const code = await resetStudentCode(body.id);
    return json({ code });
  } catch (error) {
    return fail(error);
  }
}
