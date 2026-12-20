import { Pool } from "pg";

declare global {
  var __psbtePgPool: Pool | undefined;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }
  return new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
}

export function getDbPool(): Pool {
  if (!globalThis.__psbtePgPool) {
    globalThis.__psbtePgPool = createPool();
  }
  return globalThis.__psbtePgPool;
}
