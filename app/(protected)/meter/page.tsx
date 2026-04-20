import { DashboardMeterTable } from "@/components/dashboard-meter-table";
import { MeterReadingRecordTable } from "@/components/meter-reading-record-table";
import { getMeterContractOptions, getMeterReadingRecords, getPendingMeterTasks } from "@/lib/dashboard-service";
import { currentMonthKeyInTaipei } from "@/lib/time";

export default async function MeterPage() {
  const [pendingTasks, records, contractOptions] = await Promise.all([
    getPendingMeterTasks(),
    getMeterReadingRecords(),
    getMeterContractOptions(),
  ]);

  return (
    <>
      <section className="card stack">
        <div>
          <h2>抄表待辦</h2>
          <p>可在列表直接輸入本期度數，完成後會自動移除待辦。</p>
        </div>
        <DashboardMeterTable tasks={pendingTasks} />
      </section>

      <section className="card stack">
        <div>
          <h3>抄表紀錄</h3>
          <p>保留歷史抄表資料，並可依房客分類檢視，直接修改錯誤數值與備註。</p>
        </div>
        <MeterReadingRecordTable
          contractOptions={contractOptions}
          defaultReadingMonth={currentMonthKeyInTaipei()}
          records={records}
        />
      </section>
    </>
  );
}
