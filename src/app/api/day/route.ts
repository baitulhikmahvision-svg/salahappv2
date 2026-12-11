import { headers } from "next/headers";
import { viewerFromRequest } from "@/lib/auth";
import { muscatToday } from "@/lib/dates";
import { ApiError, fail, json } from "@/lib/http";
import { assertLoggable, dayPayload, logsFor, prayersFor } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "student") throw new ApiError(401, "Sign in as a student.");
    const date = new URL(request.url).searchParams.get("date") ?? muscatToday();
    assertLoggable(date);
    return json(dayPayload(date, await prayersFor(date), await logsFor(viewer.studentId, date)));
  } catch (error) {
    return fail(error);
  }
}
