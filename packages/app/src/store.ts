/**
 * 이 브라우저에 저장하는 것들: 내가 만든 파츠, 내 프리셋, 내 캐릭터, 게임 속 인물 교체 규칙.
 */
import {
  PALETTE_PRESETS, assetRecipeFromJson, dollSprite, generatedSprite, partFromJson, partToJson, partsVersion, paletteVersion, recipeFromJson, registerParts,
  setCustomSprites, setGamePalette, setOutlineStyle, setSpriteOverrides, unregisterPart,
  type AssetRecipe, type OutlineStyle, type Part, type PartJson, type Preset, type Recipe,
} from '@playforge/render';

const PARTS = 'playforge.doll.parts';
const PRESETS = 'playforge.doll.presets';
const CHARS = 'playforge.characters';
const OVR = 'playforge.spriteOverrides';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ─── 내 파츠 ───────────────────────────────────────────────────────────

export function loadMyParts(): Part[] {
  return read<PartJson[]>(PARTS, []).flatMap((j) => {
    try {
      return [{ ...partFromJson(j), custom: true }];
    } catch {
      return [];
    }
  });
}

export function saveMyPart(p: Part): boolean {
  const list = read<PartJson[]>(PARTS, []).filter((j) => j.id !== p.id);
  list.push(partToJson(p));
  registerParts([{ ...p, custom: true }]);
  return write(PARTS, list);
}

export function deleteMyPart(id: string): void {
  write(PARTS, read<PartJson[]>(PARTS, []).filter((j) => j.id !== id));
  unregisterPart(id);
}

/** 가져온 세트의 파츠를 내 파츠에 더한다 */
export function importParts(parts: Part[]): boolean {
  let ok = true;
  for (const p of parts) ok = saveMyPart(p) && ok;
  return ok;
}

// ─── 내 프리셋 ─────────────────────────────────────────────────────────

export function loadMyPresets(): Preset[] {
  return read<Preset[]>(PRESETS, []).flatMap((p) => {
    try {
      return [{ id: String(p.id), name: String(p.name), tags: Array.isArray(p.tags) ? p.tags : [], recipe: recipeFromJson(p.recipe) }];
    } catch {
      return [];
    }
  });
}

export function saveMyPresets(list: Preset[]): boolean {
  return write(PRESETS, list);
}

// ─── 내 캐릭터 · 게임 교체 ─────────────────────────────────────────────

export interface SavedCharacter {
  key: string;
  name: string;
  recipe: Recipe;
}

export function loadCharacters(): SavedCharacter[] {
  return read<SavedCharacter[]>(CHARS, []).flatMap((c) => {
    try {
      return [{ key: String(c.key), name: String(c.name), recipe: recipeFromJson(c.recipe) }];
    } catch {
      return [];
    }
  });
}

export function saveCharacters(list: SavedCharacter[]): boolean {
  return write(CHARS, list);
}

export function loadOverrides(): Record<string, string> {
  return read<Record<string, string>>(OVR, {});
}

export function saveOverrides(map: Record<string, string>): void {
  write(OVR, map);
}

// ─── 내 타일·오브젝트 ──────────────────────────────────────────────────

const TILES = 'playforge.tiles';

export interface SavedTile {
  key: string;
  name: string;
  recipe: AssetRecipe;
}

export function loadTiles(): SavedTile[] {
  return read<SavedTile[]>(TILES, []).flatMap((t) => {
    try {
      return [{ key: String(t.key), name: String(t.name), recipe: assetRecipeFromJson(t.recipe) }];
    } catch {
      return [];
    }
  });
}

export function saveTiles(list: SavedTile[]): boolean {
  return write(TILES, list);
}

// ─── 장면 ─────────────────────────────────────────────────────────────

const SCENES = 'playforge.scenes';

export interface SceneItem {
  id: number;
  /** 스프라이트 이름, 'preset:이름'(캐릭터 프리셋), 'fx:이름'(효과) */
  key: string;
  x: number;
  y: number;
  anim: string;
  flip: boolean;
  hidden: boolean;
}
export interface SceneData {
  theme: string;
  seed: number;
  /** 숨긴 배경 층 */
  hidden: string[];
  items: SceneItem[];
  hero: number | null;
}

export function loadScenes(): { name: string; scene: SceneData }[] {
  return read<{ name: string; scene: SceneData }[]>(SCENES, []).filter((s) => s && typeof s.name === 'string' && Array.isArray(s.scene?.items) && Array.isArray(s.scene.hidden));
}
export function saveScenes(list: { name: string; scene: SceneData }[]): boolean {
  return write(SCENES, list);
}

/** 렌더러에 내 캐릭터·타일과 교체 규칙을 반영 */
export function applyAssets(chars: SavedCharacter[], tiles: SavedTile[], overrides: Record<string, string>): void {
  setCustomSprites({
    ...Object.fromEntries(chars.map((c) => [c.key, dollSprite(c.recipe)])),
    ...Object.fromEntries(tiles.map((t) => [t.key, generatedSprite(t.recipe)])),
  });
  const keys = new Set([...chars, ...tiles].map((c) => c.key));
  // 함께 든 꾸러미(pack/…, pet/…)는 나중에 불러와도 되도록 이름만 보고 허용
  setSpriteOverrides(Object.fromEntries(Object.entries(overrides).filter(([, v]) => keys.has(v) || /^(pack|pet)\//.test(v))));
}

export function applyCharacters(list: SavedCharacter[], overrides: Record<string, string>): void {
  applyAssets(list, loadTiles(), overrides);
}

/** 이름 → 스프라이트 이름 (영문·숫자·_), 겹치면 번호 */
export function characterKey(name: string, taken: string[]): string {
  const base = name.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'my_char';
  let k = base;
  for (let i = 2; taken.includes(k); i++) k = `${base}_${i}`;
  return k;
}

// ─── 그림 스타일 (게임 팔레트 · 외곽선) ────────────────────────────────

const STYLE = 'playforge.artStyle';

export interface ArtStyle {
  /** PALETTE_PRESETS의 id 또는 'custom' */
  palette: string;
  custom?: { name: string; colors: string[] };
  outline: OutlineStyle;
}

export function loadArtStyle(): ArtStyle {
  const s = read<Partial<ArtStyle>>(STYLE, {});
  return {
    palette: typeof s.palette === 'string' ? s.palette : 'free',
    ...(s.custom && Array.isArray(s.custom.colors) ? { custom: { name: String(s.custom.name ?? '내 팔레트'), colors: s.custom.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)) } } : {}),
    outline: s.outline === 'black' ? 'black' : 'selective',
  };
}

export function paletteColors(st: ArtStyle): string[] | null {
  if (st.palette === 'custom') return st.custom?.colors ?? null;
  return PALETTE_PRESETS.find((p) => p.id === st.palette)?.colors ?? null;
}

/** 스타일을 렌더러에 반영하고 저장 */
export function applyArtStyle(st: ArtStyle, save = true): void {
  setGamePalette(paletteColors(st));
  setOutlineStyle(st.outline);
  if (save) write(STYLE, st);
}

/** 파츠·팔레트가 바뀌면 오르는 값 (미리보기 다시 그리기) */
export function dollVersion(): number {
  return partsVersion() * 1000 + paletteVersion();
}

/** 앱 시작 시 한 번 */
export function initStore(): void {
  applyArtStyle(loadArtStyle(), false);
  registerParts(loadMyParts());
  applyCharacters(loadCharacters(), loadOverrides());
}

/** 게임에서 바꿀 수 있는 기본 인물 */
export const TILE_TARGETS = [
  ['grass', '풀밭'], ['grass2', '꽃 풀밭'], ['dirt', '흙'], ['road', '길'], ['water', '물'], ['field', '밭'], ['tree', '나무'], ['mountain', '산'],
  ['floor', '나무 바닥 (카페)'], ['stone', '돌바닥'], ['wall', '벽'], ['plant', '화분'],
] as const;

export const REPLACE_TARGETS = [
  ['hero', '주인공 (국가 운영)'], ['knight', '기사'], ['peasant', '농부'], ['merchant', '상인'], ['scholar', '학자'],
  ['lord', '영주'], ['king', '왕'], ['barista', '바리스타'], ['customer', '손님'], ['customer_b', '손님 2'],
] as const;
