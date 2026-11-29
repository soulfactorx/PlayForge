/**
 * 돈이 드는 AI 결과를 이 브라우저(IndexedDB)에 저장해, 같은 그림으로 다시 부르지 않게 한다.
 * - works: 참고 그림 + AI가 그린 4방향 그림 + 방향별 관절 (작업 단위)
 * - answers: Claude의 답 (특징 읽기, 관절 찾기) — 같은 모델·같은 그림이면 다시 묻지 않는다
 */
import type { RGBAImage } from '@playforge/pixelizer';

const DB = 'playforge';
const VERSION = 1;

/** 그림 지문: 크기 + 픽셀 FNV-1a (같은 그림이면 같은 값) */
export function imageHash(img: RGBAImage): string {
  let h = 0x811c9dc5;
  const d = img.data;
  const step = Math.max(1, Math.floor(d.length / 4 / 200000)) * 4;
  for (let i = 0; i < d.length; i += step) {
    h = Math.imul(h ^ d[i]!, 16777619);
    h = Math.imul(h ^ d[i + 1]!, 16777619);
    h = Math.imul(h ^ d[i + 2]!, 16777619);
    h = Math.imul(h ^ d[i + 3]!, 16777619);
  }
  return `${img.width}x${img.height}-${(h >>> 0).toString(16)}`;
}

export interface SavedWork {
  id: string;
  created: number;
  name: string;
  /** 참고 그림 지문과 그림 (PNG data URL) */
  sourceHash: string;
  sourceUrl: string;
  /** AI가 그린 (또는 올린) 4방향 그림 */
  sheetUrl: string;
  model: string;
  cost: number;
  /** 방향별 관절, 도트 크기에 대한 비율 (0~1) */
  keypoints?: Record<string, Record<string, [number, number]>>;
}

interface Answer {
  id: string;
  created: number;
  value: unknown;
}

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB 없음'));
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('works')) db.createObjectStore('works', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('answers')) db.createObjectStore('answers', { keyPath: 'id' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  dbp.catch(() => {
    dbp = null;
  });
  return dbp;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function store(name: 'works' | 'answers', mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return (await open()).transaction(name, mode).objectStore(name);
}

/** 저장 실패는 조용히 넘긴다 (저장 못 하는 브라우저에서도 기능은 동작) */
async function safe<T>(f: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await f();
  } catch {
    return fallback;
  }
}

export const listWorks = (): Promise<SavedWork[]> =>
  safe(async () => {
    const all = await req((await store('works', 'readonly')).getAll() as IDBRequest<SavedWork[]>);
    return all.sort((a, b) => b.created - a.created);
  }, []);

export const putWork = (w: SavedWork): Promise<boolean> =>
  safe(async () => {
    await req((await store('works', 'readwrite')).put(w));
    return true;
  }, false);

export const deleteWork = (id: string): Promise<boolean> =>
  safe(async () => {
    await req((await store('works', 'readwrite')).delete(id));
    return true;
  }, false);

export const getAnswer = <T>(id: string): Promise<T | undefined> =>
  safe(async () => ((await req((await store('answers', 'readonly')).get(id))) as Answer | undefined)?.value as T | undefined, undefined);

export const putAnswer = (id: string, value: unknown): Promise<boolean> =>
  safe(async () => {
    await req((await store('answers', 'readwrite')).put({ id, created: Date.now(), value } satisfies Answer));
    return true;
  }, false);

export function answerId(kind: 'features' | 'keypoints', model: string, img: RGBAImage): string {
  return `${kind}:${model}:${imageHash(img)}`;
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
