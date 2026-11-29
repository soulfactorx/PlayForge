/** 무작위 조합: 꼬리표 필터와 잠근 자리를 지키며 캐릭터를 찍어 낸다 */
import { listParts } from './registry.js';
import { SLOTS, type Recipe, type Slot } from './types.js';

export const SKINS = ['#f7d7b5', '#f2c79a', '#e0a878', '#b9784f', '#8a5636', '#d8f0e0', '#c9b8f0'];
export const HAIRS = ['#2a2233', '#6b4a32', '#a8774b', '#f2d45c', '#e8e0f0', '#c8403c', '#3e6ec8', '#8a4ab0', '#62a84e', '#f08ca0', '#e8903a', '#9a98a6'];
export const EYES = ['#2a2233', '#3e6ec8', '#62a84e', '#8a4ab0', '#c8403c', '#a8774b'];
export const CLOTH = ['#3e6ec8', '#c8403c', '#62a84e', '#8a4ab0', '#e8903a', '#55536a', '#f4f0e8', '#2f6b3a', '#a8774b', '#86bce8', '#2a2233', '#f08ca0', '#f2d45c', '#9a98a6'];

/** 자리마다 '없음'이 나올 확률 (필수 자리는 0) */
export const EMPTY_CHANCE: Record<Slot, number> = {
  body: 0, eyes: 0, mouth: 0, hair: 0.04, top: 0, bottom: 0.05, shoes: 0.05,
  brows: 0.1, nose: 0.5, cheek: 0.6, beard: 0.85, face: 0.85, ears: 0.8, hat: 0.5,
  hands: 0.8, neck: 0.75, back: 0.7, tail: 0.85, weapon: 0.45, offhand: 0.75,
};

export interface RandomOptions {
  /** 이 꼬리표 중 하나라도 가진 파츠만 (비우면 전부). '기본' 파츠는 언제나 허용 */
  tags?: string[];
  /** 고정할 자리와 값 (null = 없음으로 고정) */
  locked?: Partial<Record<Slot, string | null>>;
  /** 피부·머리·눈 색을 이 값으로 고정 */
  keepColors?: Partial<Recipe['colors']>;
  /** 옷 색을 바꾸지 않음 */
  keepSlotColors?: boolean;
}

export function rng(seed: number): () => number {
  let st = seed >>> 0 || 1;
  return () => {
    st = (st + 0x6d2b79f5) >>> 0;
    let t = st;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRecipe(seed: number, opts: RandomOptions = {}, base?: Recipe): Recipe {
  const rnd = rng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const tags = opts.tags?.filter(Boolean) ?? [];
  const parts: Recipe['parts'] = {};
  const slotColors: NonNullable<Recipe['colors']['slots']> = {};
  for (const slot of SLOTS) {
    if (opts.locked && slot in opts.locked) {
      parts[slot] = opts.locked[slot] ?? null;
      if (base?.colors.slots?.[slot]) slotColors[slot] = base.colors.slots[slot];
      continue;
    }
    if (slot === 'body') {
      parts.body = 'body.base';
      continue;
    }
    const all = listParts(slot);
    const fit = tags.length ? all.filter((p) => p.tags.some((t) => tags.includes(t) || t === '기본')) : all;
    // 필터에 맞는 게 있으면 더 자주 나오게, 없으면 선택 자리는 비운다
    const pool = fit.length ? fit : EMPTY_CHANCE[slot] === 0 ? all : [];
    const empty = fit.length && tags.length ? EMPTY_CHANCE[slot] * 0.5 : EMPTY_CHANCE[slot];
    parts[slot] = pool.length && rnd() >= empty ? pick(pool).id : null;
    if (!opts.keepSlotColors && parts[slot]) {
      slotColors[slot] = { p: pick(CLOTH), q: pick(CLOTH), a: pick(['#f2d45c', '#f4f0e8', '#c8403c', '#2a2233', '#86bce8', '#62a84e']) };
    } else if (base?.colors.slots?.[slot]) slotColors[slot] = base.colors.slots[slot];
  }
  const hair = opts.keepColors?.hair ?? pick(HAIRS);
  return {
    parts,
    colors: {
      skin: opts.keepColors?.skin ?? pick(SKINS),
      hair,
      eye: opts.keepColors?.eye ?? pick(EYES),
      slots: slotColors,
    },
  };
}
