"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type BillingResult = {
  billingMonth: string;
  contractsScanned: number;
  created: number;
  updated: number;
  skippedExisting: number;
  skippedMissingMeter: number;
  autoCreatedMeterCount: number;
};

type Props = {
  defaultBillingMonth: string;
};

export function BillingRunPanel({ defaultBillingMonth }: Props) {
  const router = useRouter();
  const [billingMonth, setBillingMonth] = useState(defaultBillingMonth);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<BillingResult | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!billingMonth) {
      setMessage("請選擇帳單月份。");
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch("/api/billing/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          billingMonth,
          force,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | {
            data?: BillingResult;
            error?: string;
          }
        | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "出帳失敗");
      }

      setResult(payload?.data ?? null);
      setMessage(`已完成 ${billingMonth} 出帳程序。`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "出帳失敗");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <form className="row" onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label htmlFor="billing-month">出帳月份</label>
          <input
            id="billing-month"
            onChange={(event) => {
              setBillingMonth(event.target.value);
            }}
            type="month"
            value={billingMonth}
          />
        </div>

        <label className="toggle" htmlFor="billing-force">
          <input
            checked={force}
            id="billing-force"
            onChange={(event) => {
              setForce(event.target.checked);
            }}
            type="checkbox"
          />
          <span>force 重算既有帳單</span>
        </label>

        <button disabled={busy} type="submit">
          {busy ? "執行中..." : "手動出帳"}
        </button>
      </form>

      {message ? <small>{message}</small> : null}

      {result ? (
        <>
          <div className="mini-grid" data-testid="billing-run-result">
            <div>
              <small>掃描合約</small>
              <strong>{result.contractsScanned}</strong>
            </div>
            <div>
              <small>新建帳單</small>
              <strong>{result.created}</strong>
            </div>
            <div>
              <small>覆蓋更新</small>
              <strong>{result.updated}</strong>
            </div>
            <div>
              <small>略過既有</small>
              <strong>{result.skippedExisting}</strong>
            </div>
            <div>
              <small>缺漏抄表略過</small>
              <strong>{result.skippedMissingMeter}</strong>
            </div>
            <div>
              <small>自動建立空白抄表</small>
              <strong>{result.autoCreatedMeterCount}</strong>
            </div>
          </div>
          {result.autoCreatedMeterCount > 0 ? (
            <small>已建立空白抄表紀錄，請前往抄表頁補填實際度數後再 force 重算。</small>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
