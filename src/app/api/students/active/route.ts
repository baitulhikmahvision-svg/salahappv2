import { viewerFromRequest } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { setStudentActive } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string" || typeof body.active !== "boolean") {
      throw new ApiError(400, "Choose a student.");
    }
    await setStudentActive(body.id, body.active);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
