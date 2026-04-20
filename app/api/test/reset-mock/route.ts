import { NextResponse } from "next/server";

import { isE2EMockMode, resetMockState } from "@/lib/e2e-mock-store";

export async function POST() {
  if (!isE2EMockMode()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  resetMockState();
  return NextResponse.json({ ok: true });
}
