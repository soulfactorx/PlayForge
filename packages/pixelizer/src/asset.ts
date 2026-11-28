import type { AssetKind } from './pixelize.js';

/** 저장·공유용 도트 에셋 (JSON 한 덩어리) */
export interface PixelAsset {
  format: 'playforge-asset';
  version: 1;
  /** 룰팩에서 sprite 이름으로 쓰는 키 (my_로 시작) */
  key: string;
  name: string;
  kind: AssetKind;
  size: number;
  /** 0번은 투명(null) */
  palette: (string | null)[];
  /** 프레임마다 픽셀 인덱스를 한 글자씩 */
  frames: string[];
  frameMs: number;
  /** 같은 타일셋에서 나온 에셋끼리 묶는 이름 */
  group?: string;
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';

export function encodeFrame(px: Uint8Array): string {
  let s = '';
  for (const v of px) {
    if (v >= DIGITS.length) throw new Error('팔레트는 64색까지 저장할 수 있습니다');
    s += DIGITS[v];
  }
  return s;
}

export function decodeFrame(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const v = DIGITS.indexOf(s[i]!);
    if (v < 0) throw new Error('에셋 프레임 형식이 올바르지 않습니다');
    out[i] = v;
  }
  return out;
}

/**
 * 이름을 sprite 키로: 영문·숫자·_만 남기고 my_ 접두어.
 * 한글처럼 영문이 없는 이름이면 종류 이름을 쓴다 (my_character, my_character_2 …)
 */
export function assetKey(name: string, taken: Iterable<string> = [], fallback = 'asset'): string {
  const base = 'my_' + (name.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || fallback);
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

/** 외부에서 받은 JSON이 에셋 형식인지 검사 */
export function parseAsset(json: unknown): PixelAsset {
  const a = json as PixelAsset;
  if (!a || a.format !== 'playforge-asset' || a.version !== 1) throw new Error('PlayForge 에셋 형식이 아닙니다');
  if (!/^my_[a-z0-9_]+$/.test(a.key)) throw new Error('에셋 키는 my_ 로 시작하는 영문·숫자여야 합니다');
  if (![8, 16, 24, 32, 48, 64].includes(a.size)) throw new Error('지원하지 않는 크기입니다');
  if (!Array.isArray(a.frames) || !a.frames.length) throw new Error('프레임이 없습니다');
  for (const f of a.frames) {
    const px = decodeFrame(f);
    if (px.length !== a.size * a.size) throw new Error('프레임 크기가 맞지 않습니다');
    if (px.some((v) => v >= a.palette.length)) throw new Error('팔레트에 없는 색을 씁니다');
  }
  return a;
}
