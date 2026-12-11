import { headers } from "next/headers";
import { viewerFromRequest } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { loadOffsets, prayersFor, saveOffsets } from "@/lib/store";
import { muscatToday } from "@/lib/dates";
import { PRAYER_KEYS, type PrayerKey } from "@/lib/types";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const today = muscatToday();
    return json({ offsets: await loadOffsets(), prayers: await prayersFor(today) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const body = await readJson(request);
    if (!isRecord(body) || !isRecord(body.offsets)) throw new ApiError(400, "Send a minute offset for each prayer.");
    const offsets = {} as Record<PrayerKey, number>;
    for (const prayer of PRAYER_KEYS) {
      const value = body.offsets[prayer];
      if (typeof value !== "number" || !Number.isInteger(value) || value < -60 || value > 60) {
        throw new ApiError(400, "Offsets are whole minutes from -60 to 60.");
      }
      offsets[prayer] = value;
    }
    await saveOffsets(offsets);
    return json({ ok: true, prayers: await prayersFor(muscatToday()) });
  } catch (error) {
    return fail(error);
  }
}
