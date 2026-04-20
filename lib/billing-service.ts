import { BillStatus, ContractStatus, WorkItemType, type Contract } from "@prisma/client";

import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { currentMonthKeyInTaipei, isMonthInRange, monthKeyFromDateInTaipei, nextMonthKey, previousMonthKey } from "@/lib/time";

export type BillingRunInput = {
  billingMonth?: string;
  force?: boolean;
  generatedBy?: string | null;
};

export type BillingRunResult = {
  billingMonth: string;
  contractsScanned: number;
  created: number;
  updated: number;
  skippedExisting: number;
  skippedMissingMeter: number;
  autoCreatedMeterCount: number;
};

function isAutoPlaceholder(note: string | null | undefined): boolean {
  return typeof note === "string" && note.startsWith("[AUTO]");
}

function activeInBillingMonth(contract: Contract, billingMonth: string): boolean {
  if (contract.status !== ContractStatus.ACTIVE) {
    return false;
  }

  const startMonth = monthKeyFromDateInTaipei(contract.startDate);
  const endMonth = contract.endDate ? monthKeyFromDateInTaipei(contract.endDate) : null;

  if (billingMonth < startMonth) {
    return false;
  }

  if (endMonth && billingMonth > endMonth) {
    return false;
  }

  return true;
}

function resolveBaseRent(contract: Contract & { chargeOverrides: { startMonth: string; endMonth: string; overriddenBaseRent: number }[] }, billingMonth: string): number {
  const override = contract.chargeOverrides.find((item) =>
    isMonthInRange(billingMonth, item.startMonth, item.endMonth)
  );

  return override?.overriddenBaseRent ?? contract.baseRent;
}

export function deriveBillStatus(amountDue: number, paidAmount: number): BillStatus {
  if (paidAmount === 0) {
    return BillStatus.UNPAID;
  }

  if (paidAmount >= amountDue) {
    return BillStatus.PAID;
  }

  return BillStatus.PARTIAL;
}

export function validatePaymentState(amountDue: number, paidAmount: number, requestedStatus?: BillStatus): BillStatus {
  if (paidAmount > amountDue) {
    throw new Error("paidAmount cannot exceed amountDue");
  }

  const derived = deriveBillStatus(amountDue, paidAmount);

  if (!requestedStatus) {
    return derived;
  }

  if (requestedStatus !== derived) {
    throw new Error(`status ${requestedStatus} is inconsistent with paidAmount ${paidAmount}`);
  }

  return requestedStatus;
}

export function calculateAmountDue(input: {
  baseRent: number;
  previousMeter: number;
  currentMeter: number;
  electricityRate: number;
  miscFee?: number | null;
}): { electricityFee: number; amountDue: number } {
  const usage = input.currentMeter - input.previousMeter;

  if (usage < 0) {
    throw new Error("current meter must be >= previous meter");
  }

  const electricityFee = usage * input.electricityRate;
  const miscFee = input.miscFee ?? 0;
  const amountDue = input.baseRent + electricityFee + miscFee;

  return { electricityFee, amountDue };
}

export async function generateBills(input: BillingRunInput): Promise<BillingRunResult> {
  const billingMonth = input.billingMonth ?? currentMonthKeyInTaipei();
  const usageMonth = previousMonthKey(billingMonth);
  const previousUsageMonth = previousMonthKey(usageMonth);
  const force = input.force ?? false;

  const contracts = await prisma.contract.findMany({
    where: {
      status: ContractStatus.ACTIVE,
    },
    include: {
      chargeOverrides: true,
    },
  });

  const eligibleContracts = contracts.filter((contract) => activeInBillingMonth(contract, billingMonth));

  let created = 0;
  let updated = 0;
  let skippedExisting = 0;
  let skippedMissingMeter = 0;
  let autoCreatedMeterCount = 0;

  for (const contract of eligibleContracts) {
    const existing = await prisma.bill.findUnique({
      where: {
        contractId_billingMonth: {
          contractId: contract.id,
          billingMonth,
        },
      },
    });

    if (existing && !force) {
      skippedExisting += 1;
      continue;
    }

    const currentMeterReading = await prisma.meterReading.findUnique({
      where: {
        contractId_readingMonth: {
          contractId: contract.id,
          readingMonth: usageMonth,
        },
      },
    });

    if (!currentMeterReading || isAutoPlaceholder(currentMeterReading.note)) {
      skippedMissingMeter += 1;

      if (!currentMeterReading) {
        const placeholder = await prisma.meterReading.create({
          data: {
            contractId: contract.id,
            readingMonth: usageMonth,
            reading: 0,
            note: `[AUTO] Placeholder created by billing run for ${usageMonth}`,
          },
        });

        autoCreatedMeterCount += 1;

        await writeAuditLog(prisma, {
          entityType: "MeterReading",
          entityId: placeholder.id,
          action: "AUTO_CREATE_PLACEHOLDER",
          newValues: {
            contractId: contract.id,
            readingMonth: usageMonth,
            reading: 0,
            note: placeholder.note,
          },
          changeReason: `Auto-created placeholder while generating ${billingMonth}`,
          operatedBy: input.generatedBy ?? "system",
          relatedEntityId: contract.id,
        });
      }

      await prisma.workItem.upsert({
        where: {
          contractId_type_billingMonth: {
            contractId: contract.id,
            type: WorkItemType.MISSING_METER,
            billingMonth,
          },
        },
        update: {
          reason: `Missing or placeholder meter reading for ${usageMonth}`,
          resolvedAt: null,
          usageMonth,
        },
        create: {
          contractId: contract.id,
          type: WorkItemType.MISSING_METER,
          billingMonth,
          usageMonth,
          reason: `Missing or placeholder meter reading for ${usageMonth}`,
        },
      });
      continue;
    }

    const previousReading = await prisma.meterReading.findUnique({
      where: {
        contractId_readingMonth: {
          contractId: contract.id,
          readingMonth: previousUsageMonth,
        },
      },
    });

    const previousMeter = previousReading?.reading ?? contract.initialMeterReading;

    if (currentMeterReading.reading < previousMeter) {
      skippedMissingMeter += 1;
      await prisma.workItem.upsert({
        where: {
          contractId_type_billingMonth: {
            contractId: contract.id,
            type: WorkItemType.MISSING_METER,
            billingMonth,
          },
        },
        update: {
          reason: `Meter continuity invalid for ${usageMonth}`,
          resolvedAt: null,
          usageMonth,
        },
        create: {
          contractId: contract.id,
          type: WorkItemType.MISSING_METER,
          billingMonth,
          usageMonth,
          reason: `Meter continuity invalid for ${usageMonth}`,
        },
      });
      continue;
    }

    const baseRent = resolveBaseRent(contract, billingMonth);
    const miscFee = contract.miscFee ?? 0;
    const { electricityFee, amountDue } = calculateAmountDue({
      baseRent,
      previousMeter,
      currentMeter: currentMeterReading.reading,
      electricityRate: contract.electricityRate,
      miscFee,
    });

    const billPayload = {
      usageMonth,
      previousMeter,
      currentMeter: currentMeterReading.reading,
      baseRent,
      electricityRate: contract.electricityRate,
      electricityFee,
      miscFee,
      amountDue,
      paidAmount: 0,
      status: BillStatus.UNPAID,
      generatedBy: input.generatedBy ?? "system",
      generatedAt: new Date(),
      note: force && existing ? `Force regenerated at ${new Date().toISOString()}` : existing?.note ?? null,
    };

    if (existing && force) {
      const updatedBill = await prisma.bill.update({
        where: { id: existing.id },
        data: billPayload,
      });

      await writeAuditLog(prisma, {
        entityType: "Bill",
        entityId: updatedBill.id,
        action: "FORCE_REGENERATE",
        oldValues: {
          previousMeter: existing.previousMeter,
          currentMeter: existing.currentMeter,
          electricityFee: existing.electricityFee,
          amountDue: existing.amountDue,
        },
        newValues: {
          previousMeter: updatedBill.previousMeter,
          currentMeter: updatedBill.currentMeter,
          electricityFee: updatedBill.electricityFee,
          amountDue: updatedBill.amountDue,
        },
        changeReason: `Force regenerated bill for ${billingMonth}`,
        operatedBy: input.generatedBy ?? "system",
        relatedEntityId: contract.id,
      });

      updated += 1;
    } else {
      const createdBill = await prisma.bill.create({
        data: {
          contractId: contract.id,
          billingMonth,
          ...billPayload,
        },
      });

      await writeAuditLog(prisma, {
        entityType: "Bill",
        entityId: createdBill.id,
        action: "CREATE",
        newValues: {
          billingMonth: createdBill.billingMonth,
          usageMonth: createdBill.usageMonth,
          previousMeter: createdBill.previousMeter,
          currentMeter: createdBill.currentMeter,
          electricityFee: createdBill.electricityFee,
          amountDue: createdBill.amountDue,
        },
        changeReason: `Generated bill for ${billingMonth}`,
        operatedBy: input.generatedBy ?? "system",
        relatedEntityId: contract.id,
      });

      created += 1;
    }

    await prisma.workItem.updateMany({
      where: {
        contractId: contract.id,
        type: WorkItemType.MISSING_METER,
        billingMonth,
        resolvedAt: null,
      },
      data: {
        resolvedAt: new Date(),
      },
    });
  }

  return {
    billingMonth,
    contractsScanned: eligibleContracts.length,
    created,
    updated,
    skippedExisting,
    skippedMissingMeter,
    autoCreatedMeterCount,
  };
}

export async function recalculateBillsForMeterReading(input: {
  contractId: string;
  readingMonth: string;
  operatedBy?: string | null;
}) {
  const contract = await prisma.contract.findUnique({
    where: {
      id: input.contractId,
    },
    include: {
      chargeOverrides: true,
    },
  });

  if (!contract) {
    return { affectedBills: 0, recalculated: 0 };
  }

  const usageMonths = [input.readingMonth, nextMonthKey(input.readingMonth)];

  let affectedBills = 0;
  let recalculated = 0;

  for (const usageMonth of usageMonths) {
    const bills = await prisma.bill.findMany({
      where: {
        contractId: input.contractId,
        usageMonth,
      },
    });

    if (bills.length === 0) {
      continue;
    }

    affectedBills += bills.length;

    const currentReading = await prisma.meterReading.findUnique({
      where: {
        contractId_readingMonth: {
          contractId: input.contractId,
          readingMonth: usageMonth,
        },
      },
    });

    if (!currentReading || isAutoPlaceholder(currentReading.note)) {
      continue;
    }

    const previousReading = await prisma.meterReading.findUnique({
      where: {
        contractId_readingMonth: {
          contractId: input.contractId,
          readingMonth: previousMonthKey(usageMonth),
        },
      },
    });

    const previousMeter = previousReading?.reading ?? contract.initialMeterReading;
    if (currentReading.reading < previousMeter) {
      continue;
    }

    for (const bill of bills) {
      const baseRent = resolveBaseRent(contract, bill.billingMonth);
      const miscFee = contract.miscFee ?? 0;
      const { electricityFee, amountDue } = calculateAmountDue({
        baseRent,
        previousMeter,
        currentMeter: currentReading.reading,
        electricityRate: contract.electricityRate,
        miscFee,
      });

      const nextStatus = deriveBillStatus(amountDue, bill.paidAmount);

      const changed =
        bill.previousMeter !== previousMeter ||
        bill.currentMeter !== currentReading.reading ||
        bill.baseRent !== baseRent ||
        bill.electricityRate !== contract.electricityRate ||
        bill.electricityFee !== electricityFee ||
        bill.miscFee !== miscFee ||
        bill.amountDue !== amountDue ||
        bill.status !== nextStatus;

      if (!changed) {
        continue;
      }

      const updated = await prisma.bill.update({
        where: {
          id: bill.id,
        },
        data: {
          previousMeter,
          currentMeter: currentReading.reading,
          baseRent,
          electricityRate: contract.electricityRate,
          electricityFee,
          miscFee,
          amountDue,
          status: nextStatus,
        },
      });

      await writeAuditLog(prisma, {
        entityType: "Bill",
        entityId: updated.id,
        action: "RECALCULATE_FROM_METER",
        oldValues: {
          previousMeter: bill.previousMeter,
          currentMeter: bill.currentMeter,
          electricityFee: bill.electricityFee,
          amountDue: bill.amountDue,
          status: bill.status,
        },
        newValues: {
          previousMeter: updated.previousMeter,
          currentMeter: updated.currentMeter,
          electricityFee: updated.electricityFee,
          amountDue: updated.amountDue,
          status: updated.status,
        },
        changeReason: `Recalculated from meter reading ${usageMonth}`,
        operatedBy: input.operatedBy ?? "system",
        relatedEntityId: input.contractId,
      });

      recalculated += 1;
    }
  }

  return { affectedBills, recalculated };
}
