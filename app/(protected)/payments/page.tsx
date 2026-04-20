import { BillPaymentTable } from "@/components/bill-payment-table";
import { BillRecordTable } from "@/components/bill-record-table";
import { getBillRecords, getDashboardBills } from "@/lib/dashboard-service";

export default async function PaymentsPage() {
  const [bills, billRecords] = await Promise.all([getDashboardBills(), getBillRecords()]);

  const billRows = bills.map((bill) => ({
    id: bill.id,
    roomNumber: bill.contract.room.roomNumber,
    tenantName: bill.contract.tenant.name,
    billingMonth: bill.billingMonth,
    previousMeter: bill.previousMeter,
    currentMeter: bill.currentMeter,
    amountDue: bill.amountDue,
    paidAmount: bill.paidAmount,
    status: bill.status,
    note: bill.note,
  }));

  return (
    <>
      <section className="card stack">
        <div>
          <h2>帳單與收款狀態</h2>
          <p>可直接更新已收金額與備註，系統會阻擋超收與不一致狀態。</p>
        </div>
        <BillPaymentTable bills={billRows} />
      </section>

      <section className="card stack">
        <div>
          <h3>帳單紀錄</h3>
          <p>保留完整帳單歷史、出帳來源與異動時間，方便後續追溯。</p>
        </div>
        <BillRecordTable bills={billRecords} />
      </section>
    </>
  );
}
