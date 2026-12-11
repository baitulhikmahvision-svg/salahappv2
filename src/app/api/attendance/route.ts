import { headers } from "next/headers";
import { assertBranchAccess, getBranch } from "@/lib/accounts";
import { cleanText, requireViewer } from "@/lib/auth";
import { createEvent, getEvent, listEvents, marksFor, saveMark } from "@/lib/desk";
import { studentHistory } from "@/lib/store";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { MARK_KEYS, type MarkStatus } from "@/lib/types";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    const url = new URL(request.url);
    if (viewer.role === "student") {
      const history = await studentHistory(viewer.id);
      return json({ events: [], attendance: history.attendance, logs: history.logs });
    }
    const branchId = viewer.role === "branch_admin" ? viewer.branchId : url.searchParams.get("branchId");
    if (viewer.role === "branch_admin" && !branchId) throw new ApiError(403, "This admin has no branch.");
    if (branchId) assertBranchAccess(viewer, branchId);
    const eventId = url.searchParams.get("eventId");
    if (eventId) {
      const event = await getEvent(eventId);
      if (!event) throw new ApiError(404, "That event is not on the list.");
      assertBranchAccess(viewer, event.branchId);
      return json({ event, marks: await marksFor(eventId) });
    }
    return json({ events: await listEvents(branchId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role === "student") throw new ApiError(403, "Students cannot change attendance.");
    const body = await readJson(request);
    if (!isRecord(body)) throw new ApiError(400, "Send the event details.");
    if (body.action === "mark") {
      if (typeof body.eventId !== "string" || typeof body.studentId !== "string" || typeof body.status !== "string") {
        throw new ApiError(400, "Choose a student and a status.");
      }
      if (!(MARK_KEYS as readonly string[]).includes(body.status)) throw new ApiError(400, "Unknown attendance status.");
      const event = await getEvent(body.eventId);
      if (!event) throw new ApiError(404, "That event is not on the list.");
      assertBranchAccess(viewer, event.branchId);
      await saveMark(body.eventId, body.studentId, body.status as MarkStatus);
      return json({ ok: true });
    }
    const branchId = viewer.role === "branch_admin" ? viewer.branchId : body.branchId;
    if (typeof branchId !== "string") throw new ApiError(400, "Choose a branch.");
    assertBranchAccess(viewer, branchId);
    const branch = await getBranch(branchId);
    if (!branch) throw new ApiError(404, "That branch is not on the list.");
    const title = cleanText(body.title, 80);
    if (!title) throw new ApiError(400, "Give the event a title.");
    const place = typeof body.place === "string" ? body.place.trim().slice(0, 80) : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 400) : "";
    const id = await createEvent(viewer, {
      branchId,
      title,
      date: typeof body.date === "string" ? body.date : "",
      startTime: body.startTime,
      endTime: body.endTime,
      place,
      notes,
    });
    return json({ id });
  } catch (error) {
    return fail(error);
  }
}
