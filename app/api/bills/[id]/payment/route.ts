import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { writeAuditLog } from "@/lib/audit";
import { validatePaymentState } from "@/lib/billing-service";
import { applyMockPaymentUpdate, findMockBill, isE2EMockMode } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, paymentUpdateSchema } from "@/lib/validators";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

export async function PATCH(request: Request, { params }: Params) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(paymentUpdateSchema, await request.json());
    const { id } = await params;
    const operatedBy = session?.user?.email ?? "system";

    if (isE2EMockMode()) {
      const mockBill = findMockBill(id);

      if (!mockBill) {
        return NextResponse.json({ error: "Bill not found" }, { status: 404 });
      }

      const status = validatePaymentState(mockBill.amountDue, payload.paidAmount, payload.status);
      const updated = applyMockPaymentUpdate({
        billId: id,
        paidAmount: payload.paidAmount,
        status,
        note: payload.note,
      });

      return NextResponse.json({ data: updated });
    }

    const bill = await prisma.bill.findUnique({
      where: {
        id,
      },
    });

    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }

    const status = validatePaymentState(bill.amountDue, payload.paidAmount, payload.status);

    const updated = await prisma.bill.update({
      where: {
        id,
      },
      data: {
        paidAmount: payload.paidAmount,
        status,
        note: payload.note,
      },
    });

    await writeAuditLog(prisma, {
      entityType: "Bill",
      entityId: id,
      action: "UPDATE_PAYMENT",
      oldValues: {
        paidAmount: bill.paidAmount,
        status: bill.status,
        note: bill.note,
      },
      newValues: {
        paidAmount: updated.paidAmount,
        status: updated.status,
        note: updated.note,
      },
      changeReason: "Updated bill payment",
      operatedBy,
      relatedEntityId: bill.contractId,
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to update payment",
      },
      { status: 400 }
    );
  }
}
