import { ContractStatus } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireOwnerApiSession } from "@/lib/auth-guard";
import { writeAuditLog } from "@/lib/audit";
import { applyMockRoomUpdate, isE2EMockMode } from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { parseJson, roomUpdateSchema } from "@/lib/validators";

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
    const payload = parseJson(roomUpdateSchema, await request.json());
    const { id } = await params;
    const operatedBy = session?.user?.email ?? "system";

    if (isE2EMockMode()) {
      const result = applyMockRoomUpdate({
        id,
        roomNumber: payload.roomNumber,
        listPrice: payload.listPrice,
        status: payload.status,
        syncActiveContracts: payload.syncActiveContracts,
      });

      if (!result) {
        throw new Error("Room not found");
      }

      return NextResponse.json({
        data: result.room,
        meta: {
          syncedContracts: result.syncedContracts,
        },
      });
    }

    const { syncActiveContracts, ...roomData } = payload;

    if (syncActiveContracts && roomData.listPrice === undefined) {
      throw new Error("syncActiveContracts requires listPrice to be updated");
    }

    const result = await prisma.$transaction(async (tx) => {
      const previous = await tx.room.findUnique({
        where: {
          id,
        },
      });

      if (!previous) {
        throw new Error("Room not found");
      }

      const room = await tx.room.update({
        where: {
          id,
        },
        data: roomData,
      });

      let syncedContracts = 0;

      if (syncActiveContracts && roomData.listPrice !== undefined) {
        const activeContracts = await tx.contract.findMany({
          where: {
            roomId: id,
            status: ContractStatus.ACTIVE,
          },
          select: {
            id: true,
            baseRent: true,
          },
        });

        if (activeContracts.length > 0) {
          await tx.contract.updateMany({
            where: {
              roomId: id,
              status: ContractStatus.ACTIVE,
            },
            data: {
              baseRent: roomData.listPrice,
            },
          });

          syncedContracts = activeContracts.length;

          for (const contract of activeContracts) {
            await writeAuditLog(tx, {
              entityType: "Contract",
              entityId: contract.id,
              action: "SYNC_BASE_RENT",
              oldValues: {
                baseRent: contract.baseRent,
              },
              newValues: {
                baseRent: roomData.listPrice,
              },
              changeReason: `Synced from room ${previous.roomNumber} listPrice update`,
              operatedBy,
              relatedEntityId: room.id,
            });
          }
        }
      }

      await writeAuditLog(tx, {
        entityType: "Room",
        entityId: room.id,
        action: "UPDATE",
        oldValues: {
          roomNumber: previous.roomNumber,
          listPrice: previous.listPrice,
          status: previous.status,
        },
        newValues: {
          roomNumber: room.roomNumber,
          listPrice: room.listPrice,
          status: room.status,
          syncActiveContracts: Boolean(syncActiveContracts),
          syncedContracts,
        },
        changeReason: syncActiveContracts ? "Updated room and synced active contracts" : "Updated room",
        operatedBy,
      });

      return {
        room,
        syncedContracts,
      };
    });

    return NextResponse.json({
      data: result.room,
      meta: {
        syncedContracts: result.syncedContracts,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to update room",
      },
      { status: 400 }
    );
  }
}
