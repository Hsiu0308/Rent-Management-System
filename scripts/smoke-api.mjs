import { once } from "node:events";
import { spawn } from "node:child_process";

const baseUrl = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3100";
const readyTimeoutMs = Number(process.env.SMOKE_READY_TIMEOUT_MS ?? "120000");
const manageServer = process.env.SMOKE_SKIP_SERVER !== "true";

let serverProcess = null;
let startedByScript = false;

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function log(message) {
  console.log(`[smoke] ${message}`);
}

async function call(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();

  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }

  return {
    status: response.status,
    body,
  };
}

async function probeReady() {
  try {
    const response = await fetch(`${baseUrl}/api/test/reset-mock`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });

    return response.status === 200;
  } catch {
    return false;
  }
}

async function waitForReady(timeoutMs) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await probeReady()) {
      return true;
    }

    await sleep(1000);
  }

  return false;
}

function startServer() {
  serverProcess = spawn("npm", ["run", "dev:e2e"], {
    cwd: process.cwd(),
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });

  startedByScript = true;

  serverProcess.stdout?.on("data", (chunk) => {
    process.stdout.write(`[dev:e2e] ${chunk}`);
  });

  serverProcess.stderr?.on("data", (chunk) => {
    process.stderr.write(`[dev:e2e] ${chunk}`);
  });
}

async function stopServer() {
  if (!serverProcess || !startedByScript || serverProcess.killed) {
    return;
  }

  serverProcess.kill("SIGTERM");

  const exited = Promise.race([
    once(serverProcess, "exit"),
    sleep(5000).then(() => {
      if (serverProcess && !serverProcess.killed) {
        serverProcess.kill("SIGKILL");
      }
    }),
  ]);

  await exited;
}

async function runChecks() {
  const headers = { "Content-Type": "application/json" };
  const checks = [];

  async function check(name, expectedStatus, path, options, validator) {
    const result = await call(path, options);
    checks.push({
      name,
      status: result.status,
    });

    if (result.status !== expectedStatus) {
      throw new Error(`${name} expected ${expectedStatus}, got ${result.status}`);
    }

    if (validator) {
      validator(result.body);
    }
  }

  await check("reset-mock", 200, "/api/test/reset-mock", {
    method: "POST",
    headers,
    body: "{}",
  });

  await check("get-rooms", 200, "/api/rooms", {}, (body) => {
    if (!Array.isArray(body?.data)) {
      throw new Error("get-rooms response data is not an array");
    }
  });

  await check("get-tenants", 200, "/api/tenants", {}, (body) => {
    if (!Array.isArray(body?.data)) {
      throw new Error("get-tenants response data is not an array");
    }
  });

  await check("get-contracts", 200, "/api/contracts", {}, (body) => {
    if (!Array.isArray(body?.data)) {
      throw new Error("get-contracts response data is not an array");
    }
  });

  await check("post-meter-reading", 201, "/api/meter-readings", {
    method: "POST",
    headers,
    body: JSON.stringify({
      contractId: "mock-contract-1",
      readingMonth: "2026-03",
      reading: 1260,
    }),
  });

  await check("patch-payment-paid", 200, "/api/bills/mock-bill-1/payment", {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      paidAmount: 13000,
      note: "smoke paid",
    }),
  }, (body) => {
    if (body?.data?.status !== "PAID") {
      throw new Error("patch-payment-paid did not return PAID status");
    }
  });

  await check("patch-payment-overpay", 400, "/api/bills/mock-bill-1/payment", {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      paidAmount: 15000,
      note: "smoke overpay",
    }),
  }, (body) => {
    const message = String(body?.error ?? "");
    if (!message.includes("paidAmount cannot exceed amountDue")) {
      throw new Error("patch-payment-overpay error message mismatch");
    }
  });

  await check("post-billing-generate", 200, "/api/billing/generate", {
    method: "POST",
    headers,
    body: JSON.stringify({
      billingMonth: "2026-04",
    }),
  }, (body) => {
    if (body?.data?.billingMonth !== "2026-04") {
      throw new Error("post-billing-generate response billingMonth mismatch");
    }
  });

  return checks;
}

async function main() {
  try {
    const alreadyReady = await probeReady();

    if (manageServer && !alreadyReady) {
      log("Starting managed dev:e2e server...");
      startServer();

      const ready = await waitForReady(readyTimeoutMs);
      if (!ready) {
        throw new Error(`Server was not ready in ${readyTimeoutMs}ms at ${baseUrl}`);
      }
    } else if (!alreadyReady) {
      const ready = await waitForReady(readyTimeoutMs);
      if (!ready) {
        throw new Error(`Server is not reachable in ${readyTimeoutMs}ms at ${baseUrl}`);
      }
    } else {
      log("Using existing running server");
    }

    const checks = await runChecks();
    console.log(
      JSON.stringify(
        {
          ok: true,
          baseUrl,
          checks,
        },
        null,
        2
      )
    );
  } catch (error) {
    console.error(
      JSON.stringify(
        {
          ok: false,
          baseUrl,
          error: error instanceof Error ? error.message : String(error),
        },
        null,
        2
      )
    );
    process.exitCode = 1;
  } finally {
    await stopServer();
  }
}

await main();
