import { BillStatus } from "@prisma/client";

type BillRecord = {
  id: string;
  billingMonth: string;
  usageMonth: string;
  previousMeter: number;
  currentMeter: number;
  amountDue: number;
  paidAmount: number;
  status: BillStatus;
  note: string | null;
  generatedBy: string | null;
  generatedAt: Date | string;
  updatedAt: Date | string;
  contract: {
    room: {
      roomNumber: string;
    };
    tenant: {
      name: string;
    };
  };
};

type Props = {
  bills: BillRecord[];
};

function toDateLabel(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString("zh-TW");
}

export function BillRecordTable({ bills }: Props) {
  if (bills.length === 0) {
    return <p>目前沒有帳單紀錄。</p>;
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>帳期</th>
            <th>房號</th>
            <th>房客</th>
            <th>用量月份</th>
            <th>上期/本期度數</th>
            <th>應收/已收</th>
            <th>狀態</th>
            <th>出帳者</th>
            <th>出帳時間</th>
            <th>最後更新</th>
            <th>備註</th>
          </tr>
        </thead>
        <tbody>
          {bills.map((bill) => (
            <tr key={bill.id}>
              <td>{bill.billingMonth}</td>
              <td>{bill.contract.room.roomNumber}</td>
              <td>{bill.contract.tenant.name}</td>
              <td>{bill.usageMonth}</td>
              <td className="meter">
                {bill.previousMeter} / {bill.currentMeter}
              </td>
              <td className="money">
                ${bill.amountDue.toLocaleString()} / ${bill.paidAmount.toLocaleString()}
              </td>
              <td>{bill.status}</td>
              <td>{bill.generatedBy ?? "system"}</td>
              <td>{toDateLabel(bill.generatedAt)}</td>
              <td>{toDateLabel(bill.updatedAt)}</td>
              <td>{bill.note ?? "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
