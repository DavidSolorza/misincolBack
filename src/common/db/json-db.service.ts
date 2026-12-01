import { Injectable, Logger, Optional } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PostgresDbService } from './postgres-db.service';

@Injectable()
export class JsonDbService {
  private readonly logger = new Logger(JsonDbService.name);
  private readonly dataDir = path.resolve(process.cwd(), 'data');

  constructor(@Optional() private readonly pgDb?: PostgresDbService) {
    this.ensureDataDir();
  }

  private ensureDataDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  getFilePath(collection: string): string {
    return path.join(this.dataDir, `${collection}.json`);
  }

  async read<T>(collection: string, defaultData: T[] = []): Promise<T[]> {
    if (this.pgDb && (await this.pgDb.ensureConnected())) {
      const fromSql = await this.pgDb.readPayload<T[]>(collection);
      if (Array.isArray(fromSql)) {
        return fromSql;
      }
    }

    const filePath = this.getFilePath(collection);
    try {
      if (!fs.existsSync(filePath)) {
        await this.write(collection, defaultData);
        return defaultData;
      }
      const raw = await fs.promises.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      const data = Array.isArray(parsed) ? parsed : defaultData;
      if (this.pgDb && (await this.pgDb.ensureConnected())) {
        await this.pgDb.writePayload(collection, data);
      }
      return data;
    } catch (err: any) {
      this.logger.warn(`Error leyendo colección '${collection}': ${err.message}. Usando datos base.`);
      return defaultData;
    }
  }

  async write<T>(collection: string, data: T[]): Promise<void> {
    this.ensureDataDir();
    const filePath = this.getFilePath(collection);
    let dataToWrite: any[] = data;

    // Fusión no destructiva en espejo JSON local para nunca perder registros existentes
    if (fs.existsSync(filePath)) {
      try {
        const raw = await fs.promises.readFile(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (data.length === 0) {
            this.logger.warn(`Bloqueado intento de vaciar archivo local '${collection}.json' (${parsed.length} registros protegidos).`);
            return;
          }
          dataToWrite = this.mergeNonDestructive(collection, parsed, data);
          if (JSON.stringify(dataToWrite) === JSON.stringify(parsed)) {
            return; // Sin modificaciones reales: no reescribir ni BD ni disco
          }
        }
      } catch {
        // Si el archivo local estaba corrupto, usar data entrante
      }
    }

    if (this.pgDb && (await this.pgDb.ensureConnected())) {
      await this.pgDb.writePayload(collection, dataToWrite);
    }

    const tempPath = `${filePath}.tmp`;
    const serialized = JSON.stringify(dataToWrite, null, 2);
    try {
      await fs.promises.writeFile(tempPath, serialized, 'utf-8');
      await fs.promises.rename(tempPath, filePath);
    } catch {
      await fs.promises.writeFile(filePath, serialized, 'utf-8');
    }
  }

  private mergeNonDestructive(collection: string, existing: any[], incoming: any[]): any[] {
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

  async readObject<T extends object>(collection: string, defaultData: T): Promise<T> {
    if (this.pgDb && (await this.pgDb.ensureConnected())) {
      const fromSql = await this.pgDb.readPayload<T>(collection);
      if (fromSql && typeof fromSql === 'object' && !Array.isArray(fromSql)) {
        return fromSql;
      }
    }

    const filePath = this.getFilePath(collection);
    try {
      if (!fs.existsSync(filePath)) {
        await this.writeObject(collection, defaultData);
        return defaultData;
      }
      const raw = await fs.promises.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      const obj = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : defaultData;
      if (this.pgDb && (await this.pgDb.ensureConnected())) {
        await this.pgDb.writePayload(collection, obj);
      }
      return obj;
    } catch (err: any) {
      this.logger.warn(`Error leyendo objeto '${collection}': ${err.message}. Usando datos base.`);
      return defaultData;
    }
  }

  async writeObject<T extends object>(collection: string, data: T): Promise<void> {
    this.ensureDataDir();
    if (this.pgDb && (await this.pgDb.ensureConnected())) {
      await this.pgDb.writePayload(collection, data);
    }
    const filePath = this.getFilePath(collection);
    const tempPath = `${filePath}.tmp`;
    const serialized = JSON.stringify(data, null, 2);
    try {
      await fs.promises.writeFile(tempPath, serialized, 'utf-8');
      await fs.promises.rename(tempPath, filePath);
    } catch {
      await fs.promises.writeFile(filePath, serialized, 'utf-8');
    }
  }

  async resetCollection<T>(collection: string, cleanData: T[]): Promise<T[]> {
    await this.write(collection, cleanData);
    this.logger.log(`Colección '${collection}' restablecida a su versión limpia oficial.`);
    return cleanData;
  }
}
