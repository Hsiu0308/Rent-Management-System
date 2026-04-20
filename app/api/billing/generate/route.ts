import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { generateBills } from "@/lib/billing-service";
import { createMockBillingGenerationResult, isE2EMockMode } from "@/lib/e2e-mock-store";
import { currentMonthKeyInTaipei } from "@/lib/time";
import { billingGenerateSchema, parseJson } from "@/lib/validators";

export async function POST(request: Request) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(billingGenerateSchema, await request.json().catch(() => ({})));

    if (isE2EMockMode()) {
      const billingMonth = payload.billingMonth ?? currentMonthKeyInTaipei();
      return NextResponse.json({ data: createMockBillingGenerationResult(billingMonth, payload.force ?? false) });
    }

    const result = await generateBills({
      billingMonth: payload.billingMonth ?? currentMonthKeyInTaipei(),
      force: payload.force,
      generatedBy: session?.user?.email,
    });

    return NextResponse.json({ data: result });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to generate bills",
      },
      { status: 400 }
    );
  }
}
