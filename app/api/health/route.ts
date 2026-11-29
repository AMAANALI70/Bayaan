import { NextResponse } from "next/server";
import { keyStatus } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Health + which keys are set (true/false only). Used for the "key not set" banner and Docker checks. */
export async function GET() {
  return NextResponse.json({ ok: true, keys: keyStatus() }, { headers: { "Cache-Control": "no-store" } });
}
