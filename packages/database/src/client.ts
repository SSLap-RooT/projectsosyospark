import { drizzle } from 'drizzle-orm/postgres-js';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Sql, TransactionSql } from 'postgres';
export type { Sql, TransactionSql };
import { schema } from './schema.js';

export type Database = PostgresJsDatabase<typeof schema>;

export interface DatabaseClient {
  readonly sql: Sql;
  readonly db: Database;
  ping: () => Promise<{ ok: true; latencyMs: number }>;
  close: () => Promise<void>;
}

export interface CreateDatabaseClientOptions {
  connectionString: string;
  max?: number;
  idleTimeout?: number;
  connectTimeout?: number;
}

export function createDatabaseClient(options: CreateDatabaseClientOptions): DatabaseClient {
  const sql = postgres(options.connectionString, {
    max: options.max ?? 10,
    idle_timeout: options.idleTimeout ?? 20,
    connect_timeout: options.connectTimeout ?? 10,
    prepare: false,
  });

  const db = drizzle(sql, { schema });

  return {
    sql,
    db,
    async ping() {
      const started = Date.now();
      await sql`select 1 as ok`;
      return { ok: true as const, latencyMs: Date.now() - started };
    },
    async close() {
      await sql.end({ timeout: 5 });
    },
  };
}
