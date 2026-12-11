import { normalizeCode, openSession } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { checkStudentCode } from "@/lib/store";

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.studentId !== "string" || typeof body.code !== "string") {
      throw new ApiError(400, "Choose your name and enter your code.");
    }
    const code = normalizeCode(body.code);
    if (code.length !== 8) throw new ApiError(401, "That code does not match this student.");
    const student = await checkStudentCode(body.studentId, code);
    const token = await openSession("student", student.id);
    return json({ ok: true, name: student.name }, { token });
  } catch (error) {
    return fail(error);
  }
}
