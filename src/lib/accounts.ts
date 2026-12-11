import "server-only";

import { randomUUID } from "node:crypto";
import {
  cleanBranchName,
  cleanName,
  cleanPassword,
  cleanUsername,
  dropOtherSessions,
  dropSessions,
  generatePassword,
  hashSecret,
  verifySecret,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { ApiError } from "@/lib/http";
import { PRAYER_KEYS, type BranchRow, type PersonRow, type Role, type Viewer } from "@/lib/types";

type UserRow = {
  id: string;
  role: Role;
  username: string;
  password_hash: string;
  display_name: string;
  branch_id: string | null;
  student_id: string | null;
  active: boolean;
  branch_active: boolean | null;
  branch_name: string | null;
};

export async function superExists(): Promise<boolean> {
  const rows = await sql<{ id: string }>("select id from users where role = 'super' limit 1");
  return rows.length > 0;
}

export async function presidentExists(): Promise<boolean> {
  const rows = await sql<{ id: number }>("select id from president where id = 1");
  return rows.length > 0;
}

export async function presidentHash(): Promise<string | null> {
  const rows = await sql<{ password_hash: string }>("select password_hash from president where id = 1");
  return rows[0]?.password_hash ?? null;
}

async function usernameTaken(username: string): Promise<boolean> {
  const rows = await sql<{ id: string }>("select id from users where lower(username) = $1", [username]);
  return rows.length > 0;
}

async function seedBranchOffsets(branchId: string, copyExisting: boolean): Promise<void> {
  const existing = copyExisting
    ? await sql<{ prayer: string; offset_minutes: number }>("select prayer, offset_minutes from settings")
    : [];
  const byPrayer = new Map(existing.map((row) => [row.prayer, Number(row.offset_minutes) || 0]));
  for (const prayer of PRAYER_KEYS) {
    await sql(
      `insert into branch_settings (branch_id, prayer, offset_minutes) values ($1, $2, $3)
       on conflict (branch_id, prayer) do nothing`,
      [branchId, prayer, byPrayer.get(prayer) ?? 0],
    );
  }
}

export async function createSuper(username: string, password: string, displayName: string): Promise<string> {
  if (await superExists()) throw new ApiError(409, "The super admin account is already set.");
  if (await usernameTaken(username)) throw new ApiError(409, "That username is already used.");
  const id = randomUUID();
  try {
    await sql(
      `insert into users (id, role, username, password_hash, display_name)
       values ($1, 'super', $2, $3, $4)`,
      [id, username, await hashSecret(password), displayName],
    );
  } catch (error) {
    if (await superExists()) throw new ApiError(409, "The super admin account is already set.");
    throw error;
  }
  return id;
}

export async function findLogin(username: string, role: Role): Promise<UserRow | null> {
  const rows = await sql<UserRow>(
    `select u.id, u.role, u.username, u.password_hash, u.display_name, u.branch_id, u.student_id,
            u.active, b.active as branch_active, b.name as branch_name
     from users u
     left join branches b on b.id = u.branch_id
     where lower(u.username) = $1 and u.role = $2`,
    [username, role],
  );
  const row = rows[0];
  if (!row) return null;
  return { ...row, active: Boolean(row.active), branch_active: row.branch_active == null ? null : Boolean(row.branch_active) };
}

export async function listBranches(): Promise<BranchRow[]> {
  const rows = await sql<{ id: string; name: string; active: boolean; students: string; admins: string }>(
    `select b.id, b.name, b.active,
            count(u.id) filter (where u.role = 'student')::text as students,
            count(u.id) filter (where u.role = 'branch_admin')::text as admins
     from branches b
     left join users u on u.branch_id = b.id
     group by b.id, b.name, b.active, b.created_at
     order by b.created_at asc, b.name asc`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    active: Boolean(row.active),
    students: Number(row.students) || 0,
    admins: Number(row.admins) || 0,
  }));
}

export async function getBranch(id: string): Promise<{ id: string; name: string; active: boolean } | null> {
  const rows = await sql<{ id: string; name: string; active: boolean }>(
    "select id, name, active from branches where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: row.id, name: row.name, active: Boolean(row.active) };
}

export async function createBranch(name: string): Promise<BranchRow> {
  const clash = await sql<{ id: string }>("select id from branches where lower(name) = lower($1)", [name]);
  if (clash.length > 0) throw new ApiError(409, "A branch with that name already exists.");
  const count = await sql<{ count: string }>("select count(*)::text as count from branches");
  if (Number(count[0]?.count ?? 0) >= 80) throw new ApiError(400, "The branch list is full.");
  const id = randomUUID();
  await sql("insert into branches (id, name) values ($1, $2)", [id, name]);
  const first = Number(count[0]?.count ?? 0) === 0;
  await seedBranchOffsets(id, first);
  return { id, name, active: true, students: 0, admins: 0 };
}

export async function setBranchActive(id: string, active: boolean): Promise<void> {
  const branch = await getBranch(id);
  if (!branch) throw new ApiError(404, "That branch is not on the list.");
  await sql("update branches set active = $1 where id = $2", [active, id]);
  if (!active) {
    await sql(
      "delete from user_sessions where user_id in (select id from users where branch_id = $1)",
      [id],
    );
  }
}

export async function listPeople(branchId: string | null, role?: Role): Promise<PersonRow[]> {
  const rows = await sql<{
    id: string;
    display_name: string;
    username: string;
    active: boolean;
    branch_id: string | null;
    branch_name: string | null;
    role: Role;
  }>(
    `select u.id, u.display_name, u.username, u.active, u.branch_id, b.name as branch_name, u.role
     from users u
     left join branches b on b.id = u.branch_id
     where ($1::text is null or u.branch_id = $1)
       and ($2::text is null or u.role = $2)
       and u.role <> 'super'
     order by b.name asc nulls last, u.role asc, u.display_name asc`,
    [branchId, role ?? null],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.display_name,
    username: row.username,
    active: Boolean(row.active),
    branchId: row.branch_id,
    branchName: row.branch_name,
    role: row.role,
  }));
}

export async function createBranchAdmin(
  branchId: string,
  name: string,
  username: string,
): Promise<{ id: string; username: string; password: string }> {
  const branch = await getBranch(branchId);
  if (!branch) throw new ApiError(404, "That branch is not on the list.");
  if (await usernameTaken(username)) throw new ApiError(409, "That username is already used.");
  const password = generatePassword();
  const id = randomUUID();
  await sql(
    `insert into users (id, role, username, password_hash, display_name, branch_id)
     values ($1, 'branch_admin', $2, $3, $4, $5)`,
    [id, username, await hashSecret(password), name, branchId],
  );
  return { id, username, password };
}

export async function createStudent(
  branchId: string,
  name: string,
  username: string,
): Promise<{ id: string; username: string; password: string }> {
  const branch = await getBranch(branchId);
  if (!branch) throw new ApiError(404, "That branch is not on the list.");
  if (await usernameTaken(username)) throw new ApiError(409, "That username is already used.");
  const count = await sql<{ count: string }>("select count(*)::text as count from users where role = 'student'");
  if (Number(count[0]?.count ?? 0) >= 2000) throw new ApiError(400, "The student list is full.");
  const password = generatePassword();
  const id = randomUUID();
  const studentId = randomUUID();
  await sql("insert into students (id, name, code_hash) values ($1, $2, $3)", [
    studentId,
    name,
    await hashSecret(password),
  ]);
  await sql(
    `insert into users (id, role, username, password_hash, display_name, branch_id, student_id)
     values ($1, 'student', $2, $3, $4, $5, $6)`,
    [id, username, await hashSecret(password), name, branchId, studentId],
  );
  return { id, username, password };
}

export async function getUser(id: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>(
    `select u.id, u.role, u.username, u.password_hash, u.display_name, u.branch_id, u.student_id,
            u.active, b.active as branch_active, b.name as branch_name
     from users u
     left join branches b on b.id = u.branch_id
     where u.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return { ...row, active: Boolean(row.active) };
}

export async function resetPassword(id: string): Promise<string> {
  const user = await getUser(id);
  if (!user || user.role === "super") throw new ApiError(404, "That account is not on the list.");
  const password = generatePassword();
  await sql("update users set password_hash = $1 where id = $2", [await hashSecret(password), id]);
  await dropSessions(id);
  return password;
}

export async function setUserActive(id: string, active: boolean): Promise<void> {
  const user = await getUser(id);
  if (!user || user.role === "super") throw new ApiError(404, "That account is not on the list.");
  await sql("update users set active = $1 where id = $2", [active, id]);
  if (user.student_id) await sql("update students set active = $1 where id = $2", [active, user.student_id]);
  if (!active) await dropSessions(id);
}

export async function moveStudent(id: string, branchId: string): Promise<void> {
  const user = await getUser(id);
  if (!user || user.role !== "student") throw new ApiError(404, "That student is not on the list.");
  const branch = await getBranch(branchId);
  if (!branch) throw new ApiError(404, "That branch is not on the list.");
  await sql("update users set branch_id = $1 where id = $2", [branchId, id]);
}

export async function changeOwnPassword(
  userId: string,
  current: string,
  next: string,
  request: Request,
): Promise<void> {
  const user = await getUser(userId);
  if (!user) throw new ApiError(401, "Sign in to continue.");
  if (!(await verifySecret(current, user.password_hash))) {
    throw new ApiError(401, "The current password is not right.");
  }
  await sql("update users set password_hash = $1 where id = $2", [await hashSecret(next), userId]);
  await dropOtherSessions(userId, request);
}

export async function legacyStudents(): Promise<{ id: string; name: string; active: boolean }[]> {
  return sql<{ id: string; name: string; active: boolean }>(
    `select s.id, s.name, s.active
     from students s
     where not exists (select 1 from users u where u.student_id = s.id)
     order by s.created_at asc, s.name asc`,
  );
}

export async function assignLegacyStudent(
  studentId: string,
  branchId: string,
  username: string,
): Promise<{ username: string; password: string }> {
  const rows = await sql<{ id: string; name: string; active: boolean }>(
    "select id, name, active from students where id = $1",
    [studentId],
  );
  const student = rows[0];
  if (!student) throw new ApiError(404, "That student is not on the list.");
  const linked = await sql<{ id: string }>("select id from users where student_id = $1", [studentId]);
  if (linked.length > 0) throw new ApiError(409, "That student already has a username.");
  const branch = await getBranch(branchId);
  if (!branch) throw new ApiError(404, "That branch is not on the list.");
  if (await usernameTaken(username)) throw new ApiError(409, "That username is already used.");
  const password = generatePassword();
  await sql(
    `insert into users (id, role, username, password_hash, display_name, branch_id, student_id, active)
     values ($1, 'student', $2, $3, $4, $5, $6, $7)`,
    [randomUUID(), username, await hashSecret(password), student.name, branchId, studentId, Boolean(student.active)],
  );
  return { username, password };
}

export function requireFields(input: {
  name?: unknown;
  username?: unknown;
  branchName?: unknown;
}): { name: string; username: string } {
  const name = cleanName(input.name);
  const username = cleanUsername(input.username);
  if (!name) throw new ApiError(400, "Use a name of 2 to 60 letters.");
  if (!username) throw new ApiError(400, "Use a username of 3 to 32 letters, numbers, dots, or dashes.");
  return { name, username };
}

export function requireBranchName(value: unknown): string {
  const name = cleanBranchName(value);
  if (!name) throw new ApiError(400, "Use a branch name of 2 to 60 characters.");
  return name;
}

export function requirePassword(value: unknown): string {
  const password = cleanPassword(value);
  if (!password) throw new ApiError(400, "Use a password of 8 to 72 characters.");
  return password;
}

export function assertBranchAccess(viewer: Viewer, branchId: string): void {
  if (viewer.role === "super") return;
  if (viewer.role === "branch_admin" && viewer.branchId === branchId) return;
  throw new ApiError(403, "That branch is outside your account.");
}
