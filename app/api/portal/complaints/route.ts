import { NextResponse } from "next/server";
import { fileToPortal } from "@/lib/caseflow";
import { listCases } from "@/lib/store";

export const runtime = "nodejs";

/** SIMULATED e-FIR portal intake API — Bayaan "files" complaints here. */
export async function POST(req: Request) {
  try {
    const { caseId } = await req.json();
    const c = await fileToPortal(caseId);
    return NextResponse.json({ ackNo: c.portal!.ackNo, station: c.portal!.station, case: c });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

/** Officer inbox: everything that has reached the portal. */
export async function GET() {
  const cases = (await listCases(200)).filter((c) => c.portal);
  return NextResponse.json({ cases });
}
