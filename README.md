# Rent Management System

租務管理系統（房東導向），提供房間/房客/合約管理、抄表、出帳、收款與歷史追蹤。

## 1. 目前功能

- Google OAuth 登入 + OWNER_ALLOWLIST 授權
- 主資料管理
  - 房間：新增、修改、狀態切換、可同步 ACTIVE 合約租金
  - 房客：新增、修改、刪除（有關聯合約時會阻擋刪除）
  - 合約：新增、修改、押金狀態、破月覆蓋租金
- 抄表管理
  - 待補抄表任務
  - 任意月份抄表新增
  - 抄表紀錄可直接修改
  - 抄表紀錄依房客分類顯示
- 出帳管理
  - 指定月份出帳
  - force 重算既有帳單
  - 缺漏抄表時自動建立 AUTO 占位抄表並提示補填
- 帳單與收款
  - 已收金額更新
  - 付款狀態自動推導（UNPAID / PARTIAL / PAID）
- 歷史紀錄頁
  - 依房客分類
  - 點選房客可查看：房客資料、合約紀錄、歷史繳款紀錄（含抄表欄位）、抄表紀錄
- 稽核軌跡（AuditLog）
  - 重要資料異動會記錄 old/new/操作者/時間

## 2. 主要頁面

- `/billing`：出帳控制與說明
- `/meter`：抄表待辦 + 抄表紀錄
- `/payments`：帳單收款 + 帳單紀錄
- `/history`：依房客分類的歷史總覽
- `/master/rooms`：房間管理
- `/master/tenants`：房客管理
- `/master/contracts`：合約管理

## 3. 技術棧

- Next.js 15 (App Router)
- TypeScript
- Prisma 5 + PostgreSQL
- NextAuth (Google Provider)
- Playwright / Vitest
- Docker Compose

## 4. 環境變數

請先複製範本：

```bash
cp .env.example .env
```

必要變數（見 `.env.example`）：

- `POSTGRES_PORT`
- `DATABASE_URL`
- `NEXTAUTH_URL`
- `NEXTAUTH_SECRET`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `OWNER_ALLOWLIST`
- `BILLING_CRON_ENABLED`

## 5. 快速啟動

### 5.1 Docker（推薦）

```bash
npm run up:full
```

完成後：

- Web: http://localhost:3000
- 停止服務：

```bash
npm run down:full
```

### 5.2 本機開發

1. 先啟動 PostgreSQL（可用 docker compose 的 db）
2. 安裝套件：

```bash
npm ci
```

3. 產生 Prisma Client：

```bash
npm run db:generate
```

4. 啟動開發伺服器：

```bash
npm run dev
```

## 6. 常用指令

```bash
# 型別檢查
npm run typecheck

# Lint
npm run lint

# 單元測試
npm run test

# E2E
npm run e2e

# E2E UI mode
npm run e2e:ui
```

## 7. E2E 測試模式

Playwright 預設使用 `dev:e2e`，會啟用：

- `E2E_MOCK_MODE=true`
- `E2E_OWNER_EMAIL=owner@example.com`

用途：

- 不依賴真實 Google OAuth
- 以可重置 mock state 驗證主要流程

## 8. Docker 建置注意事項

本專案已加入 `.dockerignore`，避免把 `test-results`、`playwright-report`、`node_modules`、`.next` 等大目錄打進 build context，否則 build 會非常慢。

## 9. 授權與安全

- 僅 allowlist 內帳號可進入系統（`OWNER_ALLOWLIST`）
- 上線前請務必設定強隨機 `NEXTAUTH_SECRET`
- 上線時請使用正式的 Google OAuth 憑證與正確 callback URL
