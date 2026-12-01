import { NextResponse } from "next/server";
import { ApiAuthError } from "@/lib/auth";

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export function jsonError(status: number, code: string, message: string, extra?: object): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(extra ?? {}),
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiAuthError) {
    return jsonError(err.status, err.code, err.message);
  }
  console.error("[API Error]", err);
  return jsonError(500, "INTERNAL_ERROR", "An unexpected server error occurred. Please retry.");
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "local";
  return request.headers.get("x-real-ip") || "local";
}
