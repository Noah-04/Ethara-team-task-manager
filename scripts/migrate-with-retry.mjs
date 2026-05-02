import { spawn } from "node:child_process";

const maxAttempts = Number(process.env.MIGRATION_MAX_ATTEMPTS ?? 8);
const delayMs = Number(process.env.MIGRATION_RETRY_DELAY_MS ?? 5000);

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function runMigration() {
  return new Promise((resolve) => {
    const child = spawn("npx", ["prisma", "migrate", "deploy"], {
      shell: true,
      stdio: "inherit"
    });

    child.on("close", (code) => {
      resolve(code ?? 1);
    });
  });
}

for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
  console.log(`Running Prisma migration attempt ${attempt}/${maxAttempts}...`);
  const code = await runMigration();

  if (code === 0) {
    console.log("Prisma migrations completed.");
    process.exit(0);
  }

  if (attempt < maxAttempts) {
    console.log(`Migration failed. Retrying in ${Math.round(delayMs / 1000)} seconds...`);
    await wait(delayMs);
  }
}

console.error("Prisma migrations failed after all retry attempts.");
process.exit(1);
