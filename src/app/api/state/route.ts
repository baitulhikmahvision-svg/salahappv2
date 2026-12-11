import { headers } from "next/headers";
import { presidentExists, superExists } from "@/lib/accounts";
import { viewerFromRequest } from "@/lib/auth";
import { labelForIso, muscatToday } from "@/lib/dates";
import { fail, json } from "@/lib/http";
import { logsFor, prayersFor, studentRecordId } from "@/lib/store";

export async function GET(request: Request) {
  try {
    await headers();
    const today = muscatToday();
    const ready = await superExists();
    const needsClaim = !ready && (await presidentExists());
    const needsSetupCode =
      !ready &&
      !needsClaim &&
      ((process.env.SETUP_SECRET?.trim() ?? "") !== "" || (process.env.CURSOR_APP_ID?.trim() ?? "") !== "");
    const viewer = ready ? await viewerFromRequest(request) : null;
    const prayers = viewer?.branchId ? await prayersFor(today, viewer.branchId) : [];
    const logs =
      viewer?.role === "student" ? await logsFor(await studentRecordId(viewer.id), today) : {};
    return json({
      ready,
      needsClaim,
      needsSetupCode,
      viewer,
      today,
      dateLabel: labelForIso(today),
      prayers,
      logs,
    });
  } catch (error) {
    return fail(error);
  }
}
