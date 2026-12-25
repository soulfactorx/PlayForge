/**
 * 타일·오브젝트 조합기: 바탕 재질 + 색 + 장식 + 테두리를 골라 타일을 찍어 낸다.
 *
 * - 재질은 이음새 없이 이어지는 무늬(칸 크기로 감기는 잡음·보로노이)를 높이로 보고 왼쪽 위 빛으로 칠한다.
 *   명암 사이는 두 색이 만나는 좁은 띠에만 점묘를 찍는다 (codixel, MIT).
 * - 테두리를 켜면 이웃에 따라 모양이 바뀌는 16종 이음 타일을 함께 만든다 (어느 쪽이 같은 타일인지 4비트).
 * - 나무·덤불·바위·보석은 codixel의 그리기 함수를 쓴다.
 */
import P, { type PBuf, type RGB } from 'codixel';
import { hexToRgb } from './color.js';
import type { Frame, SpriteDef } from './sprites.js';

export type MaterialId =
  | 'grass' | 'dirt' | 'sand' | 'snow' | 'cobble' | 'gravel' | 'slab' | 'brick' | 'plank' | 'water' | 'lava' | 'ice' | 'moss' | 'carpet' | 'marble';
export type DetailId = 'none' | 'flower' | 'tuft' | 'pebble' | 'leaf' | 'crack' | 'mushroom' | 'gold' | 'puddle' | 'bone';
export type ObjectId = 'tree' | 'oldtree' | 'conifer' | 'bush' | 'rock' | 'gem' | 'grasstuft';
export type EdgeId = 'none' | 'soft' | 'cliff';

interface Kind {
  name: string;
  tags: string[];
  /** 기본 색 */
  color: string;
}

export const MATERIALS: Record<MaterialId, Kind> = {
  grass: { name: '풀밭', tags: ['자연', '야외'], color: '#5fa84a' },
  dirt: { name: '흙', tags: ['자연', '야외', '길'], color: '#a0713f' },
  sand: { name: '모래', tags: ['자연', '야외', '사막', '길'], color: '#e2c37c' },
  snow: { name: '눈', tags: ['자연', '야외', '겨울'], color: '#dfeaf5' },
  cobble: { name: '조약돌 바닥', tags: ['돌', '길', '던전', '마을'], color: '#8d8f9c' },
  gravel: { name: '자갈', tags: ['돌', '길', '야외'], color: '#9a9184' },
  slab: { name: '석판', tags: ['돌', '실내', '던전'], color: '#8a93a6' },
  brick: { name: '벽돌', tags: ['돌', '벽', '마을'], color: '#b0553f' },
  plank: { name: '나무 바닥', tags: ['나무', '실내', '마을'], color: '#a8713e' },
  water: { name: '물', tags: ['물', '움직임', '자연'], color: '#3f8fd0' },
  lava: { name: '용암', tags: ['불', '움직임', '던전'], color: '#e8561c' },
  ice: { name: '얼음', tags: ['겨울', '던전'], color: '#9fd4ee' },
  moss: { name: '이끼 돌', tags: ['돌', '던전', '자연'], color: '#7d8876' },
  carpet: { name: '융단', tags: ['실내', '왕궁'], color: '#a8324a' },
  marble: { name: '대리석', tags: ['돌', '실내', '왕궁'], color: '#dcd8d2' },
};

export const DETAILS: Record<DetailId, { name: string; color: string }> = {
  none: { name: '없음', color: '#ffffff' },
  flower: { name: '꽃', color: '#f2d45c' },
  tuft: { name: '풀포기', color: '#4c9a3e' },
  pebble: { name: '조약돌', color: '#a8a6b0' },
  leaf: { name: '낙엽', color: '#d8782c' },
  crack: { name: '금', color: '#3a3140' },
  mushroom: { name: '버섯', color: '#d84a3c' },
  gold: { name: '금 조각', color: '#ffd24a' },
  puddle: { name: '물웅덩이', color: '#5aa4d8' },
  bone: { name: '뼛조각', color: '#e8e0cc' },
};

export const OBJECTS: Record<ObjectId, Kind> = {
  tree: { name: '둥근 나무', tags: ['자연', '나무', '야외'], color: '#4f9a3c' },
  oldtree: { name: '가지 나무', tags: ['자연', '나무', '야외'], color: '#5aa048' },
  conifer: { name: '침엽수', tags: ['자연', '나무', '겨울', '야외'], color: '#2f7a52' },
  bush: { name: '덤불', tags: ['자연', '야외', '마을'], color: '#5fae44' },
  rock: { name: '바위', tags: ['돌', '자연', '던전', '야외'], color: '#8f90a0' },
  gem: { name: '보석', tags: ['보물', '던전', '움직임'], color: '#d8304c' },
  grasstuft: { name: '풀숲', tags: ['자연', '야외', '움직임'], color: '#6ab84c' },
};

export interface TileRecipe {
  kind: 'tile';
  material: MaterialId;
  color: string;
  detail: DetailId;
  detailColor: string;
  /** 장식 개수 0~8 */
  density: number;
  /** 무늬 크기 0.5~2 */
  scale: number;
  edge: EdgeId;
  seed: number;
}
export interface ObjectRecipe {
  kind: 'object';
  object: ObjectId;
  color: string;
  /** 줄기·흙 색 */
  color2: string;
  /** 크기 0.6~1 */
  scale: number;
  seed: number;
}
export type AssetRecipe = TileRecipe | ObjectRecipe;

/** 한 변의 도트 수 (캐릭터와 같은 밀도) */
export const GEN_SIZE = 32;
const S = GEN_SIZE;

export interface Generated {
  palette: (string | null)[];
  frames: Frame[];
  frameMs: number;
  /** 이웃 4비트(위 1, 오른쪽 2, 아래 4, 왼쪽 8 = 같은 타일)별 그림. 바깥은 투명 */
  auto?: Frame[];
}

// ─── 감기는 무늬 ──────────────────────────────────────────────────────

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** 칸 수 c마다 감기는 부드러운 잡음 (x, y는 0..c) */
function wnoise(x: number, y: number, c: number, s: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => P.hash(mod(a, c), mod(b, c), s);
  const a = h(ix, iy) + (h(ix + 1, iy) - h(ix, iy)) * u;
  const b = h(ix, iy + 1) + (h(ix + 1, iy + 1) - h(ix, iy + 1)) * u;
  return a + (b - a) * v;
}
function wfbm(x: number, y: number, c: number, s: number, oct = 3): number {
  let v = 0;
  let amp = 1;
  let sum = 0;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += wnoise((x / S) * c * f, (y / S) * c * f, c * f, s + i * 17) * amp;
    sum += amp;
    amp *= 0.5;
    f *= 2;
  }
  return v / sum;
}
/** 감기는 보로노이: 가장 가까운 점까지 거리, 경계까지 거리, 칸 번호 */
function wvoronoi(x: number, y: number, c: number, s: number, t = 0): { f1: number; edge: number; id: number } {
  const px = (x / S) * c;
  const py = (y / S) * c;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  let f1 = 9;
  let f2 = 9;
  let id = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = mod(ix + dx, c);
    const gy = mod(iy + dy, c);
    const wob = t ? 0.18 : 0;
    const a = P.hash(gx, gy, s + 5) * Math.PI * 2;
    const qx = ix + dx + 0.15 + 0.7 * P.hash(gx, gy, s) + Math.cos(a + t) * wob;
    const qy = iy + dy + 0.15 + 0.7 * P.hash(gx, gy, s + 1) + Math.sin(a + t) * wob;
    const d = Math.hypot(px - qx, py - qy);
    if (d < f1) {
      f2 = f1;
      f1 = d;
      id = gy * c + gx;
    } else if (d < f2) f2 = d;
  }
  return { f1, edge: f2 - f1, id };
}

/** 색 하나 → 어두운 색부터 밝은 색까지 n단계 (그늘은 푸른 쪽, 밝은 쪽은 노란 쪽) */
export function colorRamp(hex: string, n: number, span = 0.2): RGB[] {
  const [h, s, l] = P.toHsl(hexToRgb(hex) as RGB);
  return P.hueRamp(n, { hue: h, sat: s, shift: s < 0.12 ? 12 : 26, satDrop: 0.15, light: [Math.max(0.05, l - span), Math.min(0.97, l + span * 0.75)] }).map((c) => P.unpack(c));
}

// ─── 재질 ─────────────────────────────────────────────────────────────

/** 재질의 밝기 0~1 (t: 0~2π, 움직이는 재질만) */
function shade(r: TileRecipe, x: number, y: number, t: number): number {
  const s = r.seed;
  const k = (n: number) => Math.max(2, Math.round(n / r.scale));
  /** 높이 → 왼쪽 위 빛 */
  const relief = (h: (x: number, y: number) => number, amount: number) => (h(x - 1, y) - h(x + 1, y) + h(x, y - 1) - h(x, y + 1)) * -amount;
  switch (r.material) {
    case 'grass': {
      const blade = P.hash(mod(x, S), Math.floor(mod(y, S) / 2) + x * 3, s) < 0.12 ? (y % 2 ? -0.28 : 0.3) : 0;
      return 0.5 + (wfbm(x, y, k(4), s) - 0.5) * 0.7 + blade;
    }
    case 'dirt':
      return 0.5 + (wfbm(x, y, k(5), s) - 0.5) * 0.9 + (P.hash(mod(x, S), mod(y, S), s) < 0.05 ? -0.25 : 0);
    case 'sand': {
      const bend = (wfbm(x, y, k(3), s) - 0.5) * 7;
      return 0.6 + Math.sin(((y + bend) / S) * Math.PI * 2 * k(4)) * 0.17 + (wfbm(x, y, k(6), s + 9) - 0.5) * 0.35;
    }
    case 'snow':
      return 0.72 + relief((a, b) => wfbm(a, b, k(3), s, 2), 1.4) + (P.hash(mod(x, S), mod(y, S), s) < 0.012 ? 0.4 : 0);
    case 'cobble':
    case 'gravel':
    case 'moss': {
      const c = r.material === 'gravel' ? k(8) : k(4);
      const v = wvoronoi(x, y, c, s);
      if (v.edge < (r.material === 'gravel' ? 0.16 : 0.1)) return 0.02;
      const lit = relief((a, b) => {
        const q = wvoronoi(a, b, c, s);
        return Math.min(0.35, q.edge);
      }, -0.75);
      return 0.5 + (P.hash(v.id, 0, s + 3) - 0.5) * 0.28 + lit + (wfbm(x, y, 8, s + 4) - 0.5) * 0.2;
    }
    case 'slab':
    case 'marble': {
      const n = Math.max(1, Math.round(2 / r.scale));
      const c = S / n;
      const row = Math.floor(mod(y, S) / c);
      const xx = mod(x + (r.material === 'slab' && row % 2 ? c / 2 : 0), S);
      const cx = mod(xx, c);
      const cy = mod(y, c);
      if (cx < 1 || cy < 1) return 0.05;
      const bevel = cx < 2 || cy < 2 ? 0.25 : cx >= c - 1 || cy >= c - 1 ? -0.2 : 0;
      const vein = r.material === 'marble' ? -Math.max(0, 0.09 - Math.abs(wfbm(x, y, 3, s) - 0.5)) * 4 : (wfbm(x, y, 8, s) - 0.5) * 0.3;
      return 0.55 + bevel + vein + (P.hash(Math.floor(xx / c), row, s) - 0.5) * 0.14;
    }
    case 'brick': {
      const bh = S / Math.max(2, Math.round(4 / r.scale));
      const bw = bh * 2;
      const row = Math.floor(mod(y, S) / bh);
      const xx = mod(x + (row % 2 ? bw / 2 : 0), S);
      const cx = mod(xx, bw);
      const cy = mod(y, bh);
      if (cx < 1 || cy < 1) return 0.04;
      const bevel = cy < 2 || cx < 2 ? 0.22 : cy >= bh - 1 ? -0.18 : 0;
      return 0.5 + bevel + (P.hash(Math.floor(xx / bw), row, s) - 0.5) * 0.34 + (wfbm(x, y, 8, s) - 0.5) * 0.2;
    }
    case 'plank': {
      const ph = S / Math.max(2, Math.round(4 / r.scale));
      const row = Math.floor(mod(y, S) / ph);
      const cy = mod(y, ph);
      const joint = Math.floor(P.hash(row, 1, s) * S);
      if (cy < 1 || mod(x, S) === joint) return 0.05;
      const grain = wnoise((x / S) * 4, mod(y, S) * 0.9, 1000, s + row) - 0.5;
      return 0.52 + (cy < 2 ? 0.2 : 0) + grain * 0.45 + (P.hash(row, 2, s) - 0.5) * 0.2;
    }
    case 'water': {
      // 잔물결: 넓은 칸의 경계에만, 그것도 군데군데 끊어서
      const v = wvoronoi(x, y, k(3), s, t || 0.0001);
      const keep = wfbm(x, y, 3, s + 8) > 0.46;
      return keep && v.edge < 0.05 ? 0.9 : keep && v.edge < 0.12 ? 0.62 : 0.4 + (wfbm(x, y, 3, s) - 0.5) * 0.5;
    }
    case 'lava': {
      const v = wvoronoi(x, y, k(4), s, t || 0.0001);
      const hot = 0.08 * Math.sin(t + P.hash(v.id, 1, s) * 6);
      return v.edge < 0.1 + hot ? 1 : v.edge < 0.22 + hot ? 0.72 : 0.12 + (wfbm(x, y, 6, s) - 0.5) * 0.3;
    }
    case 'ice': {
      const v = wvoronoi(x, y, k(3), s);
      const streak = mod(x + y + Math.floor(P.hash(v.id, 0, s) * 20), 16) < 2 ? 0.28 : 0;
      return v.edge < 0.05 ? 0.95 : 0.48 + streak + (P.hash(v.id, 2, s) - 0.5) * 0.2;
    }
    case 'carpet': {
      const n = S / Math.max(1, Math.round(2 / r.scale));
      const a = Math.abs(mod(x, n) - n / 2 + 0.5) + Math.abs(mod(y, n) - n / 2 + 0.5);
      return a < 2 ? 1 : Math.abs(a - n * 0.36) < 1 ? 0.86 : a > n * 0.8 ? 0.25 : 0.45 + ((x + y) % 2 ? 0.05 : -0.05);
    }
  }
}

const STEPS: Partial<Record<MaterialId, number>> = { water: 5, lava: 6, carpet: 5 };
const ANIMATED: MaterialId[] = ['water', 'lava'];

function paintDetails(buf: PBuf, r: TileRecipe): void {
  if (r.detail === 'none') return;
  const rnd = P.rng(r.seed * 131 + 7);
  const c = colorRamp(r.detailColor, 4, 0.22);
  const put = (x: number, y: number, col: RGB) => buf.pset(mod(x, S), mod(y, S), col);
  // 고르게 흩뿌리기: 3x3으로 나눈 칸을 섞어 칸마다 하나
  const cells = Array.from({ length: 9 }, (_, i) => i);
  for (let i = 8; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  for (let i = 0; i < r.density; i++) {
    const gx = cells[i]! % 3;
    const gy = Math.floor(cells[i]! / 3);
    const x = Math.floor((gx + 0.15 + rnd() * 0.6) * (S / 3));
    const y = Math.floor((gy + 0.15 + rnd() * 0.6) * (S / 3));
    switch (r.detail) {
      case 'flower':
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) put(x + dx, y + dy, c[dy > 0 ? 1 : 2]!);
        put(x, y, [255, 250, 220]);
        put(x, y + 2, [58, 110, 48]);
        break;
      case 'tuft':
        for (const [dx, h] of [[-2, 2], [-1, 4], [0, 3], [1, 4], [2, 2]] as const) for (let k = 0; k < h; k++) put(x + dx + (k > 2 ? Math.sign(dx) : 0), y - k, c[Math.min(3, k)]!);
        break;
      case 'pebble':
        for (const [dx, dy, t] of [[0, 0, 3], [1, 0, 2], [2, 0, 1], [0, 1, 1], [1, 1, 1], [2, 1, 0]] as const) put(x + dx, y + dy, c[t]!);
        break;
      case 'leaf':
        for (const [dx, dy, t] of [[0, 0, 3], [1, 0, 2], [1, 1, 1], [2, 1, 1], [2, 2, 0]] as const) put(rnd() < 0.5 ? x + dx : x - dx, y + dy, c[t]!);
        break;
      case 'crack': {
        let px = x;
        let py = y;
        for (let k = 0; k < 8; k++) {
          put(px, py, c[1]!);
          px += rnd() < 0.6 ? 1 : 0;
          py += rnd() < 0.55 ? 1 : -1;
        }
        break;
      }
      case 'mushroom':
        for (const [dx, dy, t] of [[0, -2, 3], [1, -2, 2], [-1, -1, 2], [0, -1, 2], [1, -1, 1], [2, -1, 1]] as const) put(x + dx, y + dy, c[t]!);
        put(x + 1, y - 1, [255, 244, 228]);
        for (const dy of [0, 1]) {
          put(x, y + dy, [240, 226, 200]);
          put(x + 1, y + dy, [196, 176, 150]);
        }
        break;
      case 'gold':
        for (const [dx, dy, t] of [[0, 0, 3], [1, 0, 2], [0, 1, 1], [1, 1, 0]] as const) put(x + dx, y + dy, c[t]!);
        put(x - 1, y - 1, [255, 255, 236]);
        break;
      case 'puddle':
        for (let dy = -2; dy <= 2; dy++) for (let dx = -5; dx <= 5; dx++) {
          const e = (dx / 5) ** 2 + (dy / 2.3) ** 2;
          if (e < 1) put(x + dx, y + dy, c[e > 0.7 ? 0 : dy < 0 && dx < 1 ? 3 : 2]!);
        }
        break;
      case 'bone':
        for (let k = 0; k < 6; k++) put(x + k, y - (k >> 1), c[2]!);
        for (const [dx, dy] of [[-1, 0], [0, 1], [6, -2], [5, -3]] as const) put(x + dx, y + dy, c[3]!);
        break;
    }
  }
}

function paintTile(r: TileRecipe, t: number): PBuf {
  const buf = new P.Buf(S, S);
  const n = STEPS[r.material] ?? 5;
  const ramp = r.material === 'lava'
    ? [...colorRamp('#4a2028', 3, 0.1), ...colorRamp(r.color, 3, 0.2)]
    : colorRamp(r.color, n, r.material === 'snow' || r.material === 'marble' ? 0.13 : 0.17);
  const moss = colorRamp('#5d8f3c', 3, 0.12);
  const flat = r.material === 'water' || r.material === 'lava' || r.material === 'carpet';
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = P.clamp(shade(r, x, y, t));
    // 두 색이 만나는 좁은 띠에만 점묘
    const i = flat ? Math.round(v * (ramp.length - 1)) : P.band(v, ramp.length, x, y, 0.22);
    if (r.material === 'moss' && wfbm(x, y, 4, r.seed + 30) > 0.52 && v > 0.1) buf.pset(x, y, moss[Math.min(2, Math.floor(v * 3))]!);
    else buf.pset(x, y, ramp[i]!);
  }
  paintDetails(buf, r);
  return buf;
}

/** 이웃에 따라 가장자리를 둥글리고 밝고 어두운 테두리를 두른다 */
function edged(src: PBuf, r: TileRecipe, mask: number): PBuf {
  const out = new P.Buf(S, S);
  out.px.set(src.px);
  const [up, right, down, left] = [!(mask & 1), !(mask & 2), !(mask & 4), !(mask & 8)];
  const rad = r.edge === 'cliff' ? 5 : 8;
  const ramp = colorRamp(r.color, 5, 0.24);
  const depth = r.edge === 'cliff' ? 6 : 0;
  /** 가장자리까지 안쪽으로 몇 칸인지 (음수 = 바깥) */
  const inside = (x: number, y: number) => {
    const wob = r.edge === 'soft' ? Math.round((wfbm(x, y, 6, r.seed + 50) - 0.5) * 5) : 0;
    const l = left ? x - 1 - wob : 99;
    const rr = right ? S - 2 - x - wob : 99;
    const u = up ? y - 1 - wob : 99;
    const d = down ? S - 2 - depth - y - (r.edge === 'soft' ? wob : 0) : 99;
    const h = Math.min(l, rr);
    const v = Math.min(u, d);
    if (h < rad && v < rad) return rad - Math.hypot(rad - h, rad - v);
    return Math.min(h, v);
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const d = inside(x, y);
    if (d >= 2) continue;
    if (d >= 0) {
      const lit = (up && y < S / 2 && y <= x + 6) || (left && x < S / 2 && x < y);
      if (d < 1) out.px[i] = P.col(ramp[lit ? 1 : 0]!);
      else out.px[i] = P.col(ramp[lit ? 4 : 1]!);
      continue;
    }
    out.px[i] = 0;
    // 절벽: 아래쪽에 옆면
    if (depth && down && y > S - 3 - depth) {
      const k = y - (S - 2 - depth);
      if (k >= 0 && k < depth && inside(x, S - 2 - depth - rad) >= 0 && (!left || x > 2 + k / 3) && (!right || x < S - 3 - k / 3)) {
        out.px[i] = P.col(ramp[k === depth - 1 ? 0 : P.hash(Math.floor(x / 3), k, r.seed) < 0.3 ? 0 : 1]!);
      }
    }
  }
  return out;
}

// ─── 오브젝트 ─────────────────────────────────────────────────────────

function outlined(buf: PBuf, hex: string): PBuf {
  const dark = colorRamp(hex, 5, 0.34);
  const o = P.selout(buf, dark[1]!, [30, 26, 40]);
  const out = new P.Buf(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out.px[y * S + x] = o.px[(y + 1) * o.w + x + 1]!;
  return out;
}

function paintObject(r: ObjectRecipe, frame: number, frames: number): PBuf {
  const buf = new P.Buf(S, S);
  const leaf = colorRamp(r.color, 5, 0.24);
  const bark = colorRamp(r.color2, 4, 0.2);
  const k = r.scale;
  const base = 30;
  switch (r.object) {
    case 'tree':
      P.tree(buf, { x: 15.5, base, h: 17 * k, rx: 9 * k, ry: 7.5 * k, cols: leaf, bark, trunk: 2.4 * k, clumps: 26, clumpR: [3 * k, 5 * k], branches: false, seed: r.seed });
      break;
    case 'oldtree':
      P.branchTree(buf, { x: 15.5, base, trunk: 9 * k, width: 1.8 * k, depth: 2, spread: 0.62, decay: 0.7, clumpR: [2.8 * k, 4.6 * k], tipClumps: 3, cols: leaf, bark, seed: r.seed, cell: 1.8 });
      break;
    case 'conifer':
      P.conifer(buf, { x: 15.5, base, h: 28 * k, rx: 10 * k, bare: 4, width: 1.6, cols: leaf, bark, seed: r.seed });
      break;
    case 'bush': {
      const rnd = P.rng(r.seed);
      const cl = Array.from({ length: 12 }, () => {
        const a = rnd() * Math.PI;
        const d = Math.sqrt(rnd());
        return { x: 15.5 + Math.cos(a) * d * 8 * k, y: base - 4 - Math.sin(a) * d * 7 * k, r: (3 + rnd() * 1.8) * k, z: rnd() * 5 };
      });
      P.foliage(buf, cl, { cols: leaf, seed: r.seed, cell: 1.7, edge: 0.75 });
      break;
    }
    case 'rock': {
      const rnd = P.rng(r.seed);
      const rx = 11 * k;
      const ry = 9 * k;
      const bumps = Array.from({ length: 5 }, () => 0.86 + rnd() * 0.22);
      P.surface(buf, {
        height: P.rockHeight({ sx: 11, sy: 9, seed: r.seed, crack: 0.12, warp: 3 }), cols: leaf, relief: 2.2, ambient: 0.3, gain: 1.25,
        mask: (x: number, y: number) => {
          const dx = (x - 15.5) / rx;
          const dy = (y - (base - ry * 0.8)) / ry;
          const a = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1;
          return y <= base && Math.hypot(dx, dy) < bumps[Math.floor(a * 5)]!;
        },
        shade: (x: number, y: number) => 1.15 - (y - (base - 2 * ry)) / (2.6 * ry) - (x - 15.5) * 0.012,
      });
      break;
    }
    case 'gem': {
      // 깎은 보석: 면마다 한 색, 반짝임이 면을 따라 돈다
      const n = 4 + (r.seed % 4) * 2;
      const rx = 8 * k;
      const top = 5 * k;
      const bot = 10 * k;
      const cy = 17;
      for (let y = -Math.ceil(top); y <= Math.ceil(bot); y++) for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) {
        const w = y < 0 ? rx * (0.62 + 0.38 * (1 + y / top)) : rx * (1 - y / bot);
        if (Math.abs(x + 0.5) > w || w < 0.6) continue;
        const u = (x + 0.5) / w;
        const facet = Math.floor(((u + 1) / 2) * n);
        const glint = facet === (frame % (n + 2));
        const table = y < -top * 0.55;
        let v = table ? 4 : y < 0 ? 3 - (facet / n) * 1.6 : 2.6 - (facet / n) * 2.4 + (facet % 2 ? 0.8 : 0);
        if (y === 0) v = 4;
        if (glint && !table) v = 4;
        buf.pset(15 + x, cy + y, glint && y < 0 && !table ? [255, 255, 255] : leaf[Math.max(0, Math.min(4, Math.round(v)))]!);
      }
      break;
    }
    case 'grasstuft':
      P.grass(buf, { x0: 6, x1: 25, count: Math.round(34 * k), hmin: 6 * k, hmax: 15 * k, cols: leaf, ground: () => base, seed: r.seed, t: frame, T: frames, sway: 1.6 });
      break;
  }
  return outlined(buf, r.color);
}

// ─── 결과 ─────────────────────────────────────────────────────────────

function toFrames(bufs: PBuf[], palette: (string | null)[], seen: Map<number, number>): Frame[] {
  return bufs.map((b) => {
    const f = new Uint8Array(S * S);
    for (let i = 0; i < f.length; i++) {
      const c = b.px[i]!;
      if (!(c >>> 24)) continue;
      let k = seen.get(c);
      if (k === undefined) {
        if (palette.length > 255) k = 1;
        else {
          k = palette.length;
          const [r, g, bl] = P.unpack(c);
          palette.push(`#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
          seen.set(c, k);
        }
      }
      f[i] = k;
    }
    return f;
  });
}

export function generateAsset(r: AssetRecipe): Generated {
  const palette: (string | null)[] = [null];
  const seen = new Map<number, number>();
  if (r.kind === 'object') {
    const n = r.object === 'gem' ? 8 : r.object === 'grasstuft' ? 6 : 1;
    return { palette, frames: toFrames(Array.from({ length: n }, (_, i) => paintObject(r, i, n)), palette, seen), frameMs: r.object === 'gem' ? 130 : 160 };
  }
  const n = ANIMATED.includes(r.material) ? 6 : 1;
  const bufs = Array.from({ length: n }, (_, i) => paintTile(r, (i / n) * Math.PI * 2));
  const frames = toFrames(bufs, palette, seen);
  const auto = r.edge === 'none' ? undefined : toFrames(Array.from({ length: 16 }, (_, m) => edged(bufs[0]!, r, m)), palette, seen);
  return { palette, frames, frameMs: 180, ...(auto ? { auto } : {}) };
}

/** 조합법 → 게임에서 쓰는 스프라이트 */
export function generatedSprite(r: AssetRecipe): SpriteDef {
  let g: Generated | null = null;
  const get = () => (g ??= generateAsset(r));
  return {
    build: () => get().frames,
    get palette() {
      return get().palette;
    },
    size: S,
    frameMs: r.kind === 'object' ? (r.object === 'gem' ? 130 : 160) : 180,
    shadow: false,
    ...(r.kind === 'tile' && r.edge !== 'none' ? { auto: () => get().auto! } : {}),
    ...(r.kind === 'object' ? { cutout: true } : {}),
  };
}

export const DEFAULT_TILE: TileRecipe = {
  kind: 'tile', material: 'grass', color: MATERIALS.grass.color, detail: 'flower', detailColor: DETAILS.flower.color, density: 3, scale: 1, edge: 'none', seed: 1,
};
export const DEFAULT_OBJECT: ObjectRecipe = { kind: 'object', object: 'tree', color: OBJECTS.tree.color, color2: '#7a4e2c', scale: 1, seed: 1 };

const num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);

/** 저장된 값 확인 (모르는 값은 기본값으로) */
export function assetRecipeFromJson(raw: unknown): AssetRecipe {
  const r = (raw ?? {}) as Record<string, unknown>;
  const seed = Math.round(num(r.seed, 0, 1e9, 1));
  if (r.kind === 'object') {
    if (!Object.hasOwn(OBJECTS, String(r.object))) throw new Error('알 수 없는 오브젝트입니다');
    const object = r.object as ObjectId;
    return { kind: 'object', object, color: hex(r.color, OBJECTS[object].color), color2: hex(r.color2, DEFAULT_OBJECT.color2), scale: num(r.scale, 0.6, 1, 1), seed };
  }
  if (r.kind !== 'tile' || !Object.hasOwn(MATERIALS, String(r.material))) throw new Error('타일 조합이 아닙니다');
  const material = r.material as MaterialId;
  const detail = Object.hasOwn(DETAILS, String(r.detail)) ? (r.detail as DetailId) : 'none';
  return {
    kind: 'tile', material, color: hex(r.color, MATERIALS[material].color), detail, detailColor: hex(r.detailColor, DETAILS[detail].color),
    density: Math.round(num(r.density, 0, 8, 3)), scale: num(r.scale, 0.5, 2, 1),
    edge: r.edge === 'soft' || r.edge === 'cliff' ? r.edge : 'none', seed,
  };
}

/** 캔버스 그림들 → 움직이는 GIF (codixel 인코더) */
export function encodeGif(frames: { width: number; height: number; data: Uint8ClampedArray }[], delays: number[], scale = 1): Uint8Array {
  return P.gif(frames.map((f) => {
    const b = new P.Buf(f.width, f.height);
    b.px.set(new Uint32Array(f.data.slice().buffer));
    // GIF에는 반투명이 없다
    for (let i = 0; i < b.px.length; i++) b.px[i] = b.px[i]! >>> 24 < 128 ? 0 : (b.px[i]! | 0xff000000) >>> 0;
    return b;
  }), { scale, delay: delays });
}
