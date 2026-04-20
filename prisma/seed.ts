import { PrismaClient, RoomStatus } from "@prisma/client";

const prisma = new PrismaClient();

function toMonthKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function previousMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
}

async function main() {
  const room = await prisma.room.upsert({
    where: { roomNumber: "A101" },
    update: {},
    create: {
      roomNumber: "A101",
      listPrice: 12000,
      status: RoomStatus.OCCUPIED,
    },
  });

  const tenant = await prisma.tenant.upsert({
    where: { id: "seed-tenant-1" },
    update: {},
    create: {
      id: "seed-tenant-1",
      name: "王小明",
      contactPhone: "0912-000-000",
      emergencyContact: "王媽媽 0912-999-999",
    },
  });

  const contract = await prisma.contract.upsert({
    where: { id: "seed-contract-1" },
    update: {},
    create: {
      id: "seed-contract-1",
      roomId: room.id,
      tenantId: tenant.id,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      baseRent: 12000,
      electricityRate: 5,
      miscFee: 500,
      initialMeterReading: 1000,
      depositAmount: 24000,
    },
  });

  const now = new Date();
  const prev = previousMonth(now);

  await prisma.meterReading.upsert({
    where: {
      contractId_readingMonth: {
        contractId: contract.id,
        readingMonth: toMonthKey(prev),
      },
    },
    update: {
      reading: 1080,
    },
    create: {
      contractId: contract.id,
      readingMonth: toMonthKey(prev),
      reading: 1080,
      note: "seed",
    },
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
