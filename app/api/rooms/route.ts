import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { writeAuditLog } from "@/lib/audit";
import { createMockRoom, isE2EMockMode, listMockRooms } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, roomCreateSchema } from "@/lib/validators";

export async function GET() {
  const { response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  if (isE2EMockMode()) {
    return NextResponse.json({ data: listMockRooms() });
  }

  const rooms = await prisma.room.findMany({
    orderBy: {
      roomNumber: "asc",
    },
  });

  return NextResponse.json({ data: rooms });
}

export async function POST(request: Request) {
  const { session, response } = await requireOwnerApiSession();
  if (response) {
    return response;
  }

  try {
    const payload = parseJson(roomCreateSchema, await request.json());

    if (isE2EMockMode()) {
      const room = createMockRoom(payload);
      return NextResponse.json({ data: room }, { status: 201 });
    }

    const operatedBy = session?.user?.email ?? "system";

    const room = await prisma.$transaction(async (tx) => {
      const created = await tx.room.create({
        data: payload,
      });

      await writeAuditLog(tx, {
        entityType: "Room",
        entityId: created.id,
        action: "CREATE",
        newValues: {
          roomNumber: created.roomNumber,
          listPrice: created.listPrice,
          status: created.status,
        },
        changeReason: "Created room",
        operatedBy,
      });

      return created;
    });

    return NextResponse.json({ data: room }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to create room",
      },
      { status: 400 }
    );
  }
}
