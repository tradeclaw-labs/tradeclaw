/**
 * Database initialization and access.
 * Supports SQLite (dev) and PostgreSQL (prod).
 */

import Database from "better-sqlite3";
import { Pool } from "pg";
import { logger } from "../utils/logger";

let sqliteDb: Database.Database | null = null;
let pgPool: Pool | null = null;

function isPostgres(): boolean {
  return (process.env.DATABASE_URL || "").startsWith("postgresql");
}

export async function initDatabase(): Promise<void> {
  if (isPostgres()) {
    pgPool = new Pool({ connectionString: process.env.DATABASE_URL });
    logger.info("Connected to PostgreSQL");
    await runMigrationsPg();
  } else {
    const dbPath = (process.env.DATABASE_URL || "sqlite:./data/tradeclaw.db").replace("sqlite:", "");
    const fs = await import("fs");
    const path = await import("path");
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    sqliteDb = new Database(dbPath);
    sqliteDb.pragma("journal_mode = WAL");
    logger.info(`Connected to SQLite: ${dbPath}`);
    runMigrationsSqlite(sqliteDb);
  }
}

function runMigrationsSqlite(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      wallet_address TEXT,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      is_public BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS trades (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      chain TEXT NOT NULL,
      side TEXT NOT NULL,
      input_token TEXT NOT NULL,
      output_token TEXT NOT NULL,
      input_amount REAL NOT NULL,
      output_amount REAL,
      price REAL,
      pnl_pct REAL,
      pnl_usd REAL,
      tx_hash TEXT,
      strategy TEXT,
      mode TEXT DEFAULT 'simulation',
      status TEXT DEFAULT 'completed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      config TEXT,
      status TEXT DEFAULT 'stopped',
      last_run DATETIME,
      total_trades INTEGER DEFAULT 0,
      total_pnl_usd REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      level TEXT DEFAULT 'info',
      data TEXT,
      read BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id);
    CREATE INDEX IF NOT EXISTS idx_trades_created ON trades(created_at);
    CREATE INDEX IF NOT EXISTS idx_agents_user ON agents(user_id);
  `);
  logger.info("SQLite migrations complete");
}

async function runMigrationsPg(): Promise<void> {
  if (!pgPool) return;
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE,
      wallet_address VARCHAR(255),
      password_hash VARCHAR(255) NOT NULL,
      display_name VARCHAR(100),
      is_public BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS trades (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      chain VARCHAR(20) NOT NULL,
      side VARCHAR(10) NOT NULL,
      input_token VARCHAR(50) NOT NULL,
      output_token VARCHAR(50) NOT NULL,
      input_amount DECIMAL NOT NULL,
      output_amount DECIMAL,
      price DECIMAL,
      pnl_pct DECIMAL,
      pnl_usd DECIMAL,
      tx_hash VARCHAR(255),
      strategy VARCHAR(50),
      mode VARCHAR(20) DEFAULT 'simulation',
      status VARCHAR(20) DEFAULT 'completed',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS agents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id),
      name VARCHAR(100) NOT NULL,
      config JSONB,
      status VARCHAR(20) DEFAULT 'stopped',
      last_run TIMESTAMPTZ,
      total_trades INTEGER DEFAULT 0,
      total_pnl_usd DECIMAL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID,
      title VARCHAR(255) NOT NULL,
      message TEXT NOT NULL,
      level VARCHAR(20) DEFAULT 'info',
      data JSONB,
      read BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id);
    CREATE INDEX IF NOT EXISTS idx_trades_created ON trades(created_at);
    CREATE INDEX IF NOT EXISTS idx_agents_user ON agents(user_id);
  `);
  logger.info("PostgreSQL migrations complete");
}

// ─── Query helpers ────────────────────────────────────────────

export function query(sql: string, params: any[] = []): any {
  if (isPostgres() && pgPool) {
    return pgPool.query(sql, params).then((r) => r.rows);
  }
  if (sqliteDb) {
    return sqliteDb.prepare(sql).all(...params);
  }
  throw new Error("Database not initialized");
}

export function queryOne(sql: string, params: any[] = []): any {
  if (isPostgres() && pgPool) {
    return pgPool.query(sql, params).then((r) => r.rows[0] || null);
  }
  if (sqliteDb) {
    return sqliteDb.prepare(sql).get(...params);
  }
  throw new Error("Database not initialized");
}

export function execute(sql: string, params: any[] = []): any {
  if (isPostgres() && pgPool) {
    return pgPool.query(sql, params);
  }
  if (sqliteDb) {
    return sqliteDb.prepare(sql).run(...params);
  }
  throw new Error("Database not initialized");
}
