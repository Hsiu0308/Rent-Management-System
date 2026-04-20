import { BillStatus, WorkItemType } from "@prisma/client";

import {
  isE2EMockMode,
  listMockBillRecords,
  listMockContracts,
  listMockDashboardBills,
  listMockMeterReadingRecords,
  listMockPendingMeterTasks,
  listMockTenantHistoryGroups,
} from "@/lib/e2e-mock-store";
import { prisma } from "@/lib/prisma";
import { currentMonthKeyInTaipei } from "@/lib/time";

export async function getPendingMeterTasks() {
  if (isE2EMockMode()) {
    return listMockPendingMeterTasks();
  }

  const rows = await prisma.workItem.findMany({
    where: {
      type: WorkItemType.MISSING_METER,
      resolvedAt: null,
    },
    include: {
      contract: {
        include: {
          room: true,
          tenant: true,
        },
      },
    },
    orderBy: [{ billingMonth: "asc" }, { createdAt: "asc" }],
  });

  return rows.map((item) => ({
    id: item.id,
    contractId: item.contractId,
    roomNumber: item.contract.room.roomNumber,
    tenantName: item.contract.tenant.name,
    billingMonth: item.billingMonth,
    usageMonth: item.usageMonth,
    reason: item.reason,
  }));
}

export async function getDashboardBills() {
  if (isE2EMockMode()) {
    return listMockDashboardBills();
  }

  const currentMonth = currentMonthKeyInTaipei();

  return prisma.bill.findMany({
    where: {
      OR: [{ billingMonth: currentMonth }, { status: { in: [BillStatus.UNPAID, BillStatus.PARTIAL] } }],
    },
    include: {
      contract: {
        include: {
          room: true,
          tenant: true,
        },
      },
    },
    orderBy: [{ billingMonth: "desc" }, { createdAt: "desc" }],
    take: 50,
  });
}

export async function getMeterReadingRecords(limit = 200) {
  if (isE2EMockMode()) {
    return listMockMeterReadingRecords().slice(0, limit);
  }

  const rows = await prisma.meterReading.findMany({
    include: {
      contract: {
        include: {
          room: true,
          tenant: true,
        },
      },
    },
    orderBy: [{ readingMonth: "desc" }, { updatedAt: "desc" }],
    take: limit,
  });

  return rows.map((item) => ({
    id: item.id,
    contractId: item.contractId,
    roomNumber: item.contract.room.roomNumber,
    tenantName: item.contract.tenant.name,
    readingMonth: item.readingMonth,
    reading: item.reading,
    note: item.note,
    updatedAt: item.updatedAt.toISOString(),
  }));
}

export async function getBillRecords(limit = 200) {
  if (isE2EMockMode()) {
    return listMockBillRecords().slice(0, limit);
  }

  return prisma.bill.findMany({
    include: {
      contract: {
        include: {
          room: true,
          tenant: true,
        },
      },
    },
    orderBy: [{ billingMonth: "desc" }, { updatedAt: "desc" }],
    take: limit,
  });
}

export async function getMeterContractOptions() {
  if (isE2EMockMode()) {
    return listMockContracts().map((contract) => ({
      contractId: contract.id,
      roomNumber: contract.room?.roomNumber ?? "-",
      tenantName: contract.tenant?.name ?? "-",
    }));
  }

  const rows = await prisma.contract.findMany({
    where: {
      status: "ACTIVE",
    },
    include: {
      room: true,
      tenant: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return rows.map((row) => ({
    contractId: row.id,
    roomNumber: row.room.roomNumber,
    tenantName: row.tenant.name,
  }));
}

export async function getTenantHistoryGroups() {
  if (isE2EMockMode()) {
    return listMockTenantHistoryGroups();
  }

  const tenants = await prisma.tenant.findMany({
    include: {
      contracts: {
        include: {
          room: true,
          bills: true,
          meterReadings: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  return tenants.map((tenant) => {
    const contracts = tenant.contracts
      .map((contract) => ({
        id: contract.id,
        roomNumber: contract.room.roomNumber,
        startDate: contract.startDate.toISOString(),
        endDate: contract.endDate?.toISOString() ?? null,
        status: contract.status,
        baseRent: contract.baseRent,
        electricityRate: contract.electricityRate,
        miscFee: contract.miscFee,
        depositAmount: contract.depositAmount,
        depositStatus: contract.depositStatus,
        notes: contract.notes,
        createdAt: contract.createdAt.toISOString(),
        updatedAt: contract.updatedAt.toISOString(),
      }))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));

    const bills = tenant.contracts
      .flatMap((contract) =>
        contract.bills.map((bill) => ({
          id: bill.id,
          contractId: contract.id,
          roomNumber: contract.room.roomNumber,
          billingMonth: bill.billingMonth,
          usageMonth: bill.usageMonth,
          previousMeter: bill.previousMeter,
          currentMeter: bill.currentMeter,
          amountDue: bill.amountDue,
          paidAmount: bill.paidAmount,
          status: bill.status,
          note: bill.note,
          updatedAt: bill.updatedAt.toISOString(),
        }))
      )
      .sort((a, b) => {
        if (a.billingMonth !== b.billingMonth) {
          return b.billingMonth.localeCompare(a.billingMonth);
        }

        return b.updatedAt.localeCompare(a.updatedAt);
      });

    const meterReadings = tenant.contracts
      .flatMap((contract) =>
        contract.meterReadings.map((reading) => ({
          id: reading.id,
          contractId: contract.id,
          roomNumber: contract.room.roomNumber,
          readingMonth: reading.readingMonth,
          reading: reading.reading,
          note: reading.note,
          updatedAt: reading.updatedAt.toISOString(),
        }))
      )
      .sort((a, b) => {
        if (a.readingMonth !== b.readingMonth) {
          return b.readingMonth.localeCompare(a.readingMonth);
        }

        return b.updatedAt.localeCompare(a.updatedAt);
      });

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        contactPhone: tenant.contactPhone,
        emergencyContact: tenant.emergencyContact,
        createdAt: tenant.createdAt.toISOString(),
        updatedAt: tenant.updatedAt.toISOString(),
      },
      contracts,
      bills,
      meterReadings,
    };
  });
}
