import { NextResponse } from "next/server";

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export function safeMessage(error: unknown, fallback = "صار مشكل صغير، جرّب مرة أخرى.") {
  if (error instanceof Error && error.message === "Supabase is not configured.") {
    return "المساحة ما زالت تحتاج ربط قاعدة البيانات.";
  }
  return fallback;
}
