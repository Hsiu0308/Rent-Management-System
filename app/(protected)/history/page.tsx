import { TenantHistoryConsole } from "@/components/tenant-history-console";
import { getTenantHistoryGroups } from "@/lib/dashboard-service";

export default async function HistoryPage() {
  const groups = await getTenantHistoryGroups();

  return (
    <>
      <section className="card stack">
        <div>
          <h2>歷史紀錄</h2>
          <p>依房客分類檢視資料、合約、繳款與抄表紀錄，方便查詢完整歷程。</p>
        </div>
      </section>

      <TenantHistoryConsole groups={groups} />
    </>
  );
}
