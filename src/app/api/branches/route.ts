import { headers } from "next/headers";
import { createBranch, listBranches, requireBranchName } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can list every branch.");
    return json({ branches: await listBranches() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can add a branch.");
    const body = await readJson(request);
    if (!isRecord(body)) throw new ApiError(400, "Send the branch name.");
    return json(await createBranch(requireBranchName(body.name)));
  } catch (error) {
    return fail(error);
  }
}
