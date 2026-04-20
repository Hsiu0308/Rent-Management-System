import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("/api/test/reset-mock");
});

test("bill payment update changes status to PAID", async ({ page }) => {
  await page.goto("/payments");

  const amountInput = page.getByTestId("payment-amount-mock-bill-1");
  await amountInput.fill("13000");
  await page.getByTestId("payment-save-mock-bill-1").click();

  await expect(page.getByText("已更新房號 A101 的收款資料")).toBeVisible();
  await expect(page.getByTestId("payment-status-mock-bill-1")).toHaveText("PAID");
});

test("bill payment rejects overpayment", async ({ page }) => {
  await page.goto("/payments");

  const amountInput = page.getByTestId("payment-amount-mock-bill-1");
  await amountInput.fill("15000");
  await page.getByTestId("payment-save-mock-bill-1").click();

  await expect(page.getByText("paidAmount cannot exceed amountDue")).toBeVisible();
});
