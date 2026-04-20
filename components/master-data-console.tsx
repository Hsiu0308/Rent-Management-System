"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Room = {
  id: string;
  roomNumber: string;
  listPrice: number;
  status: "VACANT" | "OCCUPIED";
};

type Tenant = {
  id: string;
  name: string;
  contactPhone: string | null;
  emergencyContact: string | null;
};

type Contract = {
  id: string;
  roomId: string;
  tenantId: string;
  startDate: string;
  endDate: string | null;
  status: "ACTIVE" | "ENDED";
  baseRent: number;
  electricityRate: number;
  miscFee: number | null;
  initialMeterReading: number;
  depositAmount: number;
  depositStatus: "RECEIVED" | "REFUNDED" | "OFFSET";
  notes?: string | null;
  chargeOverrides?: Array<{
    startMonth: string;
    endMonth: string;
    overriddenBaseRent: number;
    reason: string | null;
  }>;
  room?: {
    roomNumber: string;
  } | null;
  tenant?: {
    name: string;
  } | null;
};

type ApiListResponse<T> = {
  data?: T[];
  error?: string;
};

async function parseListResponse<T>(response: Response): Promise<T[]> {
  const payload = (await response.json().catch(() => null)) as ApiListResponse<T> | null;

  if (!response.ok) {
    throw new Error(payload?.error ?? "載入失敗");
  }

  if (!Array.isArray(payload?.data)) {
    throw new Error("回傳格式不正確");
  }

  return payload.data;
}

function toIsoDate(dateInput: string): string {
  return new Date(`${dateInput}T00:00:00.000Z`).toISOString();
}

function monthInputNowTaipei(): string {
  const formatter = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
  });

  const parts = formatter.formatToParts(new Date());
  const year = parts.find((item) => item.type === "year")?.value ?? "2026";
  const month = parts.find((item) => item.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

function createInitialContractForm() {
  const currentMonth = monthInputNowTaipei();

  return {
    roomId: "",
    tenantId: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    status: "ACTIVE" as Contract["status"],
    baseRent: "12000",
    electricityRate: "5",
    miscFee: "",
    initialMeterReading: "0",
    depositAmount: "0",
    depositStatus: "RECEIVED" as Contract["depositStatus"],
    notes: "",
    enableOverride: false,
    overrideStartMonth: currentMonth,
    overrideEndMonth: currentMonth,
    overrideBaseRent: "",
    overrideReason: "",
  };
}

function createInitialRoomForm() {
  return {
    roomNumber: "",
    listPrice: "12000",
    status: "VACANT" as Room["status"],
    syncActiveContracts: false,
  };
}

type MasterDataView = "all" | "rooms" | "tenants" | "contracts";

type Props = {
  view?: MasterDataView;
};

const viewMeta: Record<MasterDataView, { title: string; description: string }> = {
  all: {
    title: "主資料管理",
    description: "建立房間、房客、合約，並設定破月覆蓋租金規則。",
  },
  rooms: {
    title: "房間管理",
    description: "管理房號、定價與房態。",
  },
  tenants: {
    title: "房客管理",
    description: "管理房客聯絡資訊與緊急聯絡人。",
  },
  contracts: {
    title: "合約管理",
    description: "建立合約並管理租金覆蓋規則。",
  },
};

export function MasterDataConsole({ view = "all" }: Props) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [roomForm, setRoomForm] = useState(() => createInitialRoomForm());
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);

  const [tenantForm, setTenantForm] = useState({
    name: "",
    contactPhone: "",
    emergencyContact: "",
  });
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);

  const [contractForm, setContractForm] = useState(() => createInitialContractForm());
  const [editingContractId, setEditingContractId] = useState<string | null>(null);

  const roomOptions = useMemo(() => {
    return rooms.map((room) => ({
      id: room.id,
      label: `${room.roomNumber} (${room.status})`,
    }));
  }, [rooms]);

  const tenantOptions = useMemo(() => {
    return tenants.map((tenant) => ({
      id: tenant.id,
      label: tenant.name,
    }));
  }, [tenants]);

  const showRooms = view === "all" || view === "rooms";
  const showTenants = view === "all" || view === "tenants";
  const showContracts = view === "all" || view === "contracts";

  async function refreshAll() {
    setLoading(true);

    try {
      const [roomsResponse, tenantsResponse, contractsResponse] = await Promise.all([
        fetch("/api/rooms"),
        fetch("/api/tenants"),
        fetch("/api/contracts"),
      ]);

      const [roomsData, tenantsData, contractsData] = await Promise.all([
        parseListResponse<Room>(roomsResponse),
        parseListResponse<Tenant>(tenantsResponse),
        parseListResponse<Contract>(contractsResponse),
      ]);

      setRooms(roomsData);
      setTenants(tenantsData);
      setContracts(contractsData);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "主資料載入失敗");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshAll();
  }, []);

  function resetRoomEditor() {
    setRoomForm(createInitialRoomForm());
    setEditingRoomId(null);
  }

  function beginEditRoom(room: Room) {
    setEditingRoomId(room.id);
    setRoomForm({
      roomNumber: room.roomNumber,
      listPrice: String(room.listPrice),
      status: room.status,
      syncActiveContracts: false,
    });
    setMessage(null);
  }

  async function submitRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const listPrice = Number(roomForm.listPrice);
    if (!Number.isFinite(listPrice) || listPrice < 0) {
      setMessage("房間定價必須為非負整數。");
      return;
    }

    setBusyKey("room");
    setMessage(null);

    try {
      const response = await fetch(editingRoomId ? `/api/rooms/${editingRoomId}` : "/api/rooms", {
        method: editingRoomId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          roomNumber: roomForm.roomNumber.trim(),
          listPrice,
          status: roomForm.status,
          syncActiveContracts: editingRoomId ? roomForm.syncActiveContracts : undefined,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | {
            error?: string;
            meta?: {
              syncedContracts?: number;
            };
          }
        | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? (editingRoomId ? "更新房間失敗" : "新增房間失敗"));
      }

      if (editingRoomId) {
        const syncedCount = payload?.meta?.syncedContracts ?? 0;
        setMessage(syncedCount > 0 ? `已更新房間並同步 ${syncedCount} 筆 ACTIVE 合約租金。` : "已更新房間。");
        resetRoomEditor();
      } else {
        setRoomForm((prev) => ({
          ...prev,
          roomNumber: "",
        }));
        setMessage("已建立房間。");
      }

      await refreshAll();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : editingRoomId ? "更新房間失敗" : "新增房間失敗");
    } finally {
      setBusyKey(null);
    }
  }

  function resetTenantEditor() {
    setTenantForm({
      name: "",
      contactPhone: "",
      emergencyContact: "",
    });
    setEditingTenantId(null);
  }

  function beginEditTenant(tenant: Tenant) {
    setEditingTenantId(tenant.id);
    setTenantForm({
      name: tenant.name,
      contactPhone: tenant.contactPhone ?? "",
      emergencyContact: tenant.emergencyContact ?? "",
    });
    setMessage(null);
  }

  async function submitTenant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setBusyKey("tenant");
    setMessage(null);

    try {
      const response = await fetch(editingTenantId ? `/api/tenants/${editingTenantId}` : "/api/tenants", {
        method: editingTenantId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: tenantForm.name.trim(),
          contactPhone: tenantForm.contactPhone.trim() || null,
          emergencyContact: tenantForm.emergencyContact.trim() || null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? (editingTenantId ? "更新房客失敗" : "新增房客失敗"));
      }

      if (editingTenantId) {
        setMessage("已更新房客。");
      } else {
        setMessage("已建立房客。");
      }

      resetTenantEditor();
      await refreshAll();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : editingTenantId ? "更新房客失敗" : "新增房客失敗");
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteTenant(tenant: Tenant) {
    if (!window.confirm(`確定要刪除房客 ${tenant.name} 嗎？`)) {
      return;
    }

    setBusyKey(`tenant-delete-${tenant.id}`);
    setMessage(null);

    try {
      const response = await fetch(`/api/tenants/${tenant.id}`, {
        method: "DELETE",
      });

      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "刪除房客失敗");
      }

      if (editingTenantId === tenant.id) {
        resetTenantEditor();
      }

      setMessage(`已刪除房客 ${tenant.name}。`);
      await refreshAll();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "刪除房客失敗");
    } finally {
      setBusyKey(null);
    }
  }

  function resetContractEditor() {
    setContractForm(createInitialContractForm());
    setEditingContractId(null);
  }

  function beginEditContract(contract: Contract) {
    const firstOverride = contract.chargeOverrides?.[0];

    setEditingContractId(contract.id);
    setContractForm({
      roomId: contract.roomId,
      tenantId: contract.tenantId,
      startDate: contract.startDate.slice(0, 10),
      endDate: contract.endDate ? contract.endDate.slice(0, 10) : "",
      status: contract.status,
      baseRent: String(contract.baseRent),
      electricityRate: String(contract.electricityRate),
      miscFee: contract.miscFee === null ? "" : String(contract.miscFee),
      initialMeterReading: String(contract.initialMeterReading),
      depositAmount: String(contract.depositAmount),
      depositStatus: contract.depositStatus,
      notes: contract.notes ?? "",
      enableOverride: Boolean(firstOverride),
      overrideStartMonth: firstOverride?.startMonth ?? monthInputNowTaipei(),
      overrideEndMonth: firstOverride?.endMonth ?? monthInputNowTaipei(),
      overrideBaseRent: firstOverride ? String(firstOverride.overriddenBaseRent) : "",
      overrideReason: firstOverride?.reason ?? "",
    });

    if ((contract.chargeOverrides?.length ?? 0) > 1) {
      setMessage("此合約有多筆覆蓋規則，編輯時會以第一筆載入。若要保留全部規則，請逐筆重建。");
      return;
    }

    setMessage(null);
  }

  async function submitContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!contractForm.roomId || !contractForm.tenantId) {
      setMessage("請先選擇房間與房客。");
      return;
    }

    const baseRent = Number(contractForm.baseRent);
    const electricityRate = Number(contractForm.electricityRate);
    const initialMeterReading = Number(contractForm.initialMeterReading);
    const depositAmount = Number(contractForm.depositAmount);
    const miscFee = contractForm.miscFee === "" ? null : Number(contractForm.miscFee);

    if (!Number.isFinite(baseRent) || baseRent < 0) {
      setMessage("基本月租必須為非負整數。");
      return;
    }

    if (!Number.isFinite(electricityRate) || electricityRate < 0) {
      setMessage("電費費率必須為非負整數。");
      return;
    }

    if (!Number.isFinite(initialMeterReading) || initialMeterReading < 0) {
      setMessage("初始度數必須為非負整數。");
      return;
    }

    if (!Number.isFinite(depositAmount) || depositAmount < 0) {
      setMessage("押金必須為非負整數。");
      return;
    }

    if (miscFee !== null && (!Number.isFinite(miscFee) || miscFee < 0)) {
      setMessage("雜費必須為非負整數。");
      return;
    }

    const startDateIso = toIsoDate(contractForm.startDate);
    const endDateIso = contractForm.endDate ? toIsoDate(contractForm.endDate) : null;

    if (endDateIso && new Date(endDateIso) < new Date(startDateIso)) {
      setMessage("結束日不可早於起租日。")
      return;
    }

    const payload: Record<string, unknown> = {
      roomId: contractForm.roomId,
      tenantId: contractForm.tenantId,
      startDate: startDateIso,
      endDate: endDateIso,
      status: contractForm.status,
      baseRent,
      electricityRate,
      miscFee,
      initialMeterReading,
      depositAmount,
      depositStatus: contractForm.depositStatus,
      notes: contractForm.notes.trim() || null,
    };

    if (contractForm.enableOverride) {
      const overrideRent = Number(contractForm.overrideBaseRent);
      if (!Number.isFinite(overrideRent) || overrideRent < 0) {
        setMessage("覆蓋租金必須為非負整數。");
        return;
      }

      if (!contractForm.overrideStartMonth || !contractForm.overrideEndMonth) {
        setMessage("啟用覆蓋時，必須填寫起訖月份。");
        return;
      }

      payload.overrides = [
        {
          startMonth: contractForm.overrideStartMonth,
          endMonth: contractForm.overrideEndMonth,
          overriddenBaseRent: overrideRent,
          reason: contractForm.overrideReason.trim() || null,
        },
      ];
    }

    setBusyKey("contract");
    setMessage(null);

    try {
      const response = await fetch(editingContractId ? `/api/contracts/${editingContractId}` : "/api/contracts", {
        method: editingContractId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(body?.error ?? (editingContractId ? "更新合約失敗" : "新增合約失敗"));
      }

      if (editingContractId) {
        resetContractEditor();
      } else {
        setContractForm((prev) => ({
          ...prev,
          endDate: "",
          notes: "",
          enableOverride: false,
          overrideBaseRent: "",
          overrideReason: "",
        }));
      }

      setMessage(editingContractId ? "已更新合約。" : "已建立合約。");
      await refreshAll();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : editingContractId ? "更新合約失敗" : "新增合約失敗");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="stack">
      <div className="row">
        <div>
          <h2>{viewMeta[view].title}</h2>
          <p>{viewMeta[view].description}</p>
        </div>
        <button
          className="secondary"
          disabled={loading || busyKey !== null}
          onClick={() => {
            void refreshAll();
          }}
          type="button"
        >
          {loading ? "載入中..." : "重新整理"}
        </button>
      </div>

      {message ? <small>{message}</small> : null}

      {showRooms || showTenants ? (
        <div className="panel-grid">
          {showRooms ? (
            <section className="card stack">
              <div className="row">
                <h3>{editingRoomId ? "修改房間" : "新增房間"}</h3>
                {editingRoomId ? (
                  <button
                    className="secondary"
                    onClick={() => {
                      resetRoomEditor();
                      setMessage("已取消房間編輯。");
                    }}
                    type="button"
                  >
                    取消編輯
                  </button>
                ) : null}
              </div>
              <form className="stack" onSubmit={(event) => void submitRoom(event)}>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="room-number">房號</label>
                    <input
                      id="room-number"
                      onChange={(event) => {
                        setRoomForm((prev) => ({
                          ...prev,
                          roomNumber: event.target.value,
                        }));
                      }}
                      required
                      type="text"
                      value={roomForm.roomNumber}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="room-price">定價</label>
                    <input
                      id="room-price"
                      min={0}
                      onChange={(event) => {
                        setRoomForm((prev) => ({
                          ...prev,
                          listPrice: event.target.value,
                        }));
                      }}
                      required
                      type="number"
                      value={roomForm.listPrice}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="room-status">房態</label>
                    <select
                      id="room-status"
                      onChange={(event) => {
                        setRoomForm((prev) => ({
                          ...prev,
                          status: event.target.value as Room["status"],
                        }));
                      }}
                      value={roomForm.status}
                    >
                      <option value="VACANT">VACANT</option>
                      <option value="OCCUPIED">OCCUPIED</option>
                    </select>
                  </div>
                </div>

                {editingRoomId ? (
                  <label className="toggle" htmlFor="room-sync-active-contracts">
                    <input
                      checked={roomForm.syncActiveContracts}
                      id="room-sync-active-contracts"
                      onChange={(event) => {
                        setRoomForm((prev) => ({
                          ...prev,
                          syncActiveContracts: event.target.checked,
                        }));
                      }}
                      type="checkbox"
                    />
                    <span>同步 ACTIVE 合約的月租為新定價</span>
                  </label>
                ) : null}

                <button disabled={busyKey === "room"} type="submit">
                  {busyKey === "room" ? "儲存中..." : editingRoomId ? "更新房間" : "建立房間"}
                </button>
              </form>
            </section>
          ) : null}

          {showTenants ? (
            <section className="card stack">
              <div className="row">
                <h3>{editingTenantId ? "修改房客" : "新增房客"}</h3>
                {editingTenantId ? (
                  <button
                    className="secondary"
                    onClick={() => {
                      resetTenantEditor();
                      setMessage("已取消房客編輯。");
                    }}
                    type="button"
                  >
                    取消編輯
                  </button>
                ) : null}
              </div>
              <form className="stack" onSubmit={(event) => void submitTenant(event)}>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="tenant-name">姓名</label>
                    <input
                      id="tenant-name"
                      onChange={(event) => {
                        setTenantForm((prev) => ({
                          ...prev,
                          name: event.target.value,
                        }));
                      }}
                      required
                      type="text"
                      value={tenantForm.name}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="tenant-phone">聯絡方式</label>
                    <input
                      id="tenant-phone"
                      onChange={(event) => {
                        setTenantForm((prev) => ({
                          ...prev,
                          contactPhone: event.target.value,
                        }));
                      }}
                      type="text"
                      value={tenantForm.contactPhone}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="tenant-emergency">緊急聯絡人</label>
                    <input
                      id="tenant-emergency"
                      onChange={(event) => {
                        setTenantForm((prev) => ({
                          ...prev,
                          emergencyContact: event.target.value,
                        }));
                      }}
                      type="text"
                      value={tenantForm.emergencyContact}
                    />
                  </div>
                </div>
                <button disabled={busyKey === "tenant"} type="submit">
                  {busyKey === "tenant" ? "儲存中..." : editingTenantId ? "更新房客" : "建立房客"}
                </button>
              </form>
            </section>
          ) : null}
        </div>
      ) : null}

      {showContracts ? (
        <section className="card stack">
          <div className="row">
            <h3>{editingContractId ? "修改合約" : "新增合約"}</h3>
            {editingContractId ? (
              <button
                className="secondary"
                onClick={() => {
                  resetContractEditor();
                  setMessage("已取消編輯。");
                }}
                type="button"
              >
                取消編輯
              </button>
            ) : null}
          </div>

          <form className="stack" onSubmit={(event) => void submitContract(event)}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="contract-room">房間</label>
              <select
                id="contract-room"
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    roomId: event.target.value,
                  }));
                }}
                required
                value={contractForm.roomId}
              >
                <option value="">請選擇</option>
                {roomOptions.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="contract-tenant">房客</label>
              <select
                id="contract-tenant"
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    tenantId: event.target.value,
                  }));
                }}
                required
                value={contractForm.tenantId}
              >
                <option value="">請選擇</option>
                {tenantOptions.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="contract-start">起租日</label>
              <input
                id="contract-start"
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    startDate: event.target.value,
                  }));
                }}
                required
                type="date"
                value={contractForm.startDate}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-end">結束日（可空）</label>
              <input
                id="contract-end"
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    endDate: event.target.value,
                  }));
                }}
                type="date"
                value={contractForm.endDate}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-base-rent">基本月租</label>
              <input
                id="contract-base-rent"
                min={0}
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    baseRent: event.target.value,
                  }));
                }}
                required
                type="number"
                value={contractForm.baseRent}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-rate">電費費率</label>
              <input
                id="contract-rate"
                min={0}
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    electricityRate: event.target.value,
                  }));
                }}
                required
                type="number"
                value={contractForm.electricityRate}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-misc">固定雜費（可空）</label>
              <input
                id="contract-misc"
                min={0}
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    miscFee: event.target.value,
                  }));
                }}
                type="number"
                value={contractForm.miscFee}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-meter">初始度數</label>
              <input
                id="contract-meter"
                min={0}
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    initialMeterReading: event.target.value,
                  }));
                }}
                required
                type="number"
                value={contractForm.initialMeterReading}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-deposit">押金</label>
              <input
                id="contract-deposit"
                min={0}
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    depositAmount: event.target.value,
                  }));
                }}
                required
                type="number"
                value={contractForm.depositAmount}
              />
            </div>

            <div className="field">
              <label htmlFor="contract-status">合約狀態</label>
              <select
                id="contract-status"
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    status: event.target.value as Contract["status"],
                  }));
                }}
                value={contractForm.status}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="ENDED">ENDED</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="contract-deposit-status">押金狀態</label>
              <select
                id="contract-deposit-status"
                onChange={(event) => {
                  setContractForm((prev) => ({
                    ...prev,
                    depositStatus: event.target.value as Contract["depositStatus"],
                  }));
                }}
                value={contractForm.depositStatus}
              >
                <option value="RECEIVED">RECEIVED</option>
                <option value="REFUNDED">REFUNDED</option>
                <option value="OFFSET">OFFSET</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="contract-notes">備註</label>
            <textarea
              id="contract-notes"
              onChange={(event) => {
                setContractForm((prev) => ({
                  ...prev,
                  notes: event.target.value,
                }));
              }}
              rows={2}
              value={contractForm.notes}
            />
          </div>

          <label className="toggle" htmlFor="contract-enable-override">
            <input
              checked={contractForm.enableOverride}
              id="contract-enable-override"
              onChange={(event) => {
                setContractForm((prev) => ({
                  ...prev,
                  enableOverride: event.target.checked,
                }));
              }}
              type="checkbox"
            />
            <span>啟用破月/多期覆蓋租金</span>
          </label>

          {contractForm.enableOverride ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="override-start">起始月份</label>
                <input
                  id="override-start"
                  onChange={(event) => {
                    setContractForm((prev) => ({
                      ...prev,
                      overrideStartMonth: event.target.value,
                    }));
                  }}
                  required
                  type="month"
                  value={contractForm.overrideStartMonth}
                />
              </div>

              <div className="field">
                <label htmlFor="override-end">結束月份</label>
                <input
                  id="override-end"
                  onChange={(event) => {
                    setContractForm((prev) => ({
                      ...prev,
                      overrideEndMonth: event.target.value,
                    }));
                  }}
                  required
                  type="month"
                  value={contractForm.overrideEndMonth}
                />
              </div>

              <div className="field">
                <label htmlFor="override-rent">覆蓋租金</label>
                <input
                  id="override-rent"
                  min={0}
                  onChange={(event) => {
                    setContractForm((prev) => ({
                      ...prev,
                      overrideBaseRent: event.target.value,
                    }));
                  }}
                  required
                  type="number"
                  value={contractForm.overrideBaseRent}
                />
              </div>

              <div className="field">
                <label htmlFor="override-reason">覆蓋原因</label>
                <input
                  id="override-reason"
                  onChange={(event) => {
                    setContractForm((prev) => ({
                      ...prev,
                      overrideReason: event.target.value,
                    }));
                  }}
                  type="text"
                  value={contractForm.overrideReason}
                />
              </div>
            </div>
          ) : null}

            <button disabled={busyKey === "contract" || rooms.length === 0 || tenants.length === 0} type="submit">
              {busyKey === "contract" ? "儲存中..." : editingContractId ? "更新合約" : "建立合約"}
            </button>
          </form>
        </section>
      ) : null}

      {showRooms || showTenants ? (
        <div className="panel-grid">
          {showRooms ? (
            <section className="card stack">
              <h3>房間清單</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>房號</th>
                      <th>定價</th>
                      <th>狀態</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.length === 0 ? (
                      <tr>
                        <td colSpan={4}>尚無房間資料</td>
                      </tr>
                    ) : (
                      rooms.map((room) => (
                        <tr key={room.id}>
                          <td>{room.roomNumber}</td>
                          <td className="money">${room.listPrice.toLocaleString()}</td>
                          <td>{room.status}</td>
                          <td>
                            <button
                              className="secondary"
                              disabled={busyKey === "room"}
                              onClick={() => {
                                beginEditRoom(room);
                              }}
                              type="button"
                            >
                              編輯
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {showTenants ? (
            <section className="card stack">
              <h3>房客清單</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>姓名</th>
                      <th>聯絡方式</th>
                      <th>緊急聯絡人</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenants.length === 0 ? (
                      <tr>
                        <td colSpan={4}>尚無房客資料</td>
                      </tr>
                    ) : (
                      tenants.map((tenant) => (
                        <tr data-testid={`tenant-row-${tenant.id}`} key={tenant.id}>
                          <td>{tenant.name}</td>
                          <td>{tenant.contactPhone ?? "-"}</td>
                          <td>{tenant.emergencyContact ?? "-"}</td>
                          <td>
                            <div className="row" style={{ justifyContent: "flex-start" }}>
                              <button
                                className="secondary"
                                data-testid={`tenant-edit-${tenant.id}`}
                                disabled={busyKey !== null}
                                onClick={() => {
                                  beginEditTenant(tenant);
                                }}
                                type="button"
                              >
                                編輯
                              </button>
                              <button
                                className="secondary"
                                data-testid={`tenant-delete-${tenant.id}`}
                                disabled={busyKey !== null}
                                onClick={() => {
                                  void deleteTenant(tenant);
                                }}
                                type="button"
                              >
                                {busyKey === `tenant-delete-${tenant.id}` ? "刪除中..." : "刪除"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {showContracts ? (
        <section className="card stack">
          <h3>合約清單</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>房號</th>
                  <th>房客</th>
                  <th>期間</th>
                  <th>月租/電費率</th>
                  <th>雜費</th>
                  <th>押金</th>
                  <th>合約狀態</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {contracts.length === 0 ? (
                  <tr>
                    <td colSpan={8}>尚無合約資料</td>
                  </tr>
                ) : (
                  contracts.map((contract) => (
                    <tr key={contract.id}>
                      <td>{contract.room?.roomNumber ?? "-"}</td>
                      <td>{contract.tenant?.name ?? "-"}</td>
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
                      <td>
                        <button
                          className="secondary"
                          disabled={busyKey === "contract"}
                          onClick={() => {
                            beginEditContract(contract);
                          }}
                          type="button"
                        >
                          編輯
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
