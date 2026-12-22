/**
 * 상용 AAA SLG 클라이언트 아키텍처 P0 (§6.2 nslgLiteDb + cacheWeekVersion 웹 표준 구현):
 * - IndexedDB에 cacheVersion과 함께 마스터 데이터/월드 스냅샷을 저장
 * - 재접속 시 cacheVersion이 일치하면 네트워크 재요청 없이 즉시 로컬 복원
 * - SSR / 시크릿모드 / IndexedDB 비활성 환경에서도 예외 없이 안전하게 null 폴백
 */

const DB_NAME = "posmul_slg_client_v1";
const STORE_NAME = "versioned_entries";
const DB_VERSION = 1;

interface StoredCacheRecord<T> {
  readonly key: string;
  readonly cacheVersion: string;
  readonly savedAtMs: number;
  readonly payload: T;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readVersionedIdbCache<T>(
  key: string,
  expectedVersion: string,
  maxAgeMs = 7 * 24 * 60 * 60 * 1000
): Promise<T | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as StoredCacheRecord<T> | undefined;
        db.close();
        if (!rec || rec.cacheVersion !== expectedVersion) {
          resolve(null);
          return;
        }
        if (maxAgeMs > 0 && Date.now() - rec.savedAtMs > maxAgeMs) {
          resolve(null);
          return;
        }
        resolve(rec.payload);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeVersionedIdbCache<T>(
  key: string,
  cacheVersion: string,
  payload: T
): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: StoredCacheRecord<T> = {
        key,
        cacheVersion,
        savedAtMs: Date.now(),
        payload,
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
