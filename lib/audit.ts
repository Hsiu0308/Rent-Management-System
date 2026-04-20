import { Prisma, PrismaClient } from "@prisma/client";

type PrismaClientLike = PrismaClient | Prisma.TransactionClient;

type AuditInput = {
  entityType: string;
  entityId: string;
  action: string;
  oldValues?: unknown;
  newValues?: unknown;
  changeReason?: string | null;
  operatedBy: string;
  relatedEntityId?: string | null;
};

function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function writeAuditLog(client: PrismaClientLike, input: AuditInput) {
  await client.auditLog.create({
    data: {
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      oldValues: toJsonValue(input.oldValues) ?? undefined,
      newValues: toJsonValue(input.newValues) ?? undefined,
      changeReason: input.changeReason ?? null,
      operatedBy: input.operatedBy,
      relatedEntityId: input.relatedEntityId ?? null,
    },
  });
}
