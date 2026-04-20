import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

const config = {
  dbMode: process.env.ACCEPT_DB_MODE ?? "temp",
  containerName: process.env.ACCEPT_DB_CONTAINER_NAME ?? "rms-accept-db",
  dbUser: process.env.ACCEPT_DB_USER ?? "postgres",
  dbPassword: process.env.ACCEPT_DB_PASSWORD ?? "postgres",
  dbName: process.env.ACCEPT_DB_NAME ?? "rent_management",
  dbPort: Number(process.env.ACCEPT_DB_PORT ?? "55432"),
  postgresImage: process.env.ACCEPT_DB_IMAGE ?? "postgres:16-alpine",
  composeProjectName: process.env.ACCEPT_COMPOSE_PROJECT_NAME ?? "rms-accept",
  composeServiceName: process.env.ACCEPT_COMPOSE_DB_SERVICE_NAME ?? "db",
  composeFile: process.env.ACCEPT_COMPOSE_FILE ?? "docker-compose.yml",
  readyTimeoutMs: Number(process.env.ACCEPT_DB_READY_TIMEOUT_MS ?? "120000"),
  portScanMaxAttempts: Number(process.env.ACCEPT_DB_PORT_SCAN_MAX_ATTEMPTS ?? "30"),
  keepDb: process.env.ACCEPT_KEEP_DB === "true",
  skipE2E: process.env.ACCEPT_SKIP_E2E === "true",
};

const projectRoot = process.cwd();
const reportsDir = join(projectRoot, "reports");

const report = {
  startedAt: new Date().toISOString(),
  finishedAt: null,
  ok: false,
  config: {
    dbMode: config.dbMode,
    containerName: config.containerName,
    dbPort: config.dbPort,
    selectedDbPort: null,
    dbName: config.dbName,
    composeProjectName: config.composeProjectName,
    composeServiceName: config.composeServiceName,
    composeFile: config.composeFile,
    keepDb: config.keepDb,
    skipE2E: config.skipE2E,
  },
  databaseUrl: `postgresql://${config.dbUser}:****@127.0.0.1:${config.dbPort}/${config.dbName}`,
  steps: [],
};

function log(message) {
  console.log(`[acceptance] ${message}`);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function commandEnv(databaseUrl) {
  return {
    ...process.env,
    DATABASE_URL: databaseUrl,
  };
}

function composeBaseArgs() {
  return ["compose", "-p", config.composeProjectName, "-f", config.composeFile];
}

function runComposeCommand(args, options = {}) {
  return runCommand("docker", [...composeBaseArgs(), ...args], options);
}

function checkPortAvailable(port) {
  return new Promise((resolve) => {
    const server = createServer();

    server.once("error", () => {
      resolve(false);
    });

    server.once("listening", () => {
      server.close(() => {
        resolve(true);
      });
    });

    server.listen(port, "0.0.0.0");
  });
}

async function findAvailablePort(preferredPort, maxAttempts) {
  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const candidate = preferredPort + offset;
    // eslint-disable-next-line no-await-in-loop
    const available = await checkPortAvailable(candidate);
    if (available) {
      return candidate;
    }
  }

  throw new Error(`No available port found from ${preferredPort} within ${maxAttempts} attempts`);
}

function runCommand(command, args, options = {}) {
  const {
    cwd = projectRoot,
    env = process.env,
    input,
    ignoreNonZero = false,
    label = `${command} ${args.join(" ")}`,
  } = options;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(text);
    });

    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });

    child.on("error", (error) => {
      reject(error);
    });

    child.on("close", (code) => {
      if (code !== 0 && !ignoreNonZero) {
        reject(new Error(`${label} exited with code ${code}`));
        return;
      }

      resolve({ code: code ?? 0, stdout, stderr });
    });

    if (typeof input === "string" && input.length > 0) {
      child.stdin.write(input);
    }

    child.stdin.end();
  });
}

async function recordStep(name, runner) {
  const startedAt = Date.now();
  const step = {
    name,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    durationMs: 0,
    ok: false,
    details: null,
    error: null,
  };

  report.steps.push(step);

  try {
    const details = await runner();
    step.ok = true;
    step.details = details ?? null;
  } catch (error) {
    step.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    step.finishedAt = new Date().toISOString();
    step.durationMs = Date.now() - startedAt;
  }
}

async function waitForTempDbReady() {
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.readyTimeoutMs) {
    const result = await runCommand(
      "docker",
      ["exec", config.containerName, "pg_isready", "-U", config.dbUser],
      {
        ignoreNonZero: true,
        label: "docker exec pg_isready",
      }
    );

    if (result.code === 0) {
      return true;
    }

    await sleep(1000);
  }

  return false;
}

async function waitForComposeDbReady(composeEnv) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.readyTimeoutMs) {
    const result = await runComposeCommand(
      ["exec", "-T", config.composeServiceName, "pg_isready", "-U", config.dbUser],
      {
        env: composeEnv,
        ignoreNonZero: true,
        label: "docker compose exec pg_isready",
      }
    );

    if (result.code === 0) {
      return true;
    }

    await sleep(1000);
  }

  return false;
}

async function verifySeededData(databaseUrl) {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
  });

  try {
    const [rooms, tenants, contracts, bills, meterReadings] = await Promise.all([
      prisma.room.count(),
      prisma.tenant.count(),
      prisma.contract.count(),
      prisma.bill.count(),
      prisma.meterReading.count(),
    ]);

    if (rooms < 1 || tenants < 1 || contracts < 1 || meterReadings < 1) {
      throw new Error("Seed verification failed: expected at least 1 room, tenant, contract, and meter reading");
    }

    return { rooms, tenants, contracts, bills, meterReadings };
  } finally {
    await prisma.$disconnect();
  }
}

async function writeReport() {
  report.finishedAt = new Date().toISOString();
  await mkdir(reportsDir, { recursive: true });

  const timestamp = report.startedAt.replace(/[:.]/g, "-");
  const latestPath = join(reportsDir, "acceptance-separated-latest.json");
  const timestampPath = join(reportsDir, `acceptance-separated-${timestamp}.json`);

  const content = `${JSON.stringify(report, null, 2)}\n`;
  await writeFile(latestPath, content, "utf8");
  await writeFile(timestampPath, content, "utf8");

  return {
    latestPath,
    timestampPath,
  };
}

async function main() {
  let selectedDbPort = config.dbPort;
  let databaseUrl = `postgresql://${config.dbUser}:${config.dbPassword}@127.0.0.1:${selectedDbPort}/${config.dbName}`;
  let composeEnv = {
    ...process.env,
    POSTGRES_PORT: String(selectedDbPort),
  };
  let reportPaths = null;

  try {
    await recordStep("validate-db-mode", async () => {
      if (config.dbMode !== "temp" && config.dbMode !== "compose") {
        throw new Error(`Unsupported ACCEPT_DB_MODE: ${config.dbMode}`);
      }

      return {
        dbMode: config.dbMode,
      };
    });

    await recordStep("select-db-port", async () => {
      selectedDbPort = await findAvailablePort(config.dbPort, config.portScanMaxAttempts);
      report.config.selectedDbPort = selectedDbPort;
      databaseUrl = `postgresql://${config.dbUser}:${config.dbPassword}@127.0.0.1:${selectedDbPort}/${config.dbName}`;
      report.databaseUrl = `postgresql://${config.dbUser}:****@127.0.0.1:${selectedDbPort}/${config.dbName}`;
      composeEnv = {
        ...process.env,
        POSTGRES_PORT: String(selectedDbPort),
      };

      return {
        requestedPort: config.dbPort,
        selectedPort: selectedDbPort,
      };
    });

    await recordStep("docker-daemon-check", async () => {
      const output = await runCommand("docker", ["info", "--format", "{{.ServerVersion}}"]);
      return {
        serverVersion: output.stdout.trim(),
      };
    });

    if (config.dbMode === "temp") {
      await recordStep("remove-old-temp-db", async () => {
        const output = await runCommand("docker", ["rm", "-f", config.containerName], {
          ignoreNonZero: true,
        });
        return {
          removed: output.code === 0,
        };
      });

      await recordStep("start-temp-db", async () => {
        const output = await runCommand("docker", [
          "run",
          "-d",
          "--name",
          config.containerName,
          "-e",
          `POSTGRES_USER=${config.dbUser}`,
          "-e",
          `POSTGRES_PASSWORD=${config.dbPassword}`,
          "-e",
          `POSTGRES_DB=${config.dbName}`,
          "-p",
          `${selectedDbPort}:5432`,
          config.postgresImage,
        ]);

        return {
          containerId: output.stdout.trim(),
        };
      });
    } else {
      await recordStep("compose-down-previous-db", async () => {
        await runComposeCommand(["down", "-v"], {
          env: composeEnv,
          ignoreNonZero: true,
        });

        return {
          project: config.composeProjectName,
        };
      });

      await recordStep("compose-up-db", async () => {
        await runComposeCommand(["up", "-d", config.composeServiceName], {
          env: composeEnv,
        });

        return {
          project: config.composeProjectName,
          service: config.composeServiceName,
        };
      });
    }

    await recordStep("wait-db-ready", async () => {
      const ready =
        config.dbMode === "temp" ? await waitForTempDbReady() : await waitForComposeDbReady(composeEnv);

      if (!ready) {
        throw new Error(`Database was not ready in ${config.readyTimeoutMs}ms`);
      }

      return {
        ready: true,
      };
    });

    await recordStep("apply-migration-sql", async () => {
      const migrationsRoot = join(projectRoot, "prisma", "migrations");
      const entries = await readdir(migrationsRoot, { withFileTypes: true });
      const migrationDirs = entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();

      const appliedMigrationPaths = [];

      for (const dirName of migrationDirs) {
        const migrationPath = join(migrationsRoot, dirName, "migration.sql");
        // eslint-disable-next-line no-await-in-loop
        const sql = await readFile(migrationPath, "utf8");

        if (config.dbMode === "temp") {
          // eslint-disable-next-line no-await-in-loop
          await runCommand(
            "docker",
            ["exec", "-i", config.containerName, "psql", "-U", config.dbUser, "-d", config.dbName],
            {
              input: sql,
            }
          );
        } else {
          // eslint-disable-next-line no-await-in-loop
          await runComposeCommand(
            ["exec", "-T", config.composeServiceName, "psql", "-U", config.dbUser, "-d", config.dbName],
            {
              env: composeEnv,
              input: sql,
            }
          );
        }

        appliedMigrationPaths.push(migrationPath);
      }

      return {
        appliedMigrationPaths,
      };
    });

    await recordStep("prisma-generate", async () => {
      await runCommand(npmCmd, ["run", "db:generate"], {
        env: commandEnv(databaseUrl),
      });

      return {
        databaseUrl: report.databaseUrl,
      };
    });

    await recordStep("seed-database", async () => {
      await runCommand(npmCmd, ["run", "db:seed"], {
        env: commandEnv(databaseUrl),
      });

      return {
        seeded: true,
      };
    });

    await recordStep("verify-seeded-data", async () => {
      return verifySeededData(databaseUrl);
    });

    await recordStep("smoke-api", async () => {
      await runCommand(npmCmd, ["run", "smoke:api"], {
        env: commandEnv(databaseUrl),
      });

      return {
        command: "npm run smoke:api",
      };
    });

    if (!config.skipE2E) {
      await recordStep("playwright-e2e", async () => {
        await runCommand(npmCmd, ["run", "e2e"], {
          env: commandEnv(databaseUrl),
        });

        return {
          command: "npm run e2e",
        };
      });
    }

    report.ok = true;
  } catch (error) {
    report.ok = false;
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    if (!config.keepDb) {
      if (config.dbMode === "temp") {
        await recordStep("cleanup-temp-db", async () => {
          await runCommand("docker", ["rm", "-f", config.containerName], {
            ignoreNonZero: true,
          });

          return {
            removed: true,
          };
        }).catch(() => {
          process.exitCode = 1;
        });
      } else {
        await recordStep("cleanup-compose-db", async () => {
          await runComposeCommand(["down", "-v"], {
            env: composeEnv,
            ignoreNonZero: true,
          });

          return {
            project: config.composeProjectName,
          };
        }).catch(() => {
          process.exitCode = 1;
        });
      }
    }

    reportPaths = await writeReport();
    log(`Report written: ${reportPaths.latestPath}`);
    log(`Snapshot report: ${reportPaths.timestampPath}`);
  }

  if (report.ok) {
    log("Separated acceptance passed");
  } else {
    log("Separated acceptance failed");
  }
}

await main();
