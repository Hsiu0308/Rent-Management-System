"use client";

import { BillStatus } from "@prisma/client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type BillRow = {
  id: string;
  roomNumber: string;
  tenantName: string;
  billingMonth: string;
  previousMeter: number;
  currentMeter: number;
  amountDue: number;
  paidAmount: number;
  status: BillStatus;
  note: string | null;
};

type Props = {
  bills: BillRow[];
};

function statusClass(status: BillStatus): string {
  if (status === BillStatus.PAID) {
    return "badge paid";
  }

  if (status === BillStatus.PARTIAL) {
    return "badge partial";
  }

  return "badge unpaid";
}

export function BillPaymentTable({ bills }: Props) {
  const router = useRouter();
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const fallbackValues = useMemo(
    () =>
      bills.reduce(
        (acc, bill) => {
          acc.amount[bill.id] = String(bill.paidAmount);
          acc.note[bill.id] = bill.note ?? "";
          return acc;
        },
        { amount: {} as Record<string, string>, note: {} as Record<string, string> }
      ),
    [bills]
  );

  async function submit(bill: BillRow) {
    const amountRaw = amountDrafts[bill.id] ?? fallbackValues.amount[bill.id];
    const note = noteDrafts[bill.id] ?? fallbackValues.note[bill.id];
    const paidAmount = Number(amountRaw);

    if (!Number.isFinite(paidAmount) || paidAmount < 0) {
      setMessage("已收金額必須是非負整數。");
      return;
    }

    setSavingId(bill.id);
    setMessage(null);

    try {
      const response = await fetch(`/api/bills/${bill.id}/payment`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          paidAmount,
          note,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "更新失敗");
      }

      setMessage(`已更新房號 ${bill.roomNumber} 的收款資料`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新失敗");
    } finally {
      setSavingId(null);
    }
  }

  if (bills.length === 0) {
    return <p>目前沒有可顯示帳單。</p>;
  }

  return (
    <div className="stack">
      {message ? <small>{message}</small> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>房號</th>
              <th>房客</th>
              <th>帳期</th>
              <th>上期/本期度數</th>
              <th>應收</th>
              <th>已收</th>
              <th>狀態</th>
              <th>備註</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {bills.map((bill) => (
              <tr data-testid={`payment-row-${bill.id}`} key={bill.id}>
                <td>{bill.roomNumber}</td>
                <td>{bill.tenantName}</td>
                <td>{bill.billingMonth}</td>
                <td className="meter">
                  {bill.previousMeter} / {bill.currentMeter}
                </td>
                <td className="money">${bill.amountDue.toLocaleString()}</td>
                <td>
                  <input
                    className="money"
                    data-testid={`payment-amount-${bill.id}`}
                    min={0}
                    onChange={(event) => {
                      setAmountDrafts((prev) => ({
                        ...prev,
                        [bill.id]: event.target.value,
                      }));
                    }}
                    type="number"
                    value={amountDrafts[bill.id] ?? fallbackValues.amount[bill.id]}
                  />
                </td>
                <td>
                  <span className={statusClass(bill.status)} data-testid={`payment-status-${bill.id}`}>
                    {bill.status}
                  </span>
                </td>
                <td>
                  <input
                    data-testid={`payment-note-${bill.id}`}
                    onChange={(event) => {
                      setNoteDrafts((prev) => ({
                        ...prev,
                        [bill.id]: event.target.value,
                      }));
                    }}
                    placeholder="備註"
                    type="text"
                    value={noteDrafts[bill.id] ?? fallbackValues.note[bill.id]}
                  />
                </td>
                <td>
                  <button
                    data-testid={`payment-save-${bill.id}`}
                    disabled={savingId === bill.id}
                    onClick={() => void submit(bill)}
                    type="button"
                  >
                    儲存
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
