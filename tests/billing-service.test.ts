import { BillStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { calculateAmountDue, deriveBillStatus, validatePaymentState } from "@/lib/billing-service";

describe("billing calculation", () => {
  it("calculates amount due with nullable misc fee", () => {
    const result = calculateAmountDue({
      baseRent: 10000,
      previousMeter: 500,
      currentMeter: 550,
      electricityRate: 5,
      miscFee: null,
    });

    expect(result.electricityFee).toBe(250);
    expect(result.amountDue).toBe(10250);
  });

  it("throws when meter reading decreases", () => {
    expect(() =>
      calculateAmountDue({
        baseRent: 10000,
        previousMeter: 600,
        currentMeter: 550,
        electricityRate: 5,
        miscFee: 0,
      })
    ).toThrow("current meter must be >= previous meter");
  });
});

describe("payment state", () => {
  it("derives unpaid, partial, and paid states", () => {
    expect(deriveBillStatus(1000, 0)).toBe(BillStatus.UNPAID);
    expect(deriveBillStatus(1000, 300)).toBe(BillStatus.PARTIAL);
    expect(deriveBillStatus(1000, 1000)).toBe(BillStatus.PAID);
  });

  it("rejects overpayment", () => {
    expect(() => validatePaymentState(1000, 1200)).toThrow("paidAmount cannot exceed amountDue");
  });

  it("rejects inconsistent status requests", () => {
    expect(() => validatePaymentState(1000, 500, BillStatus.PAID)).toThrow(
      "status PAID is inconsistent with paidAmount 500"
    );
  });

  it("accepts explicit consistent status", () => {
    const status = validatePaymentState(1000, 1000, BillStatus.PAID);
    expect(status).toBe(BillStatus.PAID);
  });
});
