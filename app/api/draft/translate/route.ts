import { NextResponse } from "next/server";
import { ensureLocal } from "@/lib/caseflow";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const { caseId } = await req.json();
    const c = await ensureLocal(caseId);
    return NextResponse.json({ case: c });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
