import { headers } from "next/headers";
import { assertBranchAccess } from "@/lib/accounts";
import { canManageBranch, requireViewer } from "@/lib/auth";
import { labelForIso, muscatToday } from "@/lib/dates";
import { ApiError, fail, json } from "@/lib/http";
import { assertLoggable, boardFor, prayersFor } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    if (!canManageBranch(viewer, viewer.branchId ?? "")) throw new ApiError(403, "Sign in as an admin.");
    const url = new URL(request.url);
    const branchId = viewer.role === "branch_admin" ? viewer.branchId : url.searchParams.get("branchId");
    if (!branchId) throw new ApiError(400, "Choose a branch.");
    assertBranchAccess(viewer, branchId);
    const date = url.searchParams.get("date") ?? muscatToday();
    assertLoggable(date);
    return json({
      date,
      dateLabel: labelForIso(date),
      prayers: await prayersFor(date, branchId),
      rows: await boardFor(date, branchId),
    });
  } catch (error) {
    return fail(error);
  }
}
