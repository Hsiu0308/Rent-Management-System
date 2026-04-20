import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("/api/test/reset-mock");
});

test("dashboard shows pending meter task and supports inline update", async ({ page }) => {
  await page.goto("/meter");

  await expect(page.getByRole("heading", { name: "抄表待辦" })).toBeVisible();
  await expect(page.getByText("缺少 2026-03 抄表資料")).toBeVisible();

  const meterInput = page.getByTestId("meter-input-mock-task-1");
  await meterInput.fill("1260");
  await page.getByTestId("meter-submit-mock-task-1").click();

  await expect(page.getByText("目前沒有待補抄表任務。", { exact: true })).toBeVisible();
});
