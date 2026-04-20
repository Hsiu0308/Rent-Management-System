import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:net";

const config = {
  composeFile: process.env.UP_FULL_COMPOSE_FILE ?? "docker-compose.yml",
  dbService: process.env.UP_FULL_DB_SERVICE ?? "db",
  webService: process.env.UP_FULL_WEB_SERVICE ?? "web",
  dbUser: process.env.UP_FULL_DB_USER ?? "postgres",
  dbName: process.env.UP_FULL_DB_NAME ?? "rent_management",
  migrationPath: process.env.UP_FULL_MIGRATION_PATH ?? "prisma/migrations/0001_init/migration.sql",
  auditMigrationPath: process.env.UP_FULL_AUDIT_MIGRATION_PATH ?? "prisma/migrations/0002_audit_log/migration.sql",
  preferredHostPort: Number(process.env.UP_FULL_POSTGRES_PORT ?? process.env.POSTGRES_PORT ?? "5432"),
  portScanMaxAttempts: Number(process.env.UP_FULL_PORT_SCAN_MAX_ATTEMPTS ?? "20"),
  dbReadyTimeoutMs: Number(process.env.UP_FULL_DB_READY_TIMEOUT_MS ?? "120000"),
  skipBuild: process.env.UP_FULL_SKIP_BUILD === "true",
  skipSeed: process.env.UP_FULL_SKIP_SEED === "true",
  forceMigration: process.env.UP_FULL_FORCE_MIGRATION === "true",
};

const projectRoot = process.cwd();

function log(message) {
  console.log(`[up:full] ${message}`);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function commandEnv(hostPort) {
  return {
    ...process.env,
    POSTGRES_PORT: String(hostPort),
  };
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

function composeBaseArgs() {
  return ["compose", "-f", config.composeFile];
}

function runCompose(args, options = {}) {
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

async function selectHostPort() {
  for (let offset = 0; offset < config.portScanMaxAttempts; offset += 1) {
    const candidate = config.preferredHostPort + offset;
    // eslint-disable-next-line no-await-in-loop
    const available = await checkPortAvailable(candidate);

    if (available) {
      return candidate;
    }
  }

  throw new Error(
    `No available host port found from ${config.preferredHostPort} within ${config.portScanMaxAttempts} attempts`
  );
}

async function ensureEnvExists() {
  const envPath = join(projectRoot, ".env");

  try {
    await access(envPath, constants.F_OK);
  } catch {
    throw new Error("Missing .env file. Create it first (for example: cp .env.example .env)");
  }
}

async function waitForDbReady(composeEnv) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < config.dbReadyTimeoutMs) {
    const result = await runCompose(
      ["exec", "-T", config.dbService, "pg_isready", "-U", config.dbUser],
      {
        env: composeEnv,
        ignoreNonZero: true,
      }
    );

    if (result.code === 0) {
      return true;
    }

    await sleep(1000);
  }

  return false;
}

async function migrationApplied(composeEnv) {
  const query = "SELECT to_regclass('public.\"Room\"') IS NOT NULL;";
  const result = await runCompose(
    ["exec", "-T", config.dbService, "psql", "-U", config.dbUser, "-d", config.dbName, "-tAc", query],
    {
      env: composeEnv,
      ignoreNonZero: true,
    }
  );

  return result.code === 0 && result.stdout.trim().toLowerCase().startsWith("t");
}

async function auditMigrationApplied(composeEnv) {
  const query = "SELECT to_regclass('public.\"AuditLog\"') IS NOT NULL;";
  const result = await runCompose(
    ["exec", "-T", config.dbService, "psql", "-U", config.dbUser, "-d", config.dbName, "-tAc", query],
    {
      env: composeEnv,
      ignoreNonZero: true,
    }
  );

  return result.code === 0 && result.stdout.trim().toLowerCase().startsWith("t");
}

async function applyMigration(composeEnv) {
  const migrationSql = await readFile(join(projectRoot, config.migrationPath), "utf8");
  await runCompose(
    ["exec", "-T", config.dbService, "psql", "-U", config.dbUser, "-d", config.dbName],
    {
      env: composeEnv,
      input: migrationSql,
      label: "apply migration sql",
    }
  );
}

async function applyAuditMigration(composeEnv) {
  const migrationSql = await readFile(join(projectRoot, config.auditMigrationPath), "utf8");
  await runCompose(
    ["exec", "-T", config.dbService, "psql", "-U", config.dbUser, "-d", config.dbName],
    {
      env: composeEnv,
      input: migrationSql,
      label: "apply audit migration sql",
    }
  );
}

async function seedDatabase(composeEnv) {
  await runCompose(["exec", "-T", config.webService, "npm", "run", "db:seed"], {
    env: composeEnv,
  });
}

async function main() {
  try {
    const hostPort = await selectHostPort();
    const composeEnv = commandEnv(hostPort);

    await runCommand("docker", ["info", "--format", "{{.ServerVersion}}"]);
    await ensureEnvExists();

    log(`Using docker compose file: ${config.composeFile}`);
    log(`Using host database port: ${hostPort}`);

    const upArgs = ["up", "-d"];
    if (!config.skipBuild) {
      upArgs.push("--build");
    }
    upArgs.push(config.dbService, config.webService);

    await runCompose(upArgs, {
      env: composeEnv,
    });

    const ready = await waitForDbReady(composeEnv);
    if (!ready) {
      throw new Error(`Database is not ready after ${config.dbReadyTimeoutMs}ms`);
    }

    const alreadyApplied = await migrationApplied(composeEnv);
    if (!alreadyApplied || config.forceMigration) {
      log("Applying initial migration SQL...");
      await applyMigration(composeEnv);
    } else {
      log("Migration already applied, skip SQL import");
    }

    const auditApplied = await auditMigrationApplied(composeEnv);
    if (!auditApplied || config.forceMigration) {
      log("Applying audit migration SQL...");
      await applyAuditMigration(composeEnv);
    } else {
      log("Audit migration already applied, skip SQL import");
    }

    if (!config.skipSeed) {
      log("Running seed...");
      await seedDatabase(composeEnv);
    } else {
      log("Seed skipped by UP_FULL_SKIP_SEED=true");
    }

    log("Startup complete");
    console.log("\nSystem is ready:");
    console.log("- Web: http://localhost:3000");
    console.log(`- DB host port: ${hostPort}`);
    console.log("\nUseful commands:");
    console.log("- Stop all: npm run down:full");
    console.log("- Logs: docker compose logs -f web");
  } catch (error) {
    console.error(`\n[up:full] Failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

await main();
