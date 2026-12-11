import { headers } from "next/headers";
import { viewerFromRequest } from "@/lib/auth";
import { labelForIso, muscatToday } from "@/lib/dates";
import { ApiError, fail, json } from "@/lib/http";
import { assertLoggable, boardFor, prayersFor } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const date = new URL(request.url).searchParams.get("date") ?? muscatToday();
    assertLoggable(date);
    return json({
      date,
      dateLabel: labelForIso(date),
      prayers: await prayersFor(date),
      rows: await boardFor(date),
    });
  } catch (error) {
    return fail(error);
  }
}
