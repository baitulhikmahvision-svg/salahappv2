import { viewerFromRequest } from "@/lib/auth";
import { muscatToday } from "@/lib/dates";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { assertLoggable, saveLog } from "@/lib/store";
import { PRAYER_KEYS, STATUS_KEYS, type PrayerKey, type SalahStatus } from "@/lib/types";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "student") throw new ApiError(401, "Sign in as a student to log salah.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.prayer !== "string" || typeof body.status !== "string") {
      throw new ApiError(400, "Choose a prayer and a status.");
    }
    if (!(PRAYER_KEYS as readonly string[]).includes(body.prayer)) throw new ApiError(400, "Unknown prayer.");
    if (!(STATUS_KEYS as readonly string[]).includes(body.status)) throw new ApiError(400, "Unknown status.");
    const date = typeof body.date === "string" ? body.date : muscatToday();
    assertLoggable(date);
    await saveLog(viewer.studentId, date, body.prayer as PrayerKey, body.status as SalahStatus);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
