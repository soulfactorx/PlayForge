/** 파츠 보관소: 기본 라이브러리 + 사용자가 만든 파츠 */
import type { Part, Slot } from './types.js';

const parts = new Map<string, Part>();
let version = 0;

export function registerParts(list: Part[]): void {
  for (const p of list) parts.set(p.id, p);
  version++;
}

export function unregisterPart(id: string): void {
  if (parts.delete(id)) version++;
}

export function getPart(id: string): Part | undefined {
  return parts.get(id);
}

export function listParts(slot?: Slot): Part[] {
  const all = [...parts.values()];
  return slot ? all.filter((p) => p.slot === slot) : all;
}

/** 파츠가 바뀔 때마다 오른다 (스프라이트 다시 만들기 판단용) */
export function partsVersion(): number {
  return version;
}

/** 모든 파츠의 꼬리표 (필터 목록) */
export function allTags(slot?: Slot): string[] {
  const s = new Set<string>();
  for (const p of listParts(slot)) for (const t of p.tags) s.add(t);
  return [...s].sort((a, b) => a.localeCompare(b, 'ko'));
}
