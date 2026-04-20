import { MasterDataNav } from "@/components/master-data-nav";

export default function MasterLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <section className="card stack">
        <div>
          <h2>主資料管理</h2>
          <p>將房間、房客、合約拆分為獨立頁面，操作更聚焦。</p>
        </div>
        <MasterDataNav />
      </section>
      {children}
    </>
  );
}
