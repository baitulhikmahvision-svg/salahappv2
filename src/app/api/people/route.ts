import { headers } from "next/headers";
import {
  assertBranchAccess,
  createBranchAdmin,
  createStudent,
  legacyStudents,
  listPeople,
  requireFields,
} from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import type { Role } from "@/lib/types";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    if (viewer.role === "student") throw new ApiError(403, "Students cannot open the account list.");
    const url = new URL(request.url);
    const requested = url.searchParams.get("branchId");
    const branchId = viewer.role === "branch_admin" ? viewer.branchId : requested;
    if (viewer.role === "branch_admin" && !branchId) throw new ApiError(403, "This admin has no branch.");
    if (branchId) assertBranchAccess(viewer, branchId);
    const roleParam = url.searchParams.get("role");
    const role = roleParam === "student" || roleParam === "branch_admin" ? (roleParam as Role) : undefined;
    const people = await listPeople(branchId, role);
    const legacy = viewer.role === "super" ? await legacyStudents() : [];
    return json({ people, legacy });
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
    if (!isRecord(body)) throw new ApiError(400, "Send the account details.");
    const { name, username } = requireFields({ name: body.name, username: body.username });
    if (body.kind === "branch_admin") {
      if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can add a branch admin.");
      if (typeof body.branchId !== "string") throw new ApiError(400, "Choose a branch.");
      return json(await createBranchAdmin(body.branchId, name, username));
    }
    if (body.kind === "student") {
      const branchId = viewer.role === "branch_admin" ? viewer.branchId : body.branchId;
      if (typeof branchId !== "string") throw new ApiError(400, "Choose a branch.");
      assertBranchAccess(viewer, branchId);
      if (viewer.role === "student") throw new ApiError(403, "Students cannot add accounts.");
      return json(await createStudent(branchId, name, username));
    }
    throw new ApiError(400, "Choose whether this account is a student or a branch admin.");
  } catch (error) {
    return fail(error);
  }
}
