import { headers } from "next/headers";
import { assertBranchAccess } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { muscatToday } from "@/lib/dates";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { loadOffsets, prayersFor, saveOffsets } from "@/lib/store";
import { PRAYER_KEYS, type PrayerKey } from "@/lib/types";

function branchFrom(viewer: { role: string; branchId: string | null }, requested: string | null): string {
  if (viewer.role === "student") throw new ApiError(403, "Students cannot change prayer offsets.");
  const branchId = viewer.role === "branch_admin" ? viewer.branchId : requested;
  if (!branchId) throw new ApiError(400, "Choose a branch.");
  return branchId;
}

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    const branchId = branchFrom(viewer, new URL(request.url).searchParams.get("branchId"));
    assertBranchAccess(viewer, branchId);
    return json({ offsets: await loadOffsets(branchId), prayers: await prayersFor(muscatToday(), branchId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    const body = await readJson(request);
    if (!isRecord(body) || !isRecord(body.offsets)) throw new ApiError(400, "Send a minute offset for each prayer.");
    const branchId = branchFrom(viewer, typeof body.branchId === "string" ? body.branchId : null);
    assertBranchAccess(viewer, branchId);
    const offsets = {} as Record<PrayerKey, number>;
    for (const prayer of PRAYER_KEYS) {
      const value = body.offsets[prayer];
      if (typeof value !== "number" || !Number.isInteger(value) || value < -60 || value > 60) {
        throw new ApiError(400, "Offsets are whole minutes from -60 to 60.");
      }
      offsets[prayer] = value;
    }
    await saveOffsets(branchId, offsets);
    return json({ ok: true, offsets, prayers: await prayersFor(muscatToday(), branchId) });
  } catch (error) {
    return fail(error);
  }
}
