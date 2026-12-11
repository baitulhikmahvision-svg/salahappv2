import { headers } from "next/headers";
import { cleanText, requireViewer } from "@/lib/auth";
import { deleteBook, listBooks, readBook, saveBook } from "@/lib/desk";
import { ApiError, fail, isRecord, json, readJson, readLimitedBody, refuseCrossSite } from "@/lib/http";
import { MAX_PDF_BYTES, MAX_PDF_LABEL, MAX_PDF_REQUEST_BYTES } from "@/lib/limits";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    await headers();
    await requireViewer(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return json({ books: await listBooks() });
    const book = await readBook(id);
    const download = new URL(request.url).searchParams.get("download") === "1";
    return new NextResponse(Buffer.from(book.bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `${download ? "attachment" : "inline"}; filename="${book.filename}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can upload a book.");
    let raw: Uint8Array;
    try {
      raw = await readLimitedBody(request, MAX_PDF_REQUEST_BYTES);
    } catch (error) {
      if (error instanceof ApiError && error.status === 413) {
        throw new ApiError(413, `A PDF must be ${MAX_PDF_LABEL} or smaller.`);
      }
      throw error;
    }
    const form = await new Response(Buffer.from(raw), {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
    const title = cleanText(form.get("title"), 80);
    const file = form.get("file");
    if (!title) throw new ApiError(400, "Give the book a title of up to 80 characters.");
    if (!(file instanceof File)) throw new ApiError(400, "Choose a PDF file.");
    if (file.size > MAX_PDF_BYTES) throw new ApiError(400, `A PDF must be ${MAX_PDF_LABEL} or smaller.`);
    if (file.size < 5) throw new ApiError(400, "Choose a PDF file.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    await saveBook(title, file.name || "book.pdf", bytes);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  try {
    const viewer = await requireViewer(request);
    if (viewer.role !== "super") throw new ApiError(403, "Only the super admin can remove a book.");
    const body = await readJson(request);
    if (!isRecord(body) || typeof body.id !== "string") throw new ApiError(400, "Choose a book.");
    await deleteBook(body.id);
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
