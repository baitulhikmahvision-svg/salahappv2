import { headers } from "next/headers";
import { requireViewer } from "@/lib/auth";
import { muscatToday } from "@/lib/dates";
import { ApiError, fail, json } from "@/lib/http";
import { assertLoggable, dayPayload, logsFor, prayersFor, studentRecordId } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    if (viewer.role !== "student") throw new ApiError(403, "Sign in as a student.");
    const date = new URL(request.url).searchParams.get("date") ?? muscatToday();
    assertLoggable(date);
    return json(
      dayPayload(
        date,
        await prayersFor(date, viewer.branchId),
        await logsFor(await studentRecordId(viewer.id), date),
      ),
    );
  } catch (error) {
    return fail(error);
  }
}
