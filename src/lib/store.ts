import "server-only";

import { randomUUID } from "node:crypto";
import { generateCode, hashSecret, normalizeCode, verifySecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isLoggableDate, labelForIso, muscatToday } from "@/lib/dates";
import { ApiError } from "@/lib/http";
import { computePrayers } from "@/lib/prayer";
import {
  PRAYER_KEYS,
  STATUS_KEYS,
  type LogMap,
  type PrayerKey,
  type PrayerSlot,
  type RosterStudent,
  type SalahStatus,
} from "@/lib/types";

type OffsetRow = { prayer: string; offset_minutes: number };
type LogRow = { prayer: string; status: string };
type StudentRow = { id: string; name: string; active: boolean };
type BoardJoin = { id: string; name: string; active: boolean; prayer: string | null; status: string | null };

function isPrayer(value: string): value is PrayerKey {
  return (PRAYER_KEYS as readonly string[]).includes(value);
}

function isStatus(value: string): value is SalahStatus {
  return (STATUS_KEYS as readonly string[]).includes(value);
}

function emptyOffsets(): Record<PrayerKey, number> {
  return { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
}

export async function presidentExists(): Promise<boolean> {
  const rows = await sql<{ id: number }>("select id from president where id = 1");
  return rows.length > 0;
}

export async function loadOffsets(): Promise<Record<PrayerKey, number>> {
  const rows = await sql<OffsetRow>("select prayer, offset_minutes from settings");
  const offsets = emptyOffsets();
  for (const row of rows) {
    if (isPrayer(row.prayer)) offsets[row.prayer] = Number(row.offset_minutes) || 0;
  }
  return offsets;
}

export async function prayersFor(iso: string): Promise<PrayerSlot[]> {
  return computePrayers(iso, await loadOffsets());
}

export async function activeStudents(): Promise<{ id: string; name: string }[]> {
  return sql<{ id: string; name: string }>(
    "select id, name from students where active = true order by created_at asc, name asc",
  );
}

export async function allStudents(): Promise<RosterStudent[]> {
  const rows = await sql<StudentRow>(
    "select id, name, active from students order by created_at asc, name asc",
  );
  return rows.map((row) => ({ id: row.id, name: row.name, active: Boolean(row.active) }));
}

function mapLogs(rows: LogRow[]): LogMap {
  const logs: LogMap = {};
  for (const row of rows) {
    if (isPrayer(row.prayer) && isStatus(row.status)) logs[row.prayer] = row.status;
  }
  return logs;
}

export async function logsFor(studentId: string, iso: string): Promise<LogMap> {
  const rows = await sql<LogRow>(
    "select prayer, status from logs where student_id = $1 and log_date = $2",
    [studentId, iso],
  );
  return mapLogs(rows);
}

export function assertLoggable(iso: string): string {
  const today = muscatToday();
  if (!isLoggableDate(iso, today)) throw new ApiError(400, "That day is outside the log.");
  return iso;
}

export async function createPresident(passwordHash: string): Promise<boolean> {
  const rows = await sql<{ id: number }>(
    "insert into president (id, password_hash) values (1, $1) on conflict (id) do nothing returning id",
    [passwordHash],
  );
  return rows.length > 0;
}

export async function presidentHash(): Promise<string | null> {
  const rows = await sql<{ password_hash: string }>("select password_hash from president where id = 1");
  return rows[0]?.password_hash ?? null;
}

export async function setPresidentHash(passwordHash: string): Promise<void> {
  await sql("update president set password_hash = $1 where id = 1", [passwordHash]);
}

export async function findStudent(id: string): Promise<{ id: string; name: string; code_hash: string; active: boolean } | null> {
  const rows = await sql<{ id: string; name: string; code_hash: string; active: boolean }>(
    "select id, name, code_hash, active from students where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return { ...row, active: Boolean(row.active) };
}

export async function addStudent(name: string): Promise<{ id: string; name: string; code: string }> {
  const existing = await sql<{ id: string }>(
    "select id from students where lower(name) = lower($1) and active = true",
    [name],
  );
  if (existing.length > 0) throw new ApiError(409, "An active student with that name is already on the list.");
  const count = await sql<{ count: string }>("select count(*)::text as count from students");
  if (Number(count[0]?.count ?? 0) >= 500) throw new ApiError(400, "The roster is full.");
  const code = generateCode();
  const id = randomUUID();
  await sql("insert into students (id, name, code_hash) values ($1, $2, $3)", [
    id,
    name,
    await hashSecret(normalizeCode(code)),
  ]);
  return { id, name, code };
}

export async function resetStudentCode(id: string): Promise<string> {
  const student = await findStudent(id);
  if (!student) throw new ApiError(404, "That student is not on the list.");
  const code = generateCode();
  await sql("update students set code_hash = $1 where id = $2", [await hashSecret(normalizeCode(code)), id]);
  await sql("delete from sessions where student_id = $1", [id]);
  return code;
}

export async function setStudentActive(id: string, active: boolean): Promise<void> {
  const student = await findStudent(id);
  if (!student) throw new ApiError(404, "That student is not on the list.");
  if (active) {
    const clash = await sql<{ id: string }>(
      "select id from students where lower(name) = lower($1) and active = true and id <> $2",
      [student.name, id],
    );
    if (clash.length > 0) throw new ApiError(409, "An active student with that name is already on the list.");
  }
  await sql("update students set active = $1 where id = $2", [active, id]);
  if (!active) await sql("delete from sessions where student_id = $1", [id]);
}

export async function saveLog(studentId: string, iso: string, prayer: PrayerKey, status: SalahStatus): Promise<void> {
  await sql(
    `insert into logs (student_id, log_date, prayer, status)
     values ($1, $2, $3, $4)
     on conflict (student_id, log_date, prayer)
     do update set status = excluded.status, updated_at = now()`,
    [studentId, iso, prayer, status],
  );
}

export async function saveOffsets(offsets: Record<PrayerKey, number>): Promise<void> {
  for (const prayer of PRAYER_KEYS) {
    await sql(
      `insert into settings (prayer, offset_minutes) values ($1, $2)
       on conflict (prayer) do update set offset_minutes = excluded.offset_minutes`,
      [prayer, offsets[prayer]],
    );
  }
}

export async function boardFor(iso: string): Promise<{ id: string; name: string; active: boolean; logs: LogMap }[]> {
  const rows = await sql<BoardJoin>(
    `select s.id, s.name, s.active, l.prayer, l.status
     from students s
     left join logs l on l.student_id = s.id and l.log_date = $1
     order by s.created_at asc, s.name asc`,
    [iso],
  );
  const byId = new Map<string, { id: string; name: string; active: boolean; logs: LogMap }>();
  for (const row of rows) {
    let entry = byId.get(row.id);
    if (!entry) {
      entry = { id: row.id, name: row.name, active: Boolean(row.active), logs: {} };
      byId.set(row.id, entry);
    }
    if (row.prayer && row.status && isPrayer(row.prayer) && isStatus(row.status)) {
      entry.logs[row.prayer] = row.status;
    }
  }
  return [...byId.values()];
}

export async function checkStudentCode(id: string, code: string): Promise<{ id: string; name: string }> {
  const student = await findStudent(id);
  if (!student || !student.active) throw new ApiError(401, "That code does not match this student.");
  const ok = await verifySecret(code, student.code_hash);
  if (!ok) throw new ApiError(401, "That code does not match this student.");
  return { id: student.id, name: student.name };
}

export function dayPayload(iso: string, prayers: PrayerSlot[], logs: LogMap) {
  return { date: iso, dateLabel: labelForIso(iso), prayers, logs };
}
