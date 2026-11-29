/**
 * 기준 몸체의 관절과 앞뒤 순서 (32px, 2.5등신 고정).
 * 모든 파츠는 이 좌표에 맞춰 그리므로 어떤 조합이든 몸에 맞는다.
 */
import type { Seg, View } from './types.js';

export const SIZE = 32;
export type P2 = [number, number];

export interface ViewRig {
  /** 몸통이 기울 때의 중심 (골반) */
  hip: P2;
  neck: P2;
  shoulderMain: P2;
  shoulderOff: P2;
  handMain: P2;
  handOff: P2;
  legMain: P2;
  legOff: P2;
  tail: P2;
  /** 부위별 앞뒤 (클수록 앞) */
  z: Record<Seg, number>;
}

export const RIG: Record<View, ViewRig> = {
  // 앞모습: 무기는 화면 오른쪽 손 (main), 방패·책은 왼쪽 손 (off)
  down: {
    hip: [15.5, 24.5], neck: [15.5, 17.5],
    shoulderMain: [21.3, 18.5], shoulderOff: [9.7, 18.5],
    handMain: [21.6, 24], handOff: [9.6, 24],
    legMain: [18.5, 25], legOff: [13.5, 25], tail: [19, 25],
    z: { torsoBack: 10, tail: 12, headBack: 14, legOff: 20, legMain: 21, torso: 30, armOff: 40, offhand: 42, head: 50, weapon: 55, armMain: 56 },
  },
  // 뒷모습: 무기는 화면 왼쪽 손, 몸 앞에 들고 있어 가장 뒤에 그린다. 망토·날개·꼬리는 맨 앞
  up: {
    hip: [15.5, 24.5], neck: [15.5, 17.5],
    shoulderMain: [9.7, 18.5], shoulderOff: [21.3, 18.5],
    handMain: [9.6, 24], handOff: [21.6, 24],
    legMain: [13.5, 25], legOff: [18.5, 25], tail: [15, 25],
    z: { weapon: 5, legOff: 20, legMain: 21, torso: 30, armMain: 40, armOff: 41, offhand: 42, headBack: 45, head: 50, torsoBack: 60, tail: 62 },
  },
  // 옆모습 (왼쪽을 봄): 먼 팔은 몸 뒤, 가까운 팔과 무기는 앞
  side: {
    hip: [15.5, 24.5], neck: [15, 17.5],
    shoulderMain: [15.3, 18.5], shoulderOff: [17, 18.5],
    handMain: [14.6, 23.5], handOff: [17.2, 23.5],
    legMain: [14.5, 25], legOff: [15.5, 25], tail: [20, 25],
    z: { torsoBack: 10, tail: 12, headBack: 14, armOff: 16, legOff: 20, legMain: 21, torso: 30, weapon: 45, head: 50, armMain: 56, offhand: 57 },
  },
};

/** 자리별 앞뒤 (같은 부위 안에서) */
export const SLOT_Z: Record<string, number> = {
  body: 0, bottom: 1, shoes: 2, top: 3, hands: 4, neck: 5,
  eyes: 1, brows: 2, nose: 1, mouth: 1, cheek: 1, beard: 2, hair: 4, face: 6, ears: 5, hat: 8,
  back: 0, tail: 0, weapon: 0, offhand: 0,
};

/** 2x3 아핀 행렬 [a, b, c, d, e, f]: (x, y) → (a·x + c·y + e, b·x + d·y + f) */
export type Mat = [number, number, number, number, number, number];
export const ID: Mat = [1, 0, 0, 1, 0, 0];

export function mul(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
/** 화면 기준 시계 방향 (도) */
export function rotate(deg: number): Mat {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, s, -s, c, 0, 0];
}
export const rotateAbout = (deg: number, [px, py]: P2): Mat =>
  deg === 0 ? ID : mul(translate(px, py), mul(rotate(deg), translate(-px, -py)));
export const apply = (m: Mat, [x, y]: P2): P2 => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invert(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
