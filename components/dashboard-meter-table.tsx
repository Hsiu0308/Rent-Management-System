"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type PendingTask = {
  id: string;
  contractId: string;
  roomNumber: string;
  tenantName: string;
  billingMonth: string;
  usageMonth: string;
  reason: string;
};

type Props = {
  tasks: PendingTask[];
};

export function DashboardMeterTable({ tasks }: Props) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(task: PendingTask, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const raw = drafts[task.id];
    const reading = Number(raw);

    if (!Number.isFinite(reading) || reading < 0) {
      setMessage("度數必須為非負整數。");
      return;
    }

    setBusyTaskId(task.id);
    setMessage(null);

    try {
      const response = await fetch("/api/meter-readings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contractId: task.contractId,
          readingMonth: task.usageMonth,
          reading,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "更新失敗");
      }

      setMessage(`房號 ${task.roomNumber} 已更新度數 ${reading}`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新失敗");
    } finally {
      setBusyTaskId(null);
    }
  }

  if (tasks.length === 0) {
    return <p>目前沒有待補抄表任務。</p>;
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
              <th>帳單月份</th>
              <th>對應用量月份</th>
              <th>原因</th>
              <th>本期度數</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr data-testid={`meter-task-${task.id}`} key={task.id}>
                <td>{task.roomNumber}</td>
                <td>{task.tenantName}</td>
                <td>{task.billingMonth}</td>
                <td>{task.usageMonth}</td>
                <td>{task.reason}</td>
                <td>
                  <form className="row" onSubmit={(event) => void submit(task, event)} style={{ justifyContent: "flex-start" }}>
                    <input
                      className="meter"
                      data-testid={`meter-input-${task.id}`}
                      min={0}
                      onChange={(event) => {
                        setDrafts((prev) => ({
                          ...prev,
                          [task.id]: event.target.value,
                        }));
                      }}
                      placeholder="輸入度數"
                      type="number"
                      value={drafts[task.id] ?? ""}
                    />
                    <button data-testid={`meter-submit-${task.id}`} disabled={busyTaskId === task.id} type="submit">
                      儲存
                    </button>
                  </form>
                </td>
                <td>
                  {busyTaskId === task.id ? <small>更新中...</small> : <small>可直接送出</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
