import "server-only";

import { sql } from "@/lib/db";
import { isIsoDate, isLoggableDate, labelForIso, muscatToday } from "@/lib/dates";
import { ApiError } from "@/lib/http";
import { computePrayers } from "@/lib/prayer";
import {
  PRAYER_KEYS,
  STATUS_KEYS,
  type AttendanceReportRow,
  type LogMap,
  type PrayerKey,
  type PrayerSlot,
  type SalahReportRow,
  type SalahStatus,
} from "@/lib/types";

type OffsetRow = { prayer: string; offset_minutes: number };
type LogRow = { prayer: string; status: string };
type BoardJoin = {
  id: string;
  name: string;
  active: boolean;
  student_id: string | null;
  prayer: string | null;
  status: string | null;
};

function isPrayer(value: string): value is PrayerKey {
  return (PRAYER_KEYS as readonly string[]).includes(value);
}

function isStatus(value: string): value is SalahStatus {
  return (STATUS_KEYS as readonly string[]).includes(value);
}

function emptyOffsets(): Record<PrayerKey, number> {
  return { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
}

export async function loadOffsets(branchId: string): Promise<Record<PrayerKey, number>> {
  const rows = await sql<OffsetRow>(
    "select prayer, offset_minutes from branch_settings where branch_id = $1",
    [branchId],
  );
  const offsets = emptyOffsets();
  for (const row of rows) {
    if (isPrayer(row.prayer)) offsets[row.prayer] = Number(row.offset_minutes) || 0;
  }
  return offsets;
}

export async function prayersFor(iso: string, branchId: string | null): Promise<PrayerSlot[]> {
  const offsets = branchId ? await loadOffsets(branchId) : emptyOffsets();
  return computePrayers(iso, offsets);
}

function mapLogs(rows: LogRow[]): LogMap {
  const logs: LogMap = {};
  for (const row of rows) {
    if (isPrayer(row.prayer) && isStatus(row.status)) logs[row.prayer] = row.status;
  }
  return logs;
}

export async function studentRecordId(userId: string): Promise<string> {
  const rows = await sql<{ student_id: string | null }>("select student_id from users where id = $1", [userId]);
  const id = rows[0]?.student_id;
  if (!id) throw new ApiError(400, "This student record is not ready.");
  return id;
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

export async function saveLog(studentId: string, iso: string, prayer: PrayerKey, status: SalahStatus): Promise<void> {
  await sql(
    `insert into logs (student_id, log_date, prayer, status)
     values ($1, $2, $3, $4)
     on conflict (student_id, log_date, prayer)
     do update set status = excluded.status, updated_at = now()`,
    [studentId, iso, prayer, status],
  );
}

export async function saveOffsets(branchId: string, offsets: Record<PrayerKey, number>): Promise<void> {
  for (const prayer of PRAYER_KEYS) {
    await sql(
      `insert into branch_settings (branch_id, prayer, offset_minutes) values ($1, $2, $3)
       on conflict (branch_id, prayer) do update set offset_minutes = excluded.offset_minutes`,
      [branchId, prayer, offsets[prayer]],
    );
  }
}

export async function boardFor(
  iso: string,
  branchId: string,
): Promise<{ id: string; name: string; active: boolean; logs: LogMap }[]> {
  const rows = await sql<BoardJoin>(
    `select u.id, u.display_name as name, u.active, u.student_id, l.prayer, l.status
     from users u
     left join logs l on l.student_id = u.student_id and l.log_date = $1
     where u.role = 'student' and u.branch_id = $2
     order by u.display_name asc`,
    [iso, branchId],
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

export function dayPayload(iso: string, prayers: PrayerSlot[], logs: LogMap) {
  return { date: iso, dateLabel: labelForIso(iso), prayers, logs };
}

export function assertRange(from: string, to: string): { from: string; to: string } {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) throw new ApiError(400, "Choose a valid date range.");
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (end - start > 366 * 24 * 60 * 60 * 1000) throw new ApiError(400, "Choose a range of one year or less.");
  return { from, to };
}

function dayCount(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export async function salahReport(from: string, to: string, branchId: string | null): Promise<SalahReportRow[]> {
  const students = await sql<{ id: string; name: string; branch_name: string; student_id: string }>(
    `select u.id, u.display_name as name, coalesce(b.name, '') as branch_name, u.student_id
     from users u
     left join branches b on b.id = u.branch_id
     where u.role = 'student' and u.student_id is not null
       and ($1::text is null or u.branch_id = $1)
     order by b.name asc, u.display_name asc`,
    [branchId],
  );
  const logs = await sql<{ student_id: string; status: string; count: string }>(
    `select student_id, status, count(*)::text as count
     from logs
     where log_date >= $1 and log_date <= $2
     group by student_id, status`,
    [from, to],
  );
  const byStudent = new Map<string, Record<string, number>>();
  for (const row of logs) {
    const current = byStudent.get(row.student_id) ?? {};
    current[row.status] = Number(row.count) || 0;
    byStudent.set(row.student_id, current);
  }
  const expected = dayCount(from, to) * PRAYER_KEYS.length;
  return students.map((student) => {
    const counts = byStudent.get(student.student_id) ?? {};
    const jamaah = counts.jamaah ?? 0;
    const individual = counts.individual ?? 0;
    const qaza = counts.qaza ?? 0;
    const missed = counts.missed ?? 0;
    return {
      studentId: student.id,
      name: student.name,
      branchName: student.branch_name,
      jamaah,
      individual,
      qaza,
      missed,
      unlogged: Math.max(0, expected - jamaah - individual - qaza - missed),
    };
  });
}

export async function attendanceReport(
  from: string,
  to: string,
  branchId: string | null,
): Promise<AttendanceReportRow[]> {
  const rows = await sql<{
    event_id: string;
    title: string;
    event_date: string;
    branch_name: string;
    student_name: string;
    status: string | null;
  }>(
    `select e.id as event_id, e.title, e.event_date::text as event_date, b.name as branch_name,
            u.display_name as student_name, m.status
     from attendance_events e
     join branches b on b.id = e.branch_id
     join users u on u.role = 'student' and u.branch_id = e.branch_id
     left join attendance_marks m on m.event_id = e.id and m.student_id = u.id
     where e.event_date >= $1 and e.event_date <= $2
       and ($3::text is null or e.branch_id = $3)
     order by e.event_date asc, e.title asc, u.display_name asc`,
    [from, to, branchId],
  );
  return rows.map((row) => ({
    eventId: row.event_id,
    title: row.title,
    date: String(row.event_date).slice(0, 10),
    branchName: row.branch_name,
    studentName: row.student_name,
    status: row.status ?? "unmarked",
  }));
}

export async function studentHistory(userId: string): Promise<{
  logs: { date: string; prayer: string; status: string }[];
  attendance: { title: string; date: string; startTime: string; status: string }[];
}> {
  const studentId = await studentRecordId(userId);
  const logs = await sql<{ date: string; prayer: string; status: string }>(
    `select log_date::text as date, prayer, status
     from logs where student_id = $1
     order by log_date desc, prayer asc
     limit 40`,
    [studentId],
  );
  const attendance = await sql<{ title: string; date: string; start_time: string; status: string | null }>(
    `select e.title, e.event_date::text as date, e.start_time, m.status
     from attendance_events e
     join users u on u.id = $1
     left join attendance_marks m on m.event_id = e.id and m.student_id = u.id
     where e.branch_id = u.branch_id
     order by e.event_date desc, e.start_time desc
     limit 40`,
    [userId],
  );
  return {
    logs: logs.map((row) => ({ date: String(row.date).slice(0, 10), prayer: row.prayer, status: row.status })),
    attendance: attendance.map((row) => ({
      title: row.title,
      date: String(row.date).slice(0, 10),
      startTime: row.start_time,
      status: row.status ?? "unmarked",
    })),
  };
}
