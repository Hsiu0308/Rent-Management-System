import { generateBills } from "@/lib/billing-service";
import { currentMonthKeyInTaipei, TAIPEI_TIMEZONE } from "@/lib/time";

let schedulerStarted = false;
let lastExecutedMonth: string | null = null;

const SCHEDULER_INTERVAL_MS = 60 * 1000;

function taipeiParts(now = new Date()): { day: number; hour: number; minute: number } {
  const formatter = new Intl.DateTimeFormat("en", {
    timeZone: TAIPEI_TIMEZONE,
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(now);

  const day = Number(parts.find((item) => item.type === "day")?.value ?? "0");
  const hour = Number(parts.find((item) => item.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((item) => item.type === "minute")?.value ?? "0");

  return { day, hour, minute };
}

async function runScheduledBillingIfNeeded() {
  const billingMonth = currentMonthKeyInTaipei();
  const parts = taipeiParts();

  if (parts.day !== 1 || parts.hour !== 0 || parts.minute > 10) {
    return;
  }

  if (lastExecutedMonth === billingMonth) {
    return;
  }

  try {
    await generateBills({
      billingMonth,
      generatedBy: "scheduler",
    });
    lastExecutedMonth = billingMonth;
  } catch (error) {
    console.error("Monthly billing scheduler failed", error);
  }
}

export function startMonthlyBillingScheduler() {
  if (schedulerStarted) {
    return;
  }

  if (process.env.BILLING_CRON_ENABLED !== "true" || process.env.E2E_MOCK_MODE === "true") {
    return;
  }

  schedulerStarted = true;

  void runScheduledBillingIfNeeded();
  setInterval(() => {
    void runScheduledBillingIfNeeded();
  }, SCHEDULER_INTERVAL_MS);
}
