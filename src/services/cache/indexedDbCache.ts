import { CACHE_PRUNE_INTERVAL_MS, CACHE_TTL_MS } from '../../shared/constants';
import { logger } from '../../shared/logger';
import type { CachedTranslation, TranslationCache } from './types';

const DB_NAME = 'clicktranslate';
const DB_VERSION = 1;
const STORE_NAME = 'translations';
const EXPIRY_INDEX = 'expiresAt';

/**
 * IndexedDB-backed translation cache.
 *
 * The database lives in the extension's own origin (opened from the service
 * worker), so one cache is shared by every website. Every operation is
 * defensive: if IndexedDB is blocked or broken, the cache behaves like a
 * permanent miss instead of breaking translation.
 */
export class IndexedDbTranslationCache implements TranslationCache {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private lastPruneAt = 0;
  private readonly ttlMs: number;
  private readonly pruneIntervalMs: number;

  constructor(options: { ttlMs?: number; pruneIntervalMs?: number } = {}) {
    this.ttlMs = options.ttlMs ?? CACHE_TTL_MS;
    this.pruneIntervalMs = options.pruneIntervalMs ?? CACHE_PRUNE_INTERVAL_MS;
  }

  get ttlMsValue(): number {
    return this.ttlMs;
  }

  async get(key: string): Promise<CachedTranslation | null> {
    const record = await this.run<CachedTranslation>('readonly', (store) => store.get(key));
    if (!record || !isValidRecord(record)) return null;

    if (record.expiresAt <= Date.now()) {
      void this.delete(record.key);
      return null;
    }
    return record;
  }

  async set(entry: CachedTranslation): Promise<void> {
    const now = Date.now();
    const record: CachedTranslation = {
      ...entry,
      createdAt: entry.createdAt || now,
      expiresAt: now + this.ttlMs,
    };
    await this.run('readwrite', (store) => store.put(record));
  }

  async delete(key: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(key));
  }

  async prune(): Promise<number> {
    const now = Date.now();
    if (now - this.lastPruneAt < this.pruneIntervalMs) return 0;
    this.lastPruneAt = now;

    const db = await this.openDb();
    if (!db) return 0;

    return new Promise<number>((resolve) => {
      let removed = 0;
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        resolve(removed);
      };

      try {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const index = transaction.objectStore(STORE_NAME).index(EXPIRY_INDEX);
        const request = index.openCursor(IDBKeyRange.upperBound(now));

        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          cursor.delete();
          removed += 1;
          cursor.continue();
        };
        request.onerror = () => finish();
        transaction.oncomplete = finish;
        transaction.onerror = finish;
        transaction.onabort = finish;
      } catch (error) {
        logger.warn('Cache prune failed', error);
        finish();
      }
    });
  }

  /** Close the connection (used when the worker is torn down). */
  close(): void {
    void this.dbPromise?.then((db) => db?.close());
    this.dbPromise = null;
  }

  private async run<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | null> {
    const db = await this.openDb();
    if (!db) return null;

    return new Promise<T | null>((resolve) => {
      let value: T | undefined;
      let settled = false;
      const finish = (result: T | null): void => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      try {
        const transaction = db.transaction(STORE_NAME, mode);
        const request = operation(transaction.objectStore(STORE_NAME));

        request.onsuccess = () => {
          value = request.result;
        };
        request.onerror = () => {
          logger.warn('Cache request failed', request.error);
          finish(null);
        };
        transaction.oncomplete = () => finish(value ?? null);
        transaction.onerror = () => finish(null);
        transaction.onabort = () => finish(null);
      } catch (error) {
        logger.warn('Cache transaction failed', error);
        finish(null);
      }
    });
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }

      let settled = false;
      const finish = (db: IDBDatabase | null): void => {
        if (settled) {
          db?.close();
          return;
        }
        settled = true;
        resolve(db);
      };

      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        logger.warn('Could not open the translation cache', error);
        finish(null);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex(EXPIRY_INDEX, 'expiresAt');
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        db.onclose = () => {
          this.dbPromise = null;
        };
        finish(db);
      };

      request.onerror = () => {
        logger.warn('Translation cache is unavailable', request.error);
        finish(null);
      };

      request.onblocked = () => {
        logger.warn('Translation cache upgrade is blocked by another tab');
        finish(null);
      };
    });

    return this.dbPromise;
  }
}

function isValidRecord(value: unknown): value is CachedTranslation {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<CachedTranslation>;
  return (
    typeof record.key === 'string' &&
    typeof record.text === 'string' &&
    typeof record.translatedText === 'string' &&
    record.translatedText.length > 0 &&
    typeof record.expiresAt === 'number'
  );
}
