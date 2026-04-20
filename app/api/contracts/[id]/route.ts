import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { parseJson, contractUpdateSchema } from "@/lib/validators";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

function parseDate(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid datetime: ${value}`);
  }
  return date;
}

export async function PATCH(request: Request, { params }: Params) {
  const { response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(contractUpdateSchema, await request.json());
    const { id } = await params;

    const overrides = payload.overrides;

    const updated = await prisma.$transaction(async (tx) => {
      const contract = await tx.contract.update({
        where: {
          id,
        },
        data: {
          roomId: payload.roomId,
          tenantId: payload.tenantId,
          startDate: payload.startDate ? parseDate(payload.startDate) : undefined,
          endDate: payload.endDate ? parseDate(payload.endDate) : payload.endDate,
          status: payload.status,
          baseRent: payload.baseRent,
          electricityRate: payload.electricityRate,
          miscFee: payload.miscFee,
          initialMeterReading: payload.initialMeterReading,
          depositAmount: payload.depositAmount,
          depositStatus: payload.depositStatus,
          notes: payload.notes,
        },
      });

      if (overrides) {
        await tx.contractChargeOverride.deleteMany({
          where: {
            contractId: id,
          },
        });

        if (overrides.length > 0) {
          await tx.contractChargeOverride.createMany({
            data: overrides.map((item) => ({
              contractId: id,
              startMonth: item.startMonth,
              endMonth: item.endMonth,
              overriddenBaseRent: item.overriddenBaseRent,
              reason: item.reason,
            })),
          });
        }
      }

      return contract;
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to update contract",
      },
      { status: 400 }
    );
  }
}
