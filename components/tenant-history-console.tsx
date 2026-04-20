"use client";

import { useEffect, useMemo, useState } from "react";

type TenantSummary = {
  id: string;
  name: string;
  contactPhone: string | null;
  emergencyContact: string | null;
  createdAt: string;
  updatedAt: string;
};

type TenantContractHistory = {
  id: string;
  roomNumber: string;
  startDate: string;
  endDate: string | null;
  status: "ACTIVE" | "ENDED";
  baseRent: number;
  electricityRate: number;
  miscFee: number | null;
  depositAmount: number;
  depositStatus: "RECEIVED" | "REFUNDED" | "OFFSET";
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

type TenantBillHistory = {
  id: string;
  contractId: string;
  roomNumber: string;
  billingMonth: string;
  usageMonth: string;
  previousMeter: number;
  currentMeter: number;
  amountDue: number;
  paidAmount: number;
  status: "UNPAID" | "PARTIAL" | "PAID";
  note: string | null;
  updatedAt: string;
};

type TenantMeterHistory = {
  id: string;
  contractId: string;
  roomNumber: string;
  readingMonth: string;
  reading: number;
  note: string | null;
  updatedAt: string;
};

type TenantHistoryGroup = {
  tenant: TenantSummary;
  contracts: TenantContractHistory[];
  bills: TenantBillHistory[];
  meterReadings: TenantMeterHistory[];
};

type Props = {
  groups: TenantHistoryGroup[];
};

function toDateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("zh-TW");
}

export function TenantHistoryConsole({ groups }: Props) {
  const [selectedTenantId, setSelectedTenantId] = useState(groups[0]?.tenant.id ?? "");

  useEffect(() => {
    if (!selectedTenantId) {
      setSelectedTenantId(groups[0]?.tenant.id ?? "");
      return;
    }

    if (!groups.some((group) => group.tenant.id === selectedTenantId)) {
      setSelectedTenantId(groups[0]?.tenant.id ?? "");
    }
  }, [groups, selectedTenantId]);

  const selected = useMemo(() => {
    return groups.find((group) => group.tenant.id === selectedTenantId) ?? null;
  }, [groups, selectedTenantId]);

  if (groups.length === 0) {
    return <p>目前沒有可顯示的房客歷史資料。</p>;
  }

  return (
    <div className="history-layout">
      <section className="card stack">
        <h3>房客分類</h3>
        <div className="history-tenant-list">
          {groups.map((group) => {
            const isActive = group.tenant.id === selectedTenantId;

            return (
              <button
                className={`history-tenant-item secondary${isActive ? " active" : ""}`}
                key={group.tenant.id}
                onClick={() => {
                  setSelectedTenantId(group.tenant.id);
                }}
                type="button"
              >
                <strong>{group.tenant.name}</strong>
                <small>
                  合約 {group.contracts.length} 筆 / 帳單 {group.bills.length} 筆 / 抄表 {group.meterReadings.length} 筆
                </small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="stack">
        {selected ? (
          <>
            <section className="card stack">
              <div>
                <h3>房客資料</h3>
                <p>以房客為主軸檢視目前資料與歷史異動。</p>
              </div>
              <div className="mini-grid">
                <div>
                  <small>姓名</small>
                  <strong>{selected.tenant.name}</strong>
                </div>
                <div>
                  <small>聯絡方式</small>
                  <strong>{selected.tenant.contactPhone ?? "-"}</strong>
                </div>
                <div>
                  <small>緊急聯絡人</small>
                  <strong>{selected.tenant.emergencyContact ?? "-"}</strong>
                </div>
                <div>
                  <small>更新時間</small>
                  <strong>{toDateLabel(selected.tenant.updatedAt)}</strong>
                </div>
              </div>
            </section>

            <section className="card stack">
              <h3>合約紀錄</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>房號</th>
                      <th>期間</th>
                      <th>月租/電費率</th>
                      <th>雜費</th>
                      <th>押金</th>
                      <th>狀態</th>
                      <th>備註</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.contracts.length === 0 ? (
                      <tr>
                        <td colSpan={7}>此房客尚無合約紀錄。</td>
                      </tr>
                    ) : (
                      selected.contracts.map((contract) => (
                        <tr key={contract.id}>
                          <td>{contract.roomNumber}</td>
                          <td>
                            {contract.startDate.slice(0, 10)} ~ {contract.endDate ? contract.endDate.slice(0, 10) : "-"}
                          </td>
                          <td className="money">
                            ${contract.baseRent.toLocaleString()} / {contract.electricityRate}
                          </td>
                          <td className="money">{contract.miscFee === null ? "-" : `$${contract.miscFee.toLocaleString()}`}</td>
                          <td>
                            <span className="money">${contract.depositAmount.toLocaleString()}</span> ({contract.depositStatus})
                          </td>
                          <td>{contract.status}</td>
                          <td>{contract.notes ?? "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card stack">
              <h3>歷史繳款紀錄（含抄表）</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>帳期</th>
                      <th>房號</th>
                      <th>用量月份</th>
                      <th>上期/本期度數</th>
                      <th>應收/已收</th>
                      <th>狀態</th>
                      <th>備註</th>
                      <th>更新時間</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.bills.length === 0 ? (
                      <tr>
                        <td colSpan={8}>此房客尚無帳單紀錄。</td>
                      </tr>
                    ) : (
                      selected.bills.map((bill) => (
                        <tr key={bill.id}>
                          <td>{bill.billingMonth}</td>
                          <td>{bill.roomNumber}</td>
                          <td>{bill.usageMonth}</td>
                          <td className="meter">
                            {bill.previousMeter} / {bill.currentMeter}
                          </td>
                          <td className="money">
                            ${bill.amountDue.toLocaleString()} / ${bill.paidAmount.toLocaleString()}
                          </td>
                          <td>{bill.status}</td>
                          <td>{bill.note ?? "-"}</td>
                          <td>{toDateLabel(bill.updatedAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card stack">
              <h3>抄表紀錄</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>月份</th>
                      <th>房號</th>
                      <th>度數</th>
                      <th>備註</th>
                      <th>更新時間</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.meterReadings.length === 0 ? (
                      <tr>
                        <td colSpan={5}>此房客尚無抄表紀錄。</td>
                      </tr>
                    ) : (
                      selected.meterReadings.map((reading) => (
                        <tr key={reading.id}>
                          <td>{reading.readingMonth}</td>
                          <td>{reading.roomNumber}</td>
                          <td className="meter">{reading.reading}</td>
                          <td>{reading.note ?? "-"}</td>
                          <td>{toDateLabel(reading.updatedAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          <p>請先選擇房客。</p>
        )}
      </section>
    </div>
  );
}
