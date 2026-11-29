import type { CharacterSpec } from '@playforge/render';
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
  /** 틀 캐릭터: 픽셀 대신 특징값을 저장 (어느 해상도에서든 다시 그린다). 이때 frames는 비어 있다 */
  spec?: CharacterSpec;
  /** 리깅한 캐릭터: `${동작}_${방향}` → 프레임들 (frames와 같은 형식) */
  anims?: Record<string, string[]>;
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';

/** 저장 가능한 에셋 크기 */
export const ASSET_SIZES = [8, 16, 24, 32, 48, 64, 96, 128, 192, 256];

/**
 * 픽셀 인덱스를 한 글자씩. 같은 색이 4칸 이상 이어지면 '색*길이.'로 줄인다
 * (예: 투명 300칸 → '0*8c.'). 256px 그림도 수 KB 정도로 저장된다.
 */
export function encodeFrame(px: Uint8Array): string {
  let s = '';
  for (let i = 0; i < px.length; ) {
    const v = px[i]!;
    if (v >= DIGITS.length) throw new Error('팔레트는 64색까지 저장할 수 있습니다');
    let run = 1;
    while (i + run < px.length && px[i + run] === v) run++;
    s += run >= 4 ? `${DIGITS[v]}*${run.toString(36)}.` : DIGITS[v]!.repeat(run);
    i += run;
  }
  return s;
}

export function decodeFrame(s: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const v = DIGITS.indexOf(s[i]!);
    if (v < 0) throw new Error('에셋 프레임 형식이 올바르지 않습니다');
    if (s[i + 1] === '*') {
      const end = s.indexOf('.', i + 2);
      const run = parseInt(s.slice(i + 2, end), 36);
      if (end < 0 || !Number.isFinite(run) || run < 1) throw new Error('에셋 프레임 형식이 올바르지 않습니다');
      for (let k = 0; k < run; k++) out.push(v);
      i = end;
    } else {
      out.push(v);
    }
  }
  return Uint8Array.from(out);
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
  if (!ASSET_SIZES.includes(a.size)) throw new Error('지원하지 않는 크기입니다');
  if (a.spec !== undefined) {
    if (typeof a.spec !== 'object' || a.spec === null) throw new Error('캐릭터 특징값이 올바르지 않습니다');
    return a;
  }
  if (!Array.isArray(a.frames) || !a.frames.length) throw new Error('프레임이 없습니다');
  for (const f of a.frames) {
    const px = decodeFrame(f);
    if (px.length !== a.size * a.size) throw new Error('프레임 크기가 맞지 않습니다');
    if (px.some((v) => v >= a.palette.length)) throw new Error('팔레트에 없는 색을 씁니다');
  }
  for (const fs of Object.values(a.anims ?? {})) {
    for (const f of fs) if (decodeFrame(f).length !== a.size * a.size) throw new Error('동작 프레임 크기가 맞지 않습니다');
  }
  return a;
}
