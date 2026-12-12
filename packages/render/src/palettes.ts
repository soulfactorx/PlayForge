/**
 * 게임 팔레트: 게임 전체가 쓰는 색 목록. 정하면 모든 그림(캐릭터·타일·효과)의 색을 이 목록 안의 색으로 맞춘다.
 * 따로 만든 그림들이 한 세계처럼 보이게 하는 장치다 (명암 단계는 밝기 순서를 지켜서 고른다).
 */
import { hexToRgb, ramp, rgbToOklab, type Ramp } from './color.js';

export interface PaletteDef {
  id: string;
  name: string;
  /** null = 제한 없음 */
  colors: string[] | null;
  note?: string;
}

/** 널리 쓰이는 팔레트 (Lospec에 공개된 것들) */
export const PALETTE_PRESETS: PaletteDef[] = [
  { id: 'free', name: '제한 없음 (자유 색)', colors: null },
  {
    id: 'playforge', name: 'PlayForge 16', note: '기본 타일과 같은 16색',
    colors: ['#1b1a24', '#f4f0e8', '#9a98a6', '#55536a', '#6b4a32', '#a8774b', '#f2c79a', '#c8403c', '#e8903a', '#f2d45c', '#62a84e', '#2f6b3a', '#3e6ec8', '#86bce8', '#8a4ab0'],
  },
  {
    id: 'pico8', name: 'PICO-8 (16색)', note: '선명한 레트로',
    colors: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'],
  },
  {
    id: 'sweetie16', name: 'Sweetie 16', note: '부드러운 16색',
    colors: ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57'],
  },
  {
    id: 'endesga32', name: 'Endesga 32', note: '판타지에 많이 쓰는 32색',
    colors: [
      '#be4a2f', '#d77643', '#ead4aa', '#e4a672', '#b86f50', '#733e39', '#3e2731', '#a22633', '#e43b44', '#f77622', '#feae34',
      '#fee761', '#63c74d', '#3e8948', '#265c42', '#193c3e', '#124e89', '#0099db', '#2ce8f5', '#ffffff', '#c0cbdc', '#8b9bb4',
      '#5a6988', '#3a4466', '#262b44', '#181425', '#ff0044', '#68386c', '#b55088', '#f6757a', '#e8b796', '#c28569',
    ],
  },
];

type Lab = [number, number, number];
const labOf = (hex: string): Lab => rgbToOklab(hexToRgb(hex)) as Lab;
const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

let current: { hex: string[]; lab: Lab[] } | null = null;
let version = 0;
const snapCache = new Map<string, string>();
const rampCache = new Map<string, Ramp>();

/** 게임 팔레트를 정한다 (null이면 제한 없음) */
export function setGamePalette(colors: string[] | null): void {
  const clean = colors?.map((c) => c.toLowerCase()).filter((c) => /^#[0-9a-f]{6}$/.test(c)) ?? null;
  current = clean && clean.length >= 2 ? { hex: clean, lab: clean.map(labOf) } : null;
  snapCache.clear();
  rampCache.clear();
  version++;
}

export function gamePalette(): string[] | null {
  return current ? [...current.hex] : null;
}

/** 팔레트가 바뀔 때마다 오른다 */
export function paletteVersion(): number {
  return version;
}

function nearestWhere(target: Lab, ok: (l: Lab) => boolean): string | null {
  if (!current) return null;
  let best = -1;
  let bd = Infinity;
  current.lab.forEach((l, i) => {
    if (!ok(l)) return;
    const d = d2(l, target);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best < 0 ? null : current.hex[best]!;
}

/** 색 하나를 게임 팔레트의 가장 가까운 색으로 (팔레트가 없으면 그대로) */
export function snapColor(hex: string): string {
  if (!current) return hex;
  let v = snapCache.get(hex);
  if (!v) {
    v = nearestWhere(labOf(hex), () => true) ?? hex;
    snapCache.set(hex, v);
  }
  return v;
}

/**
 * 명암 단계 (어둡게·그늘·기본·밝게). 팔레트가 있으면 각 단계를 팔레트 색으로 고르되
 * 밝기 순서가 뒤집히지 않게 한다 (그늘은 기본보다 어둡고, 밝게는 기본보다 밝게).
 */
export function paletteRamp(hex: string): Ramp {
  const ideal = ramp(hex);
  if (!current) return ideal;
  let r = rampCache.get(hex);
  if (r) return r;
  const base = snapColor(ideal.base);
  const L = labOf(base)[0];
  const light = nearestWhere(labOf(ideal.light), (l) => l[0] > L + 0.02) ?? base;
  const shade = nearestWhere(labOf(ideal.shade), (l) => l[0] < L - 0.02) ?? base;
  const Ls = labOf(shade)[0];
  const dark = nearestWhere(labOf(ideal.dark), (l) => l[0] < Ls - 0.02) ?? shade;
  r = { dark, shade, base, light };
  rampCache.set(hex, r);
  return r;
}

/** Lospec .hex 파일·글에서 색 목록 읽기 (#rrggbb 또는 rrggbb, 줄마다·쉼표로) */
export function parsePaletteText(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/#?\b([0-9a-fA-F]{6})\b/g)) {
    const c = `#${m[1]!.toLowerCase()}`;
    if (!out.includes(c)) out.push(c);
  }
  return out.slice(0, 256);
}

// ─── 외곽선 방식 ───────────────────────────────────────────────────────

/** black: 모두 검은 선. selective: 빛 받는 쪽(왼쪽 위)은 옆 색의 어두운 색, 그늘 쪽은 검정에 가깝게 */
export type OutlineStyle = 'black' | 'selective';
let outline: OutlineStyle = 'selective';

export function setOutlineStyle(s: OutlineStyle): void {
  if (s === outline) return;
  outline = s;
  version++;
}

export function outlineStyle(): OutlineStyle {
  return outline;
}
