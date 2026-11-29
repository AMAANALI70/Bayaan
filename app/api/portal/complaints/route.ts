import { NextResponse } from "next/server";
import { fileToPortal } from "@/lib/caseflow";
import { listCases } from "@/lib/store";
import { officerAuth, rateLimited, tooMany } from "@/lib/security";

export const runtime = "nodejs";

/** SIMULATED e-FIR portal intake API — Bayaan "files" complaints here. */
export async function POST(req: Request) {
  if (rateLimited(req, "file", 10)) return tooMany();
  try {
    const { caseId } = await req.json();
    const c = await fileToPortal(caseId);
    return NextResponse.json({ ackNo: c.portal!.ackNo, station: c.portal!.station, case: c });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

/** Officer inbox: everything that has reached the portal. Contains personal data, so it needs the officer PIN. */
export async function GET(req: Request) {
  const denied = officerAuth(req);
  if (denied) return denied;
  const cases = (await listCases(200)).filter((c) => c.portal);
  return NextResponse.json({ cases }, { headers: { "Cache-Control": "no-store" } });
}
