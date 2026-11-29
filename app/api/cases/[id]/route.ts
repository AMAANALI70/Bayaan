import { rateLimited, tooMany } from "@/lib/security";
import { NextResponse } from "next/server";
import { getCase } from "@/lib/store";
import { updateContact } from "@/lib/caseflow";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // complaint IDs are random; a per-IP limit makes guessing them impractical
  if (rateLimited(req, "case-read", 120)) return tooMany();
  const { id } = await params;
  const c = await getCase(id);
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ case: c });
}

/** Update contact details typed on screen (name / phone / address). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (rateLimited(req, "case-write", 30)) return tooMany();
  const { id } = await params;
  try {
    const body = await req.json();
    const c = await updateContact(id, body);
    return NextResponse.json({ case: c });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
