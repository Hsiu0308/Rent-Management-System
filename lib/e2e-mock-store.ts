import { BillStatus, ContractStatus, DepositStatus, RoomStatus } from "@prisma/client";

import { previousMonthKey } from "@/lib/time";

type RoomState = {
  id: string;
  roomNumber: string;
  listPrice: number;
  status: RoomStatus;
  createdAt: string;
  updatedAt: string;
};

type TenantState = {
  id: string;
  name: string;
  contactPhone: string | null;
  emergencyContact: string | null;
  createdAt: string;
  updatedAt: string;
};

type ContractState = {
  id: string;
  roomId: string;
  tenantId: string;
  startDate: string;
  endDate: string | null;
  status: ContractStatus;
  baseRent: number;
  electricityRate: number;
  miscFee: number | null;
  initialMeterReading: number;
  depositAmount: number;
  depositStatus: DepositStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

type PendingTaskState = {
  id: string;
  contractId: string;
  roomNumber: string;
  tenantName: string;
  billingMonth: string;
  usageMonth: string;
  reason: string;
  resolvedAt: string | null;
};

type BillState = {
  id: string;
  contractId: string;
  roomNumber: string;
  tenantName: string;
  billingMonth: string;
  usageMonth: string;
  previousMeter: number;
  currentMeter: number;
  amountDue: number;
  paidAmount: number;
  status: BillStatus;
  note: string | null;
};

type MeterReadingState = {
  id: string;
  contractId: string;
  readingMonth: string;
  reading: number;
  note: string | null;
  updatedAt: string;
};

type MeterUpdateInput = {
  contractId: string;
  readingMonth: string;
  reading: number;
  note?: string | null;
};

type PaymentUpdateInput = {
  billId: string;
  paidAmount: number;
  status: BillStatus;
  note?: string | null;
};

type RoomCreateInput = {
  roomNumber: string;
  listPrice: number;
  status?: RoomStatus;
};

type RoomUpdateInput = {
  id: string;
  roomNumber?: string;
  listPrice?: number;
  status?: RoomStatus;
  syncActiveContracts?: boolean;
};

type TenantCreateInput = {
  name: string;
  contactPhone?: string | null;
  emergencyContact?: string | null;
};

type TenantUpdateInput = {
  id: string;
  name?: string;
  contactPhone?: string | null;
  emergencyContact?: string | null;
};

type MockState = {
  rooms: RoomState[];
  tenants: TenantState[];
  contracts: ContractState[];
  tasks: PendingTaskState[];
  bills: BillState[];
  meterReadings: MeterReadingState[];
};

function createInitialState(): MockState {
  const now = "2026-04-18T00:00:00.000Z";

  return {
    rooms: [
      {
        id: "mock-room-1",
        roomNumber: "A101",
        listPrice: 12000,
        status: RoomStatus.OCCUPIED,
        createdAt: now,
        updatedAt: now,
      },
    ],
    tenants: [
      {
        id: "mock-tenant-1",
        name: "王小明",
        contactPhone: "0912-000-000",
        emergencyContact: "王媽媽 0912-999-999",
        createdAt: now,
        updatedAt: now,
      },
    ],
    contracts: [
      {
        id: "mock-contract-1",
        roomId: "mock-room-1",
        tenantId: "mock-tenant-1",
        startDate: "2026-01-01T00:00:00.000Z",
        endDate: null,
        status: ContractStatus.ACTIVE,
        baseRent: 12000,
        electricityRate: 5,
        miscFee: 500,
        initialMeterReading: 1200,
        depositAmount: 24000,
        depositStatus: DepositStatus.RECEIVED,
        notes: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
    tasks: [
      {
        id: "mock-task-1",
        contractId: "mock-contract-1",
        roomNumber: "A101",
        tenantName: "王小明",
        billingMonth: "2026-04",
        usageMonth: "2026-03",
        reason: "缺少 2026-03 抄表資料",
        resolvedAt: null,
      },
    ],
    bills: [
      {
        id: "mock-bill-1",
        contractId: "mock-contract-1",
        roomNumber: "A101",
        tenantName: "王小明",
        billingMonth: "2026-04",
        usageMonth: "2026-03",
        previousMeter: 1200,
        currentMeter: 1250,
        amountDue: 13000,
        paidAmount: 0,
        status: BillStatus.UNPAID,
        note: null,
      },
    ],
    meterReadings: [
      {
        id: "mock-reading-mock-contract-1-2026-03",
        contractId: "mock-contract-1",
        readingMonth: "2026-03",
        reading: 1250,
        note: null,
        updatedAt: now,
      },
    ],
  };
}

const state: MockState = createInitialState();

function nowIso(): string {
  return new Date().toISOString();
}

function isAutoPlaceholder(note: string | null | undefined): boolean {
  return typeof note === "string" && note.startsWith("[AUTO]");
}

function readingId(contractId: string, readingMonth: string): string {
  return `mock-reading-${contractId}-${readingMonth}`;
}

function nextTaskId(): string {
  return `mock-task-${state.tasks.length + 1}`;
}

function nextBillId(): string {
  return `mock-bill-${state.bills.length + 1}`;
}

function nextRoomId(): string {
  return `mock-room-${state.rooms.length + 1}`;
}

function nextTenantId(): string {
  return `mock-tenant-${state.tenants.length + 1}`;
}

function resolveContractContext(contractId: string) {
  const contract = state.contracts.find((item) => item.id === contractId);

  if (!contract) {
    throw new Error("Contract not found");
  }

  const room = state.rooms.find((item) => item.id === contract.roomId);
  const tenant = state.tenants.find((item) => item.id === contract.tenantId);

  return {
    contract,
    roomNumber: room?.roomNumber ?? "-",
    tenantName: tenant?.name ?? "-",
  };
}

function getPreviousMeter(contractId: string, readingMonth: string): number {
  const contract = state.contracts.find((item) => item.id === contractId);

  if (!contract) {
    throw new Error("Contract not found");
  }

  const previous = state.meterReadings
    .filter((item) => item.contractId === contractId && item.readingMonth < readingMonth)
    .sort((a, b) => b.readingMonth.localeCompare(a.readingMonth))[0];

  return previous?.reading ?? contract.initialMeterReading;
}

function calculateAmountDue(contract: ContractState, previousMeter: number, currentMeter: number): number {
  if (currentMeter < previousMeter) {
    throw new Error("Current meter must be greater than or equal to previous meter");
  }

  return contract.baseRent + (currentMeter - previousMeter) * contract.electricityRate + (contract.miscFee ?? 0);
}

function deriveBillStatus(amountDue: number, paidAmount: number): BillStatus {
  if (paidAmount <= 0) {
    return BillStatus.UNPAID;
  }

  if (paidAmount >= amountDue) {
    return BillStatus.PAID;
  }

  return BillStatus.PARTIAL;
}

function findMeterReading(contractId: string, readingMonth: string) {
  return state.meterReadings.find((item) => item.contractId === contractId && item.readingMonth === readingMonth);
}

function ensurePendingTask(contractId: string, billingMonth: string, usageMonth: string) {
  const existing = state.tasks.find(
    (item) =>
      item.contractId === contractId &&
      item.billingMonth === billingMonth &&
      item.usageMonth === usageMonth &&
      item.resolvedAt === null
  );

  if (existing) {
    return;
  }

  const { roomNumber, tenantName } = resolveContractContext(contractId);

  state.tasks.push({
    id: nextTaskId(),
    contractId,
    roomNumber,
    tenantName,
    billingMonth,
    usageMonth,
    reason: `缺少 ${usageMonth} 抄表資料`,
    resolvedAt: null,
  });
}

function resolvePendingTasks(contractId: string, usageMonth: string) {
  const resolvedAt = nowIso();

  for (const task of state.tasks) {
    if (task.contractId === contractId && task.usageMonth === usageMonth && task.resolvedAt === null) {
      task.resolvedAt = resolvedAt;
    }
  }
}

function upsertMeterReading(input: MeterUpdateInput, note: string | null) {
  const existing = findMeterReading(input.contractId, input.readingMonth);
  const updatedAt = nowIso();

  if (existing) {
    existing.reading = input.reading;
    existing.note = note;
    existing.updatedAt = updatedAt;
    return existing;
  }

  const created: MeterReadingState = {
    id: readingId(input.contractId, input.readingMonth),
    contractId: input.contractId,
    readingMonth: input.readingMonth,
    reading: input.reading,
    note,
    updatedAt,
  };

  state.meterReadings.push(created);
  return created;
}

export function resetMockState() {
  const next = createInitialState();
  state.rooms = next.rooms;
  state.tenants = next.tenants;
  state.contracts = next.contracts;
  state.tasks = next.tasks;
  state.bills = next.bills;
  state.meterReadings = next.meterReadings;
}

export function isE2EMockMode(): boolean {
  return process.env.E2E_MOCK_MODE === "true";
}

export function getE2EMockEmail(): string {
  return process.env.E2E_OWNER_EMAIL ?? "owner@example.com";
}

export function listMockRooms() {
  return state.rooms.map((room) => ({ ...room }));
}

export function listMockTenants() {
  return state.tenants.map((tenant) => ({ ...tenant }));
}

export function listMockContracts() {
  return state.contracts.map((contract) => {
    const room = state.rooms.find((item) => item.id === contract.roomId);
    const tenant = state.tenants.find((item) => item.id === contract.tenantId);

    return {
      ...contract,
      room: room
        ? {
            ...room,
          }
        : null,
      tenant: tenant
        ? {
            ...tenant,
          }
        : null,
      chargeOverrides: [],
    };
  });
}

export function listMockTenantHistoryGroups() {
  const defaultUpdatedAt = "2026-04-18T00:00:00.000Z";

  return state.tenants
    .map((tenant) => {
      const contracts = state.contracts
        .filter((contract) => contract.tenantId === tenant.id)
        .map((contract) => {
          const room = state.rooms.find((roomItem) => roomItem.id === contract.roomId);

          return {
            id: contract.id,
            roomNumber: room?.roomNumber ?? "-",
            startDate: contract.startDate,
            endDate: contract.endDate,
            status: contract.status,
            baseRent: contract.baseRent,
            electricityRate: contract.electricityRate,
            miscFee: contract.miscFee,
            depositAmount: contract.depositAmount,
            depositStatus: contract.depositStatus,
            notes: contract.notes,
            createdAt: contract.createdAt,
            updatedAt: contract.updatedAt,
          };
        })
        .sort((a, b) => b.startDate.localeCompare(a.startDate));

      const contractIdSet = new Set(contracts.map((contract) => contract.id));

      const bills = state.bills
        .filter((bill) => contractIdSet.has(bill.contractId))
        .map((bill) => ({
          id: bill.id,
          contractId: bill.contractId,
          roomNumber: bill.roomNumber,
          billingMonth: bill.billingMonth,
          usageMonth: bill.usageMonth,
          previousMeter: bill.previousMeter,
          currentMeter: bill.currentMeter,
          amountDue: bill.amountDue,
          paidAmount: bill.paidAmount,
          status: bill.status,
          note: bill.note,
          updatedAt: defaultUpdatedAt,
        }))
        .sort((a, b) => b.billingMonth.localeCompare(a.billingMonth));

      const meterReadings = state.meterReadings
        .filter((reading) => contractIdSet.has(reading.contractId))
        .map((reading) => {
          const contract = state.contracts.find((contractItem) => contractItem.id === reading.contractId);
          const room = contract ? state.rooms.find((roomItem) => roomItem.id === contract.roomId) : null;

          return {
            id: reading.id,
            contractId: reading.contractId,
            roomNumber: room?.roomNumber ?? "-",
            readingMonth: reading.readingMonth,
            reading: reading.reading,
            note: reading.note,
            updatedAt: reading.updatedAt,
          };
        })
        .sort((a, b) => b.readingMonth.localeCompare(a.readingMonth));

      return {
        tenant: {
          ...tenant,
        },
        contracts,
        bills,
        meterReadings,
      };
    })
    .sort((a, b) => a.tenant.name.localeCompare(b.tenant.name));
}

export function listMockPendingMeterTasks() {
  return state.tasks
    .filter((item) => item.resolvedAt === null)
    .map((item) => ({
      id: item.id,
      contractId: item.contractId,
      roomNumber: item.roomNumber,
      tenantName: item.tenantName,
      billingMonth: item.billingMonth,
      usageMonth: item.usageMonth,
      reason: item.reason,
    }));
}

export function listMockDashboardBills() {
  return state.bills.map((bill) => ({
    id: bill.id,
    billingMonth: bill.billingMonth,
    previousMeter: bill.previousMeter,
    currentMeter: bill.currentMeter,
    amountDue: bill.amountDue,
    paidAmount: bill.paidAmount,
    status: bill.status,
    note: bill.note,
    contract: {
      room: {
        roomNumber: bill.roomNumber,
      },
      tenant: {
        name: bill.tenantName,
      },
    },
  }));
}

export function listMockMeterReadingRecords() {
  return state.meterReadings
    .map((reading) => {
      const context = resolveContractContext(reading.contractId);

      return {
        id: reading.id,
        contractId: reading.contractId,
        roomNumber: context.roomNumber,
        tenantName: context.tenantName,
        readingMonth: reading.readingMonth,
        reading: reading.reading,
        note: reading.note,
        updatedAt: reading.updatedAt,
      };
    })
    .sort((a, b) => {
      if (a.readingMonth !== b.readingMonth) {
        return b.readingMonth.localeCompare(a.readingMonth);
      }

      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function listMockBillRecords() {
  const now = "2026-04-18T00:00:00.000Z";

  return state.bills.map((bill) => ({
    id: bill.id,
    billingMonth: bill.billingMonth,
    usageMonth: bill.usageMonth,
    previousMeter: bill.previousMeter,
    currentMeter: bill.currentMeter,
    amountDue: bill.amountDue,
    paidAmount: bill.paidAmount,
    status: bill.status,
    note: bill.note,
    generatedBy: "mock",
    generatedAt: now,
    updatedAt: now,
    contract: {
      room: {
        roomNumber: bill.roomNumber,
      },
      tenant: {
        name: bill.tenantName,
      },
    },
  }));
}

export function applyMockMeterReading(input: MeterUpdateInput) {
  const { contract } = resolveContractContext(input.contractId);
  const previousMeter = getPreviousMeter(input.contractId, input.readingMonth);

  if (input.reading < previousMeter) {
    throw new Error("Current meter must be greater than or equal to previous meter");
  }

  const existing = findMeterReading(input.contractId, input.readingMonth);
  const normalizedNote = input.note ?? null;
  const shouldClearAutoPlaceholderNote =
    Boolean(existing?.note?.startsWith("[AUTO]")) &&
    existing?.reading !== input.reading &&
    normalizedNote === existing?.note;

  const nextNote = shouldClearAutoPlaceholderNote ? null : normalizedNote;
  const reading = upsertMeterReading(input, nextNote);

  resolvePendingTasks(input.contractId, input.readingMonth);

  for (const bill of state.bills) {
    if (bill.contractId !== input.contractId || bill.usageMonth !== input.readingMonth) {
      continue;
    }

    bill.previousMeter = getPreviousMeter(input.contractId, input.readingMonth);
    bill.currentMeter = input.reading;
    bill.amountDue = calculateAmountDue(contract, bill.previousMeter, bill.currentMeter);
    bill.paidAmount = Math.min(bill.paidAmount, bill.amountDue);
    bill.status = deriveBillStatus(bill.amountDue, bill.paidAmount);
    bill.note = nextNote;
  }

  return {
    contractId: reading.contractId,
    readingMonth: reading.readingMonth,
    reading: reading.reading,
    note: reading.note,
  };
}

export function createMockRoom(input: RoomCreateInput) {
  const now = nowIso();

  const room: RoomState = {
    id: nextRoomId(),
    roomNumber: input.roomNumber,
    listPrice: input.listPrice,
    status: input.status ?? RoomStatus.VACANT,
    createdAt: now,
    updatedAt: now,
  };

  state.rooms.push(room);
  return { ...room };
}

export function createMockTenant(input: TenantCreateInput) {
  const now = nowIso();

  const tenant: TenantState = {
    id: nextTenantId(),
    name: input.name,
    contactPhone: input.contactPhone ?? null,
    emergencyContact: input.emergencyContact ?? null,
    createdAt: now,
    updatedAt: now,
  };

  state.tenants.push(tenant);
  return { ...tenant };
}

export function applyMockTenantUpdate(input: TenantUpdateInput) {
  const tenant = state.tenants.find((item) => item.id === input.id);

  if (!tenant) {
    return null;
  }

  if (input.name !== undefined) {
    tenant.name = input.name;
  }

  if (input.contactPhone !== undefined) {
    tenant.contactPhone = input.contactPhone;
  }

  if (input.emergencyContact !== undefined) {
    tenant.emergencyContact = input.emergencyContact;
  }

  const relatedContractIds = new Set(state.contracts.filter((item) => item.tenantId === tenant.id).map((item) => item.id));
  if (relatedContractIds.size > 0) {
    for (const task of state.tasks) {
      if (relatedContractIds.has(task.contractId)) {
        task.tenantName = tenant.name;
      }
    }

    for (const bill of state.bills) {
      if (relatedContractIds.has(bill.contractId)) {
        bill.tenantName = tenant.name;
      }
    }
  }

  tenant.updatedAt = nowIso();
  return { ...tenant };
}

export function deleteMockTenant(id: string) {
  const tenantIndex = state.tenants.findIndex((item) => item.id === id);

  if (tenantIndex < 0) {
    return null;
  }

  const hasRelatedContract = state.contracts.some((item) => item.tenantId === id);
  if (hasRelatedContract) {
    throw new Error("Tenant has related contracts and cannot be deleted");
  }

  const [removed] = state.tenants.splice(tenantIndex, 1);
  return { ...removed };
}

export function applyMockRoomUpdate(input: RoomUpdateInput) {
  const room = state.rooms.find((item) => item.id === input.id);

  if (!room) {
    return null;
  }

  if (input.roomNumber !== undefined) {
    room.roomNumber = input.roomNumber;
  }

  if (input.listPrice !== undefined) {
    room.listPrice = input.listPrice;
  }

  if (input.status !== undefined) {
    room.status = input.status;
  }

  room.updatedAt = nowIso();

  let syncedContracts = 0;

  if (input.syncActiveContracts && input.listPrice !== undefined) {
    for (const contract of state.contracts) {
      if (contract.roomId === input.id && contract.status === ContractStatus.ACTIVE) {
        contract.baseRent = input.listPrice;
        contract.updatedAt = nowIso();
        syncedContracts += 1;
      }
    }
  }

  return {
    room: { ...room },
    syncedContracts,
  };
}

export function findMockBill(billId: string) {
  return state.bills.find((item) => item.id === billId) ?? null;
}

export function applyMockPaymentUpdate(input: PaymentUpdateInput) {
  const bill = findMockBill(input.billId);

  if (!bill) {
    return null;
  }

  bill.paidAmount = input.paidAmount;
  bill.status = input.status;
  bill.note = input.note ?? null;

  return {
    id: bill.id,
    amountDue: bill.amountDue,
    paidAmount: bill.paidAmount,
    status: bill.status,
    note: bill.note,
  };
}

export function createMockBillingGenerationResult(billingMonth: string, force = false) {
  const usageMonth = previousMonthKey(billingMonth);
  const activeContracts = state.contracts.filter((item) => item.status === ContractStatus.ACTIVE);

  let created = 0;
  let updated = 0;
  let skippedExisting = 0;
  let skippedMissingMeter = 0;
  let autoCreatedMeterCount = 0;

  for (const contract of activeContracts) {
    const previousMeter = getPreviousMeter(contract.id, usageMonth);
    let meter = findMeterReading(contract.id, usageMonth);

    if (!meter) {
      meter = upsertMeterReading(
        {
          contractId: contract.id,
          readingMonth: usageMonth,
          reading: previousMeter,
        },
        `[AUTO] ${usageMonth} 待補抄表`
      );
      autoCreatedMeterCount += 1;
    }

    if (isAutoPlaceholder(meter.note)) {
      ensurePendingTask(contract.id, billingMonth, usageMonth);
      skippedMissingMeter += 1;
      continue;
    }

    resolvePendingTasks(contract.id, usageMonth);

    const amountDue = calculateAmountDue(contract, previousMeter, meter.reading);
    const existingBill = state.bills.find((item) => item.contractId === contract.id && item.billingMonth === billingMonth);

    if (existingBill && !force) {
      skippedExisting += 1;
      continue;
    }

    if (existingBill) {
      existingBill.usageMonth = usageMonth;
      existingBill.previousMeter = previousMeter;
      existingBill.currentMeter = meter.reading;
      existingBill.amountDue = amountDue;
      existingBill.paidAmount = Math.min(existingBill.paidAmount, amountDue);
      existingBill.status = deriveBillStatus(existingBill.amountDue, existingBill.paidAmount);
      existingBill.note = meter.note;
      updated += 1;
      continue;
    }

    const context = resolveContractContext(contract.id);

    state.bills.push({
      id: nextBillId(),
      contractId: contract.id,
      roomNumber: context.roomNumber,
      tenantName: context.tenantName,
      billingMonth,
      usageMonth,
      previousMeter,
      currentMeter: meter.reading,
      amountDue,
      paidAmount: 0,
      status: BillStatus.UNPAID,
      note: meter.note,
    });
    created += 1;
  }

  return {
    billingMonth,
    contractsScanned: activeContracts.length,
    created,
    updated,
    skippedExisting,
    skippedMissingMeter,
    autoCreatedMeterCount,
  };
}
