import { ContractStatus, RoomStatus } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { isE2EMockMode, listMockContracts } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, contractCreateSchema } from "@/lib/validators";

function parseDate(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid datetime: ${value}`);
  }
  return date;
}

export async function GET() {
  const { response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  if (isE2EMockMode()) {
    return NextResponse.json({ data: listMockContracts() });
  }

  const contracts = await prisma.contract.findMany({
    include: {
      room: true,
      tenant: true,
      chargeOverrides: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return NextResponse.json({ data: contracts });
}

export async function POST(request: Request) {
  const { response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(contractCreateSchema, await request.json());

    const startDate = parseDate(payload.startDate);
    const endDate = payload.endDate ? parseDate(payload.endDate) : null;

    if (endDate && endDate < startDate) {
      throw new Error("Contract endDate must be >= startDate");
    }

    const overlap = await prisma.contract.findFirst({
      where: {
        roomId: payload.roomId,
        status: ContractStatus.ACTIVE,
        OR: [{ endDate: null }, { endDate: { gte: startDate } }],
        ...(endDate ? { startDate: { lte: endDate } } : {}),
      },
      select: {
        id: true,
      },
    });

    if (overlap) {
      throw new Error("Overlapping active contract exists for this room");
    }

    const contract = await prisma.contract.create({
      data: {
        roomId: payload.roomId,
        tenantId: payload.tenantId,
        startDate,
        endDate,
        status: payload.status ?? ContractStatus.ACTIVE,
        baseRent: payload.baseRent,
        electricityRate: payload.electricityRate,
        miscFee: payload.miscFee ?? null,
        initialMeterReading: payload.initialMeterReading,
        depositAmount: payload.depositAmount ?? 0,
        depositStatus: payload.depositStatus,
        notes: payload.notes,
        chargeOverrides: payload.overrides
          ? {
              create: payload.overrides.map((item) => ({
                startMonth: item.startMonth,
                endMonth: item.endMonth,
                overriddenBaseRent: item.overriddenBaseRent,
                reason: item.reason,
              })),
            }
          : undefined,
      },
      include: {
        chargeOverrides: true,
      },
    });

    if (contract.status === ContractStatus.ACTIVE) {
      await prisma.room.update({
        where: {
          id: contract.roomId,
        },
        data: {
          status: RoomStatus.OCCUPIED,
        },
      });
    }

    return NextResponse.json({ data: contract }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to create contract",
      },
      { status: 400 }
    );
  }
}
