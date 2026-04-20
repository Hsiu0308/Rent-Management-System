import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const CONTRACT_ID = "mock-contract-1";
const BILLING_MONTH = "2026-06";
const USAGE_MONTH = "2026-05";
const GENERATED_BILL_ROW_TEST_ID = "payment-row-mock-bill-2";

type BillingRunResult = {
  billingMonth: string;
  contractsScanned: number;
  created: number;
  updated: number;
  skippedExisting: number;
  skippedMissingMeter: number;
  autoCreatedMeterCount: number;
};

async function generateBilling(request: APIRequestContext, force: boolean): Promise<BillingRunResult> {
  const response = await request.post("/api/billing/generate", {
    data: {
      billingMonth: BILLING_MONTH,
      force,
    },
  });

  expect(response.ok()).toBeTruthy();

  const payload = (await response.json()) as {
    data?: BillingRunResult;
  };

  expect(payload.data).toBeDefined();
  return payload.data as BillingRunResult;
}

async function writeUsageMonthMeter(request: APIRequestContext, reading: number) {
  const response = await request.post("/api/meter-readings", {
    data: {
      contractId: CONTRACT_ID,
      readingMonth: USAGE_MONTH,
      reading,
    },
  });

  expect(response.ok()).toBeTruthy();
}

async function expectGeneratedBillRow(page: Page, amountDueText: string, meterPairText: string) {
  await page.goto("/payments");
  const billRow = page.getByTestId(GENERATED_BILL_ROW_TEST_ID);
  await expect(billRow).toContainText(amountDueText);
  await expect(billRow).toContainText(meterPairText);
}

test.beforeEach(async ({ request }) => {
  await request.post("/api/test/reset-mock");
});

test("meter page supports creating arbitrary month reading", async ({ page }) => {
  await page.goto("/meter");

  await page.locator("#meter-create-contract").selectOption("mock-contract-1");
  await page.locator("#meter-create-month").fill("2026-02");
  await page.locator("#meter-create-reading").fill("1230");
  await page.locator("#meter-create-note").fill("手動補登");
  await page.getByRole("button", { name: "新增抄表" }).click();

  await expect(page.getByText("已新增 2026-02 抄表資料。", { exact: true })).toBeVisible();
  await expect(page.locator("tr", { hasText: "2026-02" })).toBeVisible();
});

test("billing generate auto-creates placeholder meter records", async ({ page }) => {
  await page.goto("/billing");

  await page.locator("#billing-month").fill(BILLING_MONTH);
  await page.getByRole("button", { name: "手動出帳" }).click();

  await expect(page.getByText(`已完成 ${BILLING_MONTH} 出帳程序。`, { exact: true })).toBeVisible();
  await expect(page.getByText("已建立空白抄表紀錄，請前往抄表頁補填實際度數後再 force 重算。", { exact: true })).toBeVisible();

  const autoCreateCell = page
    .getByTestId("billing-run-result")
    .locator("div")
    .filter({ hasText: "自動建立空白抄表" });
  await expect(autoCreateCell.locator("strong")).toHaveText("1");

  await page.goto("/meter");
  const placeholderRecordRow = page.locator("tr").filter({ hasText: USAGE_MONTH }).filter({ hasText: "AUTO" });
  await expect(placeholderRecordRow).toBeVisible();
  await expect(placeholderRecordRow.getByText("AUTO", { exact: true })).toBeVisible();
});

test("room price edit can sync active contract base rent", async ({ page, request }) => {
  await page.goto("/master/rooms");

  await page.getByRole("button", { name: "編輯" }).first().click();
  await page.locator("#room-price").fill("13500");
  await page.locator("#room-sync-active-contracts").check();
  await page.getByRole("button", { name: "更新房間" }).click();

  await expect(page.getByText("已更新房間並同步 1 筆 ACTIVE 合約租金。", { exact: true })).toBeVisible();

  const response = await request.get("/api/contracts");
  expect(response.ok()).toBeTruthy();

  const payload = (await response.json()) as {
    data?: Array<{
      id: string;
      baseRent: number;
    }>;
  };

  const contract = payload.data?.find((item) => item.id === "mock-contract-1");
  expect(contract?.baseRent).toBe(13500);
});

test("fill placeholder meter then force regenerate updates bill amount", async ({ page, request }) => {
  // Step 1: Trigger billing once so the system creates an AUTO placeholder meter.
  await generateBilling(request, false);

  await page.goto("/payments");
  await expect(page.getByTestId(GENERATED_BILL_ROW_TEST_ID)).toHaveCount(0);

  // Step 2: Fill meter and force-generate to create the first bill.
  await writeUsageMonthMeter(request, 1300);
  await generateBilling(request, true);
  await expectGeneratedBillRow(page, "$12,750", "1250 / 1300");

  // Step 3: Correct meter and force-generate again; the existing bill should be recalculated.
  await writeUsageMonthMeter(request, 1310);
  await generateBilling(request, true);
  await expectGeneratedBillRow(page, "$12,800", "1250 / 1310");
});

test("tenant page supports create edit and delete CRUD", async ({ page, request }) => {
  // Warm up tenant detail API route in dev mode to avoid first-hit recompilation resetting mock state mid-test.
  await request.patch("/api/tenants/mock-tenant-1", {
    data: {
      name: "王小明",
    },
  });
  await request.post("/api/test/reset-mock");

  await page.goto("/master/tenants");

  await page.locator("#tenant-name").fill("李小美");
  await page.locator("#tenant-phone").fill("0900-111-111");
  await page.locator("#tenant-emergency").fill("李媽媽 0900-111-000");
  await page.getByRole("button", { name: "建立房客" }).click();

  await expect(page.getByText("已建立房客。", { exact: true })).toBeVisible();
  const createdTenantRow = page.locator("tr").filter({ hasText: "李小美" }).first();
  await expect(createdTenantRow).toBeVisible();

  const createdTenantRowTestId = await createdTenantRow.getAttribute("data-testid");
  expect(createdTenantRowTestId).toBeTruthy();
  const tenantId = (createdTenantRowTestId as string).replace("tenant-row-", "");

  await page.getByTestId(`tenant-edit-${tenantId}`).click();
  await expect(page.locator("#tenant-name")).toHaveValue("李小美");
  await page.locator("#tenant-name").fill("李小美二號");
  await page.locator("#tenant-phone").fill("0900-222-222");
  await page.getByRole("button", { name: "更新房客" }).click();

  const updatedTenantRow = page.getByTestId(`tenant-row-${tenantId}`);
  await expect(updatedTenantRow).toContainText("李小美二號", { timeout: 15000 });

  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });
  await page.getByTestId(`tenant-delete-${tenantId}`).click();

  await expect(page.getByText("已刪除房客 李小美二號。", { exact: true })).toBeVisible();
  await expect(page.getByTestId(`tenant-row-${tenantId}`)).toHaveCount(0);
});

test("history page shows tenant grouped profile, contracts, payment and meter logs", async ({ page, request }) => {
  // Warm up the history page first; then reset mock state so subsequent generated records remain visible.
  await page.goto("/history");
  await request.post("/api/test/reset-mock");

  await generateBilling(request, false);
  await writeUsageMonthMeter(request, 1300);
  const forceRun = await generateBilling(request, true);
  expect(forceRun.created + forceRun.updated).toBeGreaterThan(0);

  await page.goto("/history");

  await expect(page.getByRole("heading", { name: "歷史紀錄" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "房客資料" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "合約紀錄" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "歷史繳款紀錄（含抄表）" })).toBeVisible();

  await expect(page.getByRole("button", { name: /王小明/ })).toBeVisible({ timeout: 15000 });
  await expect(page.locator("tr").filter({ hasText: "1250 / 1300" })).toBeVisible({ timeout: 15000 });
});
