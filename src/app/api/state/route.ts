import { headers } from "next/headers";
import { viewerFromRequest } from "@/lib/auth";
import { labelForIso, muscatToday } from "@/lib/dates";
import { fail, json } from "@/lib/http";
import { activeStudents, logsFor, prayersFor, presidentExists } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const today = muscatToday();
    const ready = await presidentExists();
    const viewer = ready ? await viewerFromRequest(request) : null;
    const prayers = ready ? await prayersFor(today) : [];
    const students = ready && !viewer ? await activeStudents() : [];
    const logs = viewer?.role === "student" ? await logsFor(viewer.studentId, today) : {};
    return json({
      ready,
      viewer: viewer
        ? viewer.role === "president"
          ? { role: "president" }
          : { role: "student", name: viewer.name }
        : null,
      today,
      dateLabel: labelForIso(today),
      students,
      prayers,
      logs,
    });
  } catch (error) {
    return fail(error);
  }
}
