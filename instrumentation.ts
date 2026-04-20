import { startMonthlyBillingScheduler } from "@/lib/scheduler";

export async function register() {
  startMonthlyBillingScheduler();
}
