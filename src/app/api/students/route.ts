import { headers } from "next/headers";
import { cleanName, viewerFromRequest } from "@/lib/auth";
import { ApiError, fail, isRecord, json, readJson, refuseCrossSite } from "@/lib/http";
import { addStudent, allStudents } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    return json({ students: await allStudents() });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await viewerFromRequest(request);
    if (!viewer || viewer.role !== "president") throw new ApiError(401, "Sign in as the president.");
    const body = await readJson(request);
    if (!isRecord(body)) throw new ApiError(400, "Send the student's name.");
    const name = cleanName(body.name);
    if (!name) throw new ApiError(400, "Use a name of 2 to 60 letters.");
    return json(await addStudent(name));
  } catch (error) {
    return fail(error);
  }
}
