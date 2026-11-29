/**
 * 파츠·조합을 JSON으로 저장하고 불러온다 (다른 게임·다른 사람과 세트로 주고받기).
 * 레이어 픽셀은 [값, 개수, 값, 개수 …] 런 길이 배열.
 */
import { CHANNELS, SEGS, SLOTS, VIEWS, type Layer, type Part, type Recipe, type Slot, type WeaponKind } from './types.js';

export interface PartJson {
  id: string;
  name: string;
  slot: Slot;
  tags: string[];
  colors?: Part['colors'];
  weapon?: WeaponKind;
  long?: boolean;
  layers: { view: Layer['view']; seg: Layer['seg']; dz: number; x: number; y: number; w: number; h: number; runs: number[] }[];
}

export interface DollSet {
  format: 'playforge-doll-set';
  version: 1;
  name?: string;
  parts: PartJson[];
  presets: { id: string; name: string; tags: string[]; recipe: Recipe }[];
}

const MAX_VALUE = CHANNELS.length * 5;

export function encodeRuns(px: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < px.length; ) {
    let n = 1;
    while (i + n < px.length && px[i + n] === px[i]) n++;
    out.push(px[i]!, n);
    i += n;
  }
  return out;
}

export function decodeRuns(runs: number[], size: number): Uint8Array {
  const px = new Uint8Array(size);
  let at = 0;
  for (let i = 0; i + 1 < runs.length; i += 2) {
    const v = runs[i]!;
    const n = runs[i + 1]!;
    if (!Number.isInteger(v) || v < 0 || v > MAX_VALUE || !Number.isInteger(n) || n < 1) throw new Error('잘못된 픽셀 데이터');
    px.fill(v, at, Math.min(size, at + n));
    at += n;
  }
  return px;
}

export function partToJson(p: Part): PartJson {
  return {
    id: p.id, name: p.name, slot: p.slot, tags: p.tags,
    ...(p.colors ? { colors: p.colors } : {}),
    ...(p.weapon ? { weapon: p.weapon } : {}),
    ...(p.long ? { long: true } : {}),
    layers: p.layers.map((l) => ({ view: l.view, seg: l.seg, dz: l.dz, x: l.x, y: l.y, w: l.w, h: l.h, runs: encodeRuns(l.px) })),
  };
}

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

export function partFromJson(raw: unknown): Part {
  const j = raw as PartJson;
  if (!j || typeof j.id !== 'string' || !j.id || typeof j.name !== 'string') throw new Error('파츠 이름·ID가 없습니다');
  if (!SLOTS.includes(j.slot)) throw new Error(`알 수 없는 자리: ${String(j.slot)}`);
  if (!Array.isArray(j.layers)) throw new Error('레이어가 없습니다');
  const layers: Layer[] = j.layers.map((l) => {
    if (!VIEWS.includes(l.view) || !SEGS.includes(l.seg)) throw new Error('잘못된 레이어 방향·부위');
    const w = Math.max(1, Math.min(64, Math.floor(l.w)));
    const h = Math.max(1, Math.min(64, Math.floor(l.h)));
    return { view: l.view, seg: l.seg, dz: Number(l.dz) || 0, x: Math.round(l.x), y: Math.round(l.y), w, h, px: decodeRuns(l.runs, w * h) };
  });
  const colors = j.colors ? Object.fromEntries(Object.entries(j.colors).filter(([k, v]) => ['p', 'q', 'a'].includes(k) && isHex(v))) : undefined;
  return {
    id: j.id, name: j.name, slot: j.slot, tags: Array.isArray(j.tags) ? j.tags.filter((t) => typeof t === 'string') : [],
    layers,
    ...(colors && Object.keys(colors).length ? { colors } : {}),
    ...(j.weapon ? { weapon: j.weapon } : {}),
    ...(j.long ? { long: true } : {}),
  };
}

export function recipeFromJson(raw: unknown): Recipe {
  const r = raw as Recipe;
  if (!r || typeof r !== 'object' || !r.parts || !r.colors) throw new Error('캐릭터 조합 형식이 아닙니다');
  const parts: Recipe['parts'] = {};
  for (const s of SLOTS) {
    const v = r.parts[s];
    if (v === null || typeof v === 'string') parts[s] = v;
  }
  const slots: NonNullable<Recipe['colors']['slots']> = {};
  for (const [s, c] of Object.entries(r.colors.slots ?? {})) {
    if (!SLOTS.includes(s as Slot) || !c) continue;
    slots[s as Slot] = Object.fromEntries(Object.entries(c).filter(([k, v]) => ['p', 'q', 'a'].includes(k) && isHex(v)));
  }
  return {
    parts,
    colors: {
      skin: isHex(r.colors.skin) ? r.colors.skin : '#f2c79a',
      hair: isHex(r.colors.hair) ? r.colors.hair : '#6b4a32',
      eye: isHex(r.colors.eye) ? r.colors.eye : '#2a2233',
      slots,
    },
  };
}

export function setFromJson(raw: unknown): { parts: Part[]; presets: DollSet['presets'] } {
  const s = raw as DollSet;
  if (!s || s.format !== 'playforge-doll-set') throw new Error('PlayForge 캐릭터 세트 파일이 아닙니다');
  return {
    parts: (s.parts ?? []).map((p) => ({ ...partFromJson(p), custom: true })),
    presets: (s.presets ?? []).map((p) => ({ id: String(p.id), name: String(p.name), tags: Array.isArray(p.tags) ? p.tags : [], recipe: recipeFromJson(p.recipe) })),
  };
}
