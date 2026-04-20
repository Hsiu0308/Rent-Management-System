"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type MeterReadingRecord = {
  id: string;
  contractId: string;
  roomNumber: string;
  tenantName: string;
  readingMonth: string;
  reading: number;
  note: string | null;
  updatedAt: string;
};

type ContractOption = {
  contractId: string;
  roomNumber: string;
  tenantName: string;
};

type Props = {
  records: MeterReadingRecord[];
  contractOptions: ContractOption[];
  defaultReadingMonth: string;
};

export function MeterReadingRecordTable({ records, contractOptions, defaultReadingMonth }: Props) {
  const router = useRouter();
  const [readingDrafts, setReadingDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [createForm, setCreateForm] = useState({
    contractId: contractOptions[0]?.contractId ?? "",
    readingMonth: defaultReadingMonth,
    reading: "",
    note: "",
  });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const fallback = useMemo(
    () =>
      records.reduce(
        (acc, record) => {
          acc.reading[record.id] = String(record.reading);
          acc.note[record.id] = record.note ?? "";
          return acc;
        },
        { reading: {} as Record<string, string>, note: {} as Record<string, string> }
      ),
    [records]
  );

  const tenantGroups = useMemo(() => {
    const grouped = new Map<string, MeterReadingRecord[]>();

    for (const record of records) {
      const key = record.tenantName || "未命名房客";
      const existing = grouped.get(key) ?? [];
      existing.push(record);
      grouped.set(key, existing);
    }

    return Array.from(grouped.entries())
      .map(([tenantName, tenantRecords]) => ({
        tenantName,
        records: tenantRecords.sort((a, b) => {
          if (a.readingMonth !== b.readingMonth) {
            return b.readingMonth.localeCompare(a.readingMonth);
          }

          if (a.roomNumber !== b.roomNumber) {
            return a.roomNumber.localeCompare(b.roomNumber);
          }

          return b.updatedAt.localeCompare(a.updatedAt);
        }),
      }))
      .sort((a, b) => a.tenantName.localeCompare(b.tenantName));
  }, [records]);

  async function submitCreate() {
    const reading = Number(createForm.reading);

    if (!createForm.contractId) {
      setMessage("請先選擇合約。");
      return;
    }

    if (!createForm.readingMonth) {
      setMessage("請選擇抄表月份。");
      return;
    }

    if (!Number.isFinite(reading) || reading < 0) {
      setMessage("度數必須為非負整數。");
      return;
    }

    setSavingId("create");
    setMessage(null);

    try {
      const response = await fetch("/api/meter-readings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contractId: createForm.contractId,
          readingMonth: createForm.readingMonth,
          reading,
          note: createForm.note.trim() || null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "新增抄表失敗");
      }

      setCreateForm((prev) => ({
        ...prev,
        reading: "",
        note: "",
      }));
      setMessage(`已新增 ${createForm.readingMonth} 抄表資料。`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "新增抄表失敗");
    } finally {
      setSavingId(null);
    }
  }

  async function submit(record: MeterReadingRecord) {
    const readingRaw = readingDrafts[record.id] ?? fallback.reading[record.id];
    const note = noteDrafts[record.id] ?? fallback.note[record.id];
    const reading = Number(readingRaw);

    if (!Number.isFinite(reading) || reading < 0) {
      setMessage("度數必須為非負整數。");
      return;
    }

    setSavingId(record.id);
    setMessage(null);

    try {
      const response = await fetch("/api/meter-readings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contractId: record.contractId,
          readingMonth: record.readingMonth,
          reading,
          note: note.trim() || null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "更新抄表失敗");
      }

      setMessage(`已更新 ${record.roomNumber} ${record.readingMonth} 抄表資料。`);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新抄表失敗");
    } finally {
      setSavingId(null);
    }
  }

  if (records.length === 0) {
    return (
      <div className="stack">
        <div className="card stack">
          <h4>新增任意月份抄表</h4>
          <p>可手動補錄任何月份，之後可在出帳頁 force 重算帳單。</p>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="meter-create-contract-empty">合約</label>
              <select
                id="meter-create-contract-empty"
                onChange={(event) => {
                  setCreateForm((prev) => ({
                    ...prev,
                    contractId: event.target.value,
                  }));
                }}
                value={createForm.contractId}
              >
                <option value="">請選擇</option>
                {contractOptions.map((option) => (
                  <option key={option.contractId} value={option.contractId}>
                    {option.roomNumber} / {option.tenantName}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="meter-create-month-empty">月份</label>
              <input
                id="meter-create-month-empty"
                onChange={(event) => {
                  setCreateForm((prev) => ({
                    ...prev,
                    readingMonth: event.target.value,
                  }));
                }}
                type="month"
                value={createForm.readingMonth}
              />
            </div>
            <div className="field">
              <label htmlFor="meter-create-reading-empty">度數</label>
              <input
                id="meter-create-reading-empty"
                min={0}
                onChange={(event) => {
                  setCreateForm((prev) => ({
                    ...prev,
                    reading: event.target.value,
                  }));
                }}
                type="number"
                value={createForm.reading}
              />
            </div>
            <div className="field">
              <label htmlFor="meter-create-note-empty">備註</label>
              <input
                id="meter-create-note-empty"
                onChange={(event) => {
                  setCreateForm((prev) => ({
                    ...prev,
                    note: event.target.value,
                  }));
                }}
                type="text"
                value={createForm.note}
              />
            </div>
          </div>
          <button
            disabled={savingId === "create"}
            onClick={() => {
              void submitCreate();
            }}
            type="button"
          >
            {savingId === "create" ? "新增中..." : "新增抄表"}
          </button>
        </div>
        <p>目前沒有抄表紀錄。</p>
      </div>
    );
  }

  return (
    <div className="stack">
      {message ? <small>{message}</small> : null}
      <div className="card stack">
        <h4>新增任意月份抄表</h4>
        <p>可手動補錄任何月份，之後可在出帳頁 force 重算帳單。下方抄表紀錄已依房客分類。</p>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="meter-create-contract">合約</label>
            <select
              id="meter-create-contract"
              onChange={(event) => {
                setCreateForm((prev) => ({
                  ...prev,
                  contractId: event.target.value,
                }));
              }}
              value={createForm.contractId}
            >
              <option value="">請選擇</option>
              {contractOptions.map((option) => (
                <option key={option.contractId} value={option.contractId}>
                  {option.roomNumber} / {option.tenantName}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="meter-create-month">月份</label>
            <input
              id="meter-create-month"
              onChange={(event) => {
                setCreateForm((prev) => ({
                  ...prev,
                  readingMonth: event.target.value,
                }));
              }}
              type="month"
              value={createForm.readingMonth}
            />
          </div>
          <div className="field">
            <label htmlFor="meter-create-reading">度數</label>
            <input
              id="meter-create-reading"
              min={0}
              onChange={(event) => {
                setCreateForm((prev) => ({
                  ...prev,
                  reading: event.target.value,
                }));
              }}
              type="number"
              value={createForm.reading}
            />
          </div>
          <div className="field">
            <label htmlFor="meter-create-note">備註</label>
            <input
              id="meter-create-note"
              onChange={(event) => {
                setCreateForm((prev) => ({
                  ...prev,
                  note: event.target.value,
                }));
              }}
              type="text"
              value={createForm.note}
            />
          </div>
        </div>
        <button
          disabled={savingId === "create"}
          onClick={() => {
            void submitCreate();
          }}
          type="button"
        >
          {savingId === "create" ? "新增中..." : "新增抄表"}
        </button>
      </div>
      {tenantGroups.map((group) => (
        <div className="card stack" key={group.tenantName}>
          <div className="row" style={{ justifyContent: "flex-start" }}>
            <h4>{group.tenantName}</h4>
            <small>{group.records.length} 筆抄表</small>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>房號</th>
                  <th>月份</th>
                  <th>度數</th>
                  <th>備註</th>
                  <th>最後更新</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {group.records.map((record) => (
                  <tr key={record.id}>
                    <td>{record.roomNumber}</td>
                    <td>{record.readingMonth}</td>
                    <td>
                      <input
                        className="meter"
                        min={0}
                        onChange={(event) => {
                          setReadingDrafts((prev) => ({
                            ...prev,
                            [record.id]: event.target.value,
                          }));
                        }}
                        type="number"
                        value={readingDrafts[record.id] ?? fallback.reading[record.id]}
                      />
                    </td>
                    <td>
                      {record.note?.startsWith("[AUTO]") ? <span className="badge unpaid">AUTO</span> : null}
                      {record.note?.startsWith("[AUTO]") ? <br /> : null}
                      <input
                        onChange={(event) => {
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [record.id]: event.target.value,
                          }));
                        }}
                        type="text"
                        value={noteDrafts[record.id] ?? fallback.note[record.id]}
                      />
                    </td>
                    <td>{new Date(record.updatedAt).toLocaleString("zh-TW")}</td>
                    <td>
                      <button
                        className="secondary"
                        disabled={savingId === record.id}
                        onClick={() => {
                          void submit(record);
                        }}
                        type="button"
                      >
                        {savingId === record.id ? "儲存中..." : "更新"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
