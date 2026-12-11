import { headers } from "next/headers";
import { cleanText, requireViewer } from "@/lib/auth";
import { listAnnouncements, listThreads, markAnnouncementsRead, postMessage, threadFor } from "@/lib/desk";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    const url = new URL(request.url);
    if (viewer.role === "student") {
      if (!viewer.branchId) throw new ApiError(403, "This account has no branch.");
      const messages = await threadFor(viewer, viewer.id);
      const announcements = await listAnnouncements(viewer.branchId);
      await markAnnouncementsRead(viewer.id, viewer.branchId);
      return json({ messages, announcements, threads: [] });
    }
    const requested = url.searchParams.get("branchId");
    const branchId = viewer.role === "branch_admin" ? viewer.branchId : requested;
    if (viewer.role === "branch_admin" && !branchId) throw new ApiError(403, "This admin has no branch.");
    const studentId = url.searchParams.get("studentId");
    const messages = studentId ? await threadFor(viewer, studentId) : [];
    return json({
      threads: await listThreads(branchId),
      announcements: await listAnnouncements(branchId),
      messages,
    });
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
    if (!isRecord(body)) throw new ApiError(400, "Write a message.");
    const text = cleanText(body.body, 1000);
    if (!text) throw new ApiError(400, "Write a message of up to 1000 characters.");
    const studentId = viewer.role === "student" ? viewer.id : body.studentId;
    if (typeof studentId !== "string") throw new ApiError(400, "Choose a student.");
    await postMessage(viewer, studentId, text);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
