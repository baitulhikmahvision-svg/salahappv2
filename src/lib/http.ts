import "server-only";

import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const COOKIE = "salah_session";

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export function refuseCrossSite(request: Request): NextResponse | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
  }
  if (!site) {
    const origin = request.headers.get("origin");
    if (!origin || origin === "null") {
      return NextResponse.json({ error: "Cross-site request refused." }, { status: 403 });
    }
  }
  return null;
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 8_000) throw new ApiError(413, "That request is too large.");
  if (!text.trim()) throw new ApiError(400, "The request was empty.");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError(400, "Send valid JSON.");
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function json(data: unknown, init?: { status?: number; token?: string; clear?: boolean }) {
  const response = NextResponse.json(data, { status: init?.status ?? 200 });
  if (init?.token) {
    response.cookies.set(COOKIE, init.token, cookieOptions(60 * 60 * 24 * 30));
  }
  if (init?.clear) {
    response.cookies.set(COOKIE, "", cookieOptions(0));
  }
  return response;
}

export function fail(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("request failed");
  return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
}

export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}
