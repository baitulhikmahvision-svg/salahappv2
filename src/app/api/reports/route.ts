import { headers } from "next/headers";
import { assertBranchAccess } from "@/lib/accounts";
import { requireViewer } from "@/lib/auth";
import { ApiError, fail, json } from "@/lib/http";
import { assertRange, attendanceReport, salahReport } from "@/lib/store";
import type { AttendanceReportRow, SalahReportRow } from "@/lib/types";

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[\s]*[=+\-@\t\r]/.test(text) || /^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function salahCsv(rows: SalahReportRow[]): string {
  const lines = ["Branch,Student,Jamaah,Individual,Qaza,Missed,Not logged"];
  for (const row of rows) {
    lines.push(
      [row.branchName, row.name, row.jamaah, row.individual, row.qaza, row.missed, row.unlogged].map(csvCell).join(","),
    );
  }
  return lines.join("\n");
}

function attendanceCsv(rows: AttendanceReportRow[]): string {
  const lines = ["Branch,Date,Event,Student,Status"];
  for (const row of rows) {
    lines.push([row.branchName, row.date, row.title, row.studentName, row.status].map(csvCell).join(","));
  }
  return lines.join("\n");
}

export async function GET(request: Request) {
  try {
    await headers();
    const viewer = await requireViewer(request);
    if (viewer.role === "student") throw new ApiError(403, "Students cannot open branch reports.");
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") === "attendance" ? "attendance" : "salah";
    const range = assertRange(url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? "");
    const requested = url.searchParams.get("branchId");
    const branchId =
      viewer.role === "branch_admin" ? viewer.branchId : requested && requested !== "all" ? requested : null;
    if (viewer.role === "branch_admin") {
      if (!branchId) throw new ApiError(403, "This admin has no branch.");
      assertBranchAccess(viewer, branchId);
    } else if (branchId) {
      assertBranchAccess(viewer, branchId);
    }
    if (kind === "attendance") {
      const rows = await attendanceReport(range.from, range.to, branchId);
      if (url.searchParams.get("format") === "csv") {
        return new Response(attendanceCsv(rows), {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="attendance-report.csv"',
          },
        });
      }
      return json({ kind, from: range.from, to: range.to, rows });
    }
    const rows = await salahReport(range.from, range.to, branchId);
    if (url.searchParams.get("format") === "csv") {
      return new Response(salahCsv(rows), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": 'attachment; filename="salah-report.csv"',
        },
      });
    }
    return json({ kind, from: range.from, to: range.to, rows });
  } catch (error) {
    return fail(error);
  }
}
