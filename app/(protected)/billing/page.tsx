import { BillingRunPanel } from "@/components/billing-run-panel";
import { getDashboardBills, getPendingMeterTasks } from "@/lib/dashboard-service";
import { currentMonthKeyInTaipei, monthLabel, previousMonthKey } from "@/lib/time";

export default async function BillingPage() {
  const billingMonth = currentMonthKeyInTaipei();
  const usageMonth = previousMonthKey(billingMonth);
  const [pendingTasks, bills] = await Promise.all([getPendingMeterTasks(), getDashboardBills()]);

  const unpaidCount = bills.filter((bill) => bill.status !== "PAID").length;

  return (
    <>
      <section className="card stack">
        <div>
          <h2>出帳控制</h2>
          <p>執行當月或指定月份出帳，必要時可 force 覆蓋重算。</p>
        </div>
        <BillingRunPanel defaultBillingMonth={billingMonth} />
      </section>

      <section className="card stack">
        <h3>出帳在做什麼？</h3>
        <div className="stack compact-list">
          <p>
            目前帳期是 {monthLabel(billingMonth)}，系統會用 {monthLabel(usageMonth)} 的抄表資料計算電費。
          </p>
          <ul>
            <li>若該合約缺少 {usageMonth} 抄表，這期不出帳，並建立待辦。</li>
            <li>有既有帳單時，預設不重複建立；勾選 force 才會覆蓋重算。</li>
            <li>每張帳單金額公式：應收 = 月租 + 電費（度數差 × 費率） + 雜費。</li>
          </ul>
        </div>
      </section>

      <section className="card stack">
        <h3>本期概況</h3>
        <div className="mini-grid">
          <div>
            <small>待補抄表</small>
            <strong>{pendingTasks.length}</strong>
          </div>
          <div>
            <small>需追蹤帳單</small>
            <strong>{unpaidCount}</strong>
          </div>
          <div>
            <small>列表帳單總數</small>
            <strong>{bills.length}</strong>
          </div>
        </div>
      </section>
    </>
  );
}
