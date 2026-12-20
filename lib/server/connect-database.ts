import { Pool } from "pg";

let pool: Pool | null = null;

export function getConnectPool(): Pool {
  const connectionString = process.env.CONNECT_DATABASE_URL;
  if (!connectionString) throw new Error("Connect database is not configured.");
  if (!pool) {
    const ca = process.env.CONNECT_DATABASE_SSL_CA;
    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      statement_timeout: 10_000,
      ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: true }
    });
  }
  return pool;
}
