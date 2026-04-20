import { BillStatus, ContractStatus, DepositStatus, RoomStatus } from "@prisma/client";
import { z } from "zod";

const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const roomCreateSchema = z.object({
  roomNumber: z.string().min(1),
  listPrice: z.number().int().nonnegative(),
  status: z.nativeEnum(RoomStatus).optional(),
});

export const roomUpdateSchema = roomCreateSchema.partial().extend({
  syncActiveContracts: z.boolean().optional(),
});

export const tenantCreateSchema = z.object({
  name: z.string().min(1),
  contactPhone: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
});

export const tenantUpdateSchema = tenantCreateSchema.partial();

export const contractOverrideSchema = z
  .object({
    startMonth: monthKeySchema,
    endMonth: monthKeySchema,
    overriddenBaseRent: z.number().int().nonnegative(),
    reason: z.string().optional().nullable(),
  })
  .refine((value) => value.endMonth >= value.startMonth, {
    message: "Override endMonth must be >= startMonth",
    path: ["endMonth"],
  });

export const contractCreateSchema = z.object({
  roomId: z.string().min(1),
  tenantId: z.string().min(1),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().nullable().optional(),
  status: z.nativeEnum(ContractStatus).optional(),
  baseRent: z.number().int().nonnegative(),
  electricityRate: z.number().int().nonnegative(),
  miscFee: z.number().int().nonnegative().nullable().optional(),
  initialMeterReading: z.number().int().nonnegative(),
  depositAmount: z.number().int().nonnegative().optional(),
  depositStatus: z.nativeEnum(DepositStatus).optional(),
  notes: z.string().optional().nullable(),
  overrides: z.array(contractOverrideSchema).optional(),
});

export const contractUpdateSchema = contractCreateSchema.partial();

export const meterReadingCreateSchema = z.object({
  contractId: z.string().min(1),
  readingMonth: monthKeySchema,
  reading: z.number().int().nonnegative(),
  note: z.string().optional().nullable(),
});

export const billingGenerateSchema = z.object({
  billingMonth: monthKeySchema.optional(),
  force: z.boolean().optional(),
});

export const paymentUpdateSchema = z.object({
  paidAmount: z.number().int().nonnegative(),
  status: z.nativeEnum(BillStatus).optional(),
  note: z.string().nullable().optional(),
});

export function parseJson<T>(schema: z.ZodSchema<T>, input: unknown): T {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((issue) => issue.message).join("; "));
  }

  return parsed.data;
}
