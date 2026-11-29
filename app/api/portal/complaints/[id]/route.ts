import { NextResponse } from "next/server";
import { setStatus } from "@/lib/caseflow";
import { officerAuth } from "@/lib/security";
import type { CaseStatus } from "@/lib/types";

export const runtime = "nodejs";

const ALLOWED: CaseStatus[] = ["UNDER_REVIEW", "FIR_REGISTERED", "INVESTIGATION", "CLOSED", "REJECTED"];

/** Officer action on the simulated portal → status change → Telegram push. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const denied = officerAuth(req);
  if (denied) return denied;
  try {
    const { status, note, io } = (await req.json()) as { status: CaseStatus; note?: string; io?: string };
    if (!ALLOWED.includes(status)) throw new Error("Invalid status");
    const c = await setStatus(id, status, { note, io });
    return NextResponse.json({ case: c });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
