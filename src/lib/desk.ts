import "server-only";

import { randomUUID } from "node:crypto";
import { getUser } from "@/lib/accounts";
import { sql } from "@/lib/db";
import { isIsoDate } from "@/lib/dates";
import { ApiError } from "@/lib/http";
import { MAX_PDF_BYTES, MAX_PDF_LABEL } from "@/lib/limits";
import {
  MARK_KEYS,
  type AnnouncementRow,
  type BookRow,
  type EventRow,
  type MarkRow,
  type MarkStatus,
  type MessageRow,
  type ThreadRow,
  type Viewer,
} from "@/lib/types";

export async function listThreads(branchId: string | null): Promise<ThreadRow[]> {
  const rows = await sql<{
    student_id: string;
    name: string;
    branch_id: string;
    branch_name: string;
    last_body: string | null;
    last_at: string | null;
  }>(
    `select u.id as student_id, u.display_name as name, u.branch_id, coalesce(b.name, '') as branch_name,
            (
              select m.body from messages m
              where m.student_id = u.id
              order by m.created_at desc
              limit 1
            ) as last_body,
            (
              select m.created_at::text from messages m
              where m.student_id = u.id
              order by m.created_at desc
              limit 1
            ) as last_at
     from users u
     left join branches b on b.id = u.branch_id
     where u.role = 'student' and u.branch_id is not null
       and ($1::text is null or u.branch_id = $1)
     order by last_at desc nulls last, u.display_name asc`,
    [branchId],
  );
  return rows.map((row) => ({
    studentId: row.student_id,
    name: row.name,
    branchId: row.branch_id,
    branchName: row.branch_name,
    lastBody: row.last_body ?? "",
    lastAt: row.last_at ?? "",
  }));
}

export async function threadFor(viewer: Viewer, studentId: string): Promise<MessageRow[]> {
  const student = await getUser(studentId);
  if (!student || student.role !== "student" || !student.branch_id) {
    throw new ApiError(404, "That conversation is not available.");
  }
  if (viewer.role === "student" && viewer.id !== studentId) {
    throw new ApiError(403, "You can only open your own messages.");
  }
  if (viewer.role === "branch_admin" && viewer.branchId !== student.branch_id) {
    throw new ApiError(403, "That conversation is outside your branch.");
  }
  if (viewer.role === "student" && viewer.branchId !== student.branch_id) {
    throw new ApiError(403, "That conversation is outside your branch.");
  }
  const rows = await sql<{ id: string; body: string; created_at: string; sender_id: string; sender_name: string }>(
    `select m.id, m.body, m.created_at::text as created_at, m.sender_id, u.display_name as sender_name
     from messages m
     join users u on u.id = m.sender_id
     where m.student_id = $1
     order by m.created_at asc
     limit 200`,
    [studentId],
  );
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
    mine: row.sender_id === viewer.id,
    senderName: row.sender_name,
  }));
}

export async function postMessage(viewer: Viewer, studentId: string, body: string): Promise<void> {
  const student = await getUser(studentId);
  if (!student || student.role !== "student" || !student.branch_id) {
    throw new ApiError(404, "That conversation is not available.");
  }
  if (viewer.role === "student") {
    if (viewer.id !== studentId || viewer.branchId !== student.branch_id) {
      throw new ApiError(403, "Students can message only their branch admin.");
    }
  } else if (viewer.role === "branch_admin") {
    if (viewer.branchId !== student.branch_id) throw new ApiError(403, "That student is outside your branch.");
  } else if (viewer.role !== "super") {
    throw new ApiError(403, "You cannot send that message.");
  }
  await sql(
    "insert into messages (id, branch_id, student_id, sender_id, body) values ($1, $2, $3, $4, $5)",
    [randomUUID(), student.branch_id, studentId, viewer.id, body],
  );
}

export async function listAnnouncements(branchId: string | null): Promise<AnnouncementRow[]> {
  const rows = await sql<{
    id: string;
    body: string;
    created_at: string;
    branch_name: string;
    author_name: string;
  }>(
    `select a.id, a.body, a.created_at::text as created_at, b.name as branch_name, u.display_name as author_name
     from announcements a
     join branches b on b.id = a.branch_id
     join users u on u.id = a.author_id
     where ($1::text is null or a.branch_id = $1)
     order by a.created_at desc
     limit 80`,
    [branchId],
  );
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
    branchName: row.branch_name,
    authorName: row.author_name,
  }));
}

export async function markAnnouncementsRead(userId: string, branchId: string): Promise<void> {
  await sql(
    `insert into announcement_reads (announcement_id, user_id)
     select a.id, $1 from announcements a
     where a.branch_id = $2
     on conflict (announcement_id, user_id) do nothing`,
    [userId, branchId],
  );
}

export async function postAnnouncement(viewer: Viewer, branchId: string, body: string): Promise<void> {
  if (viewer.role === "student") throw new ApiError(403, "Only an admin can send an announcement.");
  if (viewer.role === "branch_admin" && viewer.branchId !== branchId) {
    throw new ApiError(403, "That branch is outside your account.");
  }
  await sql("insert into announcements (id, branch_id, author_id, body) values ($1, $2, $3, $4)", [
    randomUUID(),
    branchId,
    viewer.id,
    body,
  ]);
}

export async function listBooks(): Promise<BookRow[]> {
  const rows = await sql<{ id: string; title: string; filename: string; byte_size: number; created_at: string }>(
    "select id, title, filename, byte_size, created_at::text as created_at from books order by created_at desc",
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    filename: row.filename,
    byteSize: Number(row.byte_size) || 0,
    createdAt: row.created_at,
  }));
}

export async function saveBook(title: string, filename: string, bytes: Uint8Array): Promise<void> {
  if (bytes.byteLength > MAX_PDF_BYTES) {
    throw new ApiError(400, `A PDF must be ${MAX_PDF_LABEL} or smaller.`);
  }
  if (bytes.byteLength < 5) {
    throw new ApiError(400, "Upload a PDF file.");
  }
  const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
  if (header !== "%PDF-") throw new ApiError(400, "Upload a PDF file.");
  const count = await sql<{ count: string }>("select count(*)::text as count from books");
  if (Number(count[0]?.count ?? 0) >= 200) throw new ApiError(400, "The book shelf is full.");
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "book.pdf";
  await sql("insert into books (id, title, filename, bytes, byte_size) values ($1, $2, $3, $4, $5)", [
    randomUUID(),
    title,
    safeName.endsWith(".pdf") ? safeName : `${safeName}.pdf`,
    Buffer.from(bytes),
    bytes.byteLength,
  ]);
}

export async function readBook(id: string): Promise<{ title: string; filename: string; bytes: Uint8Array }> {
  const rows = await sql<{ title: string; filename: string; bytes: Uint8Array | Buffer }>(
    "select title, filename, bytes from books where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) throw new ApiError(404, "That book is not on the shelf.");
  const bytes = row.bytes instanceof Uint8Array ? row.bytes : new Uint8Array(row.bytes);
  return { title: row.title, filename: row.filename, bytes };
}

export async function deleteBook(id: string): Promise<void> {
  const rows = await sql<{ id: string }>("delete from books where id = $1 returning id", [id]);
  if (rows.length === 0) throw new ApiError(404, "That book is not on the shelf.");
}

function cleanTime(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hour, minute] = value.split(":").map(Number);
  if (hour > 23 || minute > 59) return null;
  return value;
}

export async function listEvents(branchId: string | null): Promise<EventRow[]> {
  const rows = await sql<{
    id: string;
    branch_id: string;
    branch_name: string;
    title: string;
    event_date: string;
    start_time: string;
    end_time: string;
    place: string;
    notes: string;
  }>(
    `select e.id, e.branch_id, b.name as branch_name, e.title, e.event_date::text as event_date,
            e.start_time, e.end_time, e.place, e.notes
     from attendance_events e
     join branches b on b.id = e.branch_id
     where ($1::text is null or e.branch_id = $1)
     order by e.event_date desc, e.start_time desc`,
    [branchId],
  );
  return rows.map((row) => ({
    id: row.id,
    branchId: row.branch_id,
    branchName: row.branch_name,
    title: row.title,
    date: String(row.event_date).slice(0, 10),
    startTime: row.start_time,
    endTime: row.end_time,
    place: row.place,
    notes: row.notes,
  }));
}

export async function createEvent(
  viewer: Viewer,
  input: {
    branchId: string;
    title: string;
    date: string;
    startTime: unknown;
    endTime: unknown;
    place: string;
    notes: string;
  },
): Promise<string> {
  if (!isIsoDate(input.date)) throw new ApiError(400, "Choose a valid date.");
  const startTime = cleanTime(input.startTime);
  const endTime = cleanTime(input.endTime);
  if (!startTime || !endTime) throw new ApiError(400, "Use times as hours and minutes.");
  if (endTime < startTime) throw new ApiError(400, "The end time must be after the start.");
  const id = randomUUID();
  await sql(
    `insert into attendance_events
      (id, branch_id, title, event_date, start_time, end_time, place, notes, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [id, input.branchId, input.title, input.date, startTime, endTime, input.place, input.notes, viewer.id],
  );
  return id;
}

export async function getEvent(id: string): Promise<EventRow | null> {
  const rows = await listEvents(null);
  return rows.find((row) => row.id === id) ?? null;
}

export async function marksFor(eventId: string): Promise<MarkRow[]> {
  const event = await getEvent(eventId);
  if (!event) throw new ApiError(404, "That event is not on the list.");
  const rows = await sql<{ student_id: string; name: string; status: string | null }>(
    `select u.id as student_id, u.display_name as name, m.status
     from users u
     left join attendance_marks m on m.event_id = $1 and m.student_id = u.id
     where u.role = 'student' and u.branch_id = $2 and u.active = true
     order by u.display_name asc`,
    [eventId, event.branchId],
  );
  return rows.map((row) => ({
    studentId: row.student_id,
    name: row.name,
    status: row.status && (MARK_KEYS as readonly string[]).includes(row.status) ? (row.status as MarkStatus) : null,
  }));
}

export async function saveMark(eventId: string, studentId: string, status: MarkStatus): Promise<void> {
  const event = await getEvent(eventId);
  if (!event) throw new ApiError(404, "That event is not on the list.");
  const student = await getUser(studentId);
  if (!student || student.role !== "student" || student.branch_id !== event.branchId) {
    throw new ApiError(400, "That student is not in this branch.");
  }
  await sql(
    `insert into attendance_marks (event_id, student_id, status)
     values ($1, $2, $3)
     on conflict (event_id, student_id)
     do update set status = excluded.status, updated_at = now()`,
    [eventId, studentId, status],
  );
}
