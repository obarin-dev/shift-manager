import { NextResponse } from "next/server";
import { forbiddenResponse, unauthorizedResponse } from "@/lib/api-auth";
import { getSession, isAdminOrManager } from "@/lib/auth-session";
import { getRequestDeadlineDay, updateRequestDeadlineDay } from "@/lib/nursery-db";
import { isValidRequestDeadlineDay } from "@/lib/request-deadline";

export const runtime = "nodejs";

export async function GET() {
  const session = await getSession();
  if (!session) return unauthorizedResponse();
  if (!isAdminOrManager(session.role)) return forbiddenResponse();

  try {
    return NextResponse.json({ data: { deadline_day: await getRequestDeadlineDay() } });
  } catch (error) {
    console.error("[GET /api/nursery/request-deadline]", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return unauthorizedResponse();
  if (session.role !== "admin") return forbiddenResponse();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  // null は「決めない」。項目の抜けを「決めない」と取り違えないよう、undefined は拒否する
  const day = (body as { deadline_day?: unknown } | null)?.deadline_day;
  if (day !== null && !isValidRequestDeadlineDay(day)) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  try {
    return NextResponse.json({ data: { deadline_day: await updateRequestDeadlineDay(day) } });
  } catch (error) {
    console.error("[PATCH /api/nursery/request-deadline]", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
