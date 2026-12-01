import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Pool } from 'pg';
import { PostgresRelationalSyncHelper } from './postgres-relational-sync.helper';

@Injectable()
export class PostgresDbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostgresDbService.name);
  private pool: Pool | null = null;
  private connected = false;
  private initPromise: Promise<boolean> | null = null;
  private readonly lastPayloadHash = new Map<string, string>();

  constructor() {
    this.initPool();
  }

  private initPool(): void {
    if (process.env.VITEST || process.env.NODE_ENV === 'test') {
      return;
    }
    const connectionString = process.env.DATABASE_URL;
    const host = process.env.PG_HOST || '127.0.0.1';
    const port = Number(process.env.PG_PORT) || 5432;
    const user = process.env.PG_USER || 'mi_usuario';
    const password = process.env.PG_PASSWORD || 'mi_password';
    const database = process.env.PG_DB || 'misincol_db';

    this.pool = connectionString
      ? new Pool({ connectionString, max: 10 })
      : new Pool({ host, port, user, password, database, max: 10 });
  }

  async onModuleInit(): Promise<void> {
    await this.ensureConnected();
  }

  async ensureConnected(): Promise<boolean> {
    if (this.connected) return true;
    if (!this.pool) return false;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        await this.pool!.query('SELECT 1');
        this.connected = true;
        await this.ensureSchema();
        this.logger.log(`Conexión SQL PostgreSQL activa en '${process.env.PG_DB || 'misincol_db'}'`);
        return true;
      } catch (err: any) {
        this.connected = false;
        this.logger.warn(`PostgreSQL no disponible (${err.message}). Operando con persistencia JSON local.`);
        return false;
      }
    })();

    return this.initPromise;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => {});
    }
  }

  isConnected(): boolean {
    return this.connected && this.pool !== null;
  }

  getStatus() {
    return {
      connected: this.isConnected(),
      engine: 'PostgreSQL 15',
      database: process.env.PG_DB || 'misincol_db',
      host: process.env.PG_HOST || '127.0.0.1',
    };
  }

  private async ensureSchema(): Promise<void> {
    if (!this.pool) return;
    const sqlPath = path.resolve(process.cwd(), 'sql', 'init_schema.sql');
    if (fs.existsSync(sqlPath)) {
      const ddl = await fs.promises.readFile(sqlPath, 'utf-8');
      await this.pool.query(ddl);
    } else {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS app_collections (
          collection VARCHAR(100) PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
    }
  }

  private hashPayload(serialized: string): string {
    return createHash('sha256').update(serialized).digest('hex');
  }

  async readPayload<T>(collection: string): Promise<T | null> {
    if (!(await this.ensureConnected()) || !this.pool) return null;
    try {
      const res = await this.pool.query('SELECT payload FROM app_collections WHERE collection = $1', [collection]);
      if (res.rows.length > 0 && res.rows[0].payload !== undefined) {
        this.lastPayloadHash.set(collection, this.hashPayload(JSON.stringify(res.rows[0].payload)));
        return res.rows[0].payload as T;
      }
      return null;
    } catch (err: any) {
      this.logger.warn(`Error SQL leyendo '${collection}': ${err.message}`);
      return null;
    }
  }

  async writePayload(collection: string, data: any): Promise<void> {
    if (!(await this.ensureConnected()) || !this.pool) return;
    try {
      let payloadToSave = data;

      // Fusión no destructiva para colecciones en arreglo: nunca borra registros existentes en la BD mayor
      if (Array.isArray(data)) {
        const current = await this.readPayload<any[]>(collection);
        if (Array.isArray(current) && current.length > 0) {
          if (data.length === 0) {
            this.logger.warn(`Bloqueado intento de vaciar colección '${collection}' (${current.length} registros protegidos).`);
            return;
          }
          payloadToSave = this.mergeCollectionItems(collection, current, data);
        }
      }

      const serialized = JSON.stringify(payloadToSave);
      const nextHash = this.hashPayload(serialized);
      if (this.lastPayloadHash.get(collection) === nextHash) {
        return; // Sin modificaciones reales: no tocar la base de datos mayor
      }

      await this.pool.query(
        `INSERT INTO app_collections (collection, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (collection) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [collection, serialized],
      );
      await PostgresRelationalSyncHelper.syncCollection(this.pool, collection, payloadToSave);
      this.lastPayloadHash.set(collection, nextHash);
    } catch (err: any) {
      this.logger.warn(`Error SQL escribiendo '${collection}': ${err.message}`);
    }
  }

  private mergeCollectionItems(collection: string, existing: any[], incoming: any[]): any[] {
    const getKey = (item: any, idx: number): string => {
      if (!item || typeof item !== 'object') return `idx:${idx}`;
      if (collection === 'users' && item.email) return `email:${String(item.email).trim().toLowerCase()}`;
      if (collection === 'workflow-plans' && item.teamId) return `plan:${item.teamId}:${item.year || 2026}`;
      if (item.id) return `id:${item.id}`;
      return `idx:${idx}`;
    };

    const merged = new Map<string, any>();
    existing.forEach((item, idx) => merged.set(getKey(item, idx), item));
    incoming.forEach((item, idx) => {
      const key = getKey(item, idx);
      const prev = merged.get(key);
      if (prev && typeof prev === 'object' && typeof item === 'object') {
        merged.set(key, {
          ...prev,
          ...item,
          id: prev.id || item.id,
          passwordHash: item.passwordHash || prev.passwordHash,
          createdAt: prev.createdAt || item.createdAt,
        });
      } else {
        merged.set(key, item);
      }
    });
    return Array.from(merged.values());
  }
}
