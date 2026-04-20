import { WorkItemType } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { writeAuditLog } from "@/lib/audit";
import { recalculateBillsForMeterReading } from "@/lib/billing-service";
import { applyMockMeterReading, isE2EMockMode } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, meterReadingCreateSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(meterReadingCreateSchema, await request.json());
    const operatedBy = session?.user?.email ?? "system";

    if (isE2EMockMode()) {
      const reading = applyMockMeterReading(payload);
      return NextResponse.json({ data: reading }, { status: 201 });
    }

    const contract = await prisma.contract.findUnique({
      where: {
        id: payload.contractId,
      },
    });

    if (!contract) {
      throw new Error("Contract not found");
    }

    const previous = await prisma.meterReading.findFirst({
      where: {
        contractId: payload.contractId,
        readingMonth: {
          lt: payload.readingMonth,
        },
      },
      orderBy: {
        readingMonth: "desc",
      },
    });

    const previousMeter = previous?.reading ?? contract.initialMeterReading;

    if (payload.reading < previousMeter) {
      throw new Error("Current meter must be greater than or equal to previous meter");
    }

    const existing = await prisma.meterReading.findUnique({
      where: {
        contractId_readingMonth: {
          contractId: payload.contractId,
          readingMonth: payload.readingMonth,
        },
      },
    });

    const normalizedNote = payload.note?.trim() || null;
    const shouldClearAutoPlaceholderNote =
      Boolean(existing?.note?.startsWith("[AUTO]")) &&
      existing?.reading !== payload.reading &&
      normalizedNote === existing?.note;

    const nextNote = shouldClearAutoPlaceholderNote ? null : normalizedNote;

    const reading = await prisma.meterReading.upsert({
      where: {
        contractId_readingMonth: {
          contractId: payload.contractId,
          readingMonth: payload.readingMonth,
        },
      },
      update: {
        reading: payload.reading,
        note: nextNote,
      },
      create: {
        contractId: payload.contractId,
        readingMonth: payload.readingMonth,
        reading: payload.reading,
        note: nextNote,
      },
    });

    await writeAuditLog(prisma, {
      entityType: "MeterReading",
      entityId: reading.id,
      action: existing ? "UPDATE" : "CREATE",
      oldValues: existing
        ? {
            reading: existing.reading,
            note: existing.note,
          }
        : undefined,
      newValues: {
        reading: reading.reading,
        note: reading.note,
        readingMonth: reading.readingMonth,
      },
      changeReason: existing ? "Updated meter reading" : "Created meter reading",
      operatedBy,
      relatedEntityId: payload.contractId,
    });

    await recalculateBillsForMeterReading({
      contractId: payload.contractId,
      readingMonth: payload.readingMonth,
      operatedBy,
    });

    await prisma.workItem.updateMany({
      where: {
        contractId: payload.contractId,
        type: WorkItemType.MISSING_METER,
        usageMonth: payload.readingMonth,
        resolvedAt: null,
      },
      data: {
        resolvedAt: new Date(),
      },
    });

    return NextResponse.json({ data: reading }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to write meter reading",
      },
      { status: 400 }
    );
  }
}
