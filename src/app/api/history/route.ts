import { headers } from "next/headers";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, json } from "@/lib/http";
import { studentHistory } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    if (viewer.role !== "student") throw new ApiError(403, "Sign in as a student.");
    return json(await studentHistory(viewer.id));
  } catch (error) {
    return fail(error);
  }
}
