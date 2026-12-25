/**
 * 그림 → 파츠 도트 변환 (DOM 없음, 테스트 가능).
 *
 * 1. 배경 지우기: 투명한 곳 + 가장자리에서 이어진 배경색
 * 2. 색 줄이기: 전경 색을 k개 묶음(OKLab k-means)으로. 도트 그림처럼 색이 적으면 원본 색 그대로
 * 3. 묶음 → 색 채널·명암: 비슷한 색끼리 한 무리로 보고, 무리 안에서 밝기 순서로 명암을 나눈다
 * 4. 배치: 몸체 칸 위에 놓은 위치·크기·각도대로 칸마다 여러 점을 찍어 가장 많은 묶음을 고른다
 */
import { hexToRgb, rgbToHex, rgbToOklab } from '@playforge/render';

export interface RGBA {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export type Lab = [number, number, number];
type Rgb = [number, number, number];

const lab = (r: number, g: number, b: number): Lab => rgbToOklab([r, g, b]) as Lab;
const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// ─── 자르기 · 배경 ─────────────────────────────────────────────────────

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function crop(img: RGBA, r: Rect): RGBA {
  const x0 = Math.max(0, Math.min(img.width - 1, Math.round(r.x)));
  const y0 = Math.max(0, Math.min(img.height - 1, Math.round(r.y)));
  const w = Math.max(1, Math.min(img.width - x0, Math.round(r.w)));
  const h = Math.max(1, Math.min(img.height - y0, Math.round(r.h)));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) out.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + w) * 4), y * w * 4);
  return { width: w, height: h, data: out };
}

/**
 * 전경 표시 (1 = 남김). 투명한 칸은 배경. 투명한 곳이 거의 없으면 가장자리에서 가장 흔한 색과
 * 비슷하고 가장자리와 이어진 칸을 배경으로 본다. tolerance 0이면 배경을 지우지 않는다.
 */
export function foreground(img: RGBA, tolerance = 0.1): Uint8Array {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const mask = new Uint8Array(n);
  let transparent = 0;
  for (let p = 0; p < n; p++) {
    if (data[p * 4 + 3]! >= 128) mask[p] = 1;
    else transparent++;
  }
  if (tolerance <= 0 || transparent > n * 0.02) return mask;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (const p of border) {
    const r = data[p * 4]!;
    const g = data[p * 4 + 1]!;
    const b = data[p * 4 + 2]!;
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++;
    e.r += r;
    e.g += g;
    e.b += b;
    buckets.set(k, e);
  }
  // 가장자리에서 흔한 색 (최대 2개: 투명 그림을 캡처한 체크무늬 배경도 지운다)
  const tops = [...buckets.values()].sort((a, b) => b.n - a.n).filter((e) => e.n >= border.length * 0.18).slice(0, 2);
  if (!tops.length || tops.reduce((s, e) => s + e.n, 0) < border.length * 0.3) return mask; // 배경이 없는 그림
  let bgs = tops.map((e) => lab(e.r / e.n, e.g / e.n, e.b / e.n));
  // 두 번째 색은 체크무늬일 때만 (첫 색과 비슷한 무채색)
  const gray = (l: Lab) => Math.hypot(l[1], l[2]) < 0.04;
  if (bgs.length === 2 && !(gray(bgs[0]!) && gray(bgs[1]!) && d2(bgs[0]!, bgs[1]!) < 0.12 ** 2)) bgs = [bgs[0]!];
  if (tops.length && tops[0]!.n < border.length * 0.25 && bgs.length === 1) return mask;
  const t2 = (tolerance * 0.6) ** 2;
  const isBg = (p: number) => {
    const c = lab(data[p * 4]!, data[p * 4 + 1]!, data[p * 4 + 2]!);
    return bgs.some((b) => d2(c, b) <= t2);
  };
  const q: number[] = [];
  for (const p of border) if (mask[p] && isBg(p)) {
    mask[p] = 0;
    q.push(p);
  }
  for (let i = 0; i < q.length; i++) {
    const p = q[i]!;
    const x = p % w;
    for (const nb of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < n - w ? p + w : -1]) {
      if (nb >= 0 && mask[nb] && isBg(nb)) {
        mask[nb] = 0;
        q.push(nb);
      }
    }
  }
  // 거의 다 지워졌다면 배경이 아니었던 것 (그림 안쪽만 자른 경우)
  if (n - q.length < n * 0.03) {
    for (let p = 0; p < n; p++) mask[p] = data[p * 4 + 3]! >= 128 ? 1 : 0;
  }
  return mask;
}

/** 전경이 있는 사각형 (없으면 전체) */
export function bounds(img: RGBA, mask: Uint8Array): Rect {
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (mask[y * img.width + x]) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? { x: 0, y: 0, w: img.width, h: img.height } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// ─── 색 줄이기 ─────────────────────────────────────────────────────────

export interface Palette {
  /** 묶음 색 (#rrggbb) */
  colors: string[];
  labs: Lab[];
  /** 묶음별 전경 칸 수 */
  counts: number[];
  /** 원본 색을 그대로 썼는지 (도트 그림) */
  exact: boolean;
}

/** 전경 색을 최대 k개로. 서로 다른 색이 maxExact개 이하면 원본 색 그대로 */
export function reduceColors(img: RGBA, mask: Uint8Array, k = 6, maxExact = 16): Palette {
  const exact = new Map<number, number>();
  const pts: Rgb[] = [];
  const n = img.width * img.height;
  const step = Math.max(1, Math.floor(n / 40000));
  for (let p = 0; p < n; p++) {
    if (!mask[p]) continue;
    const r = img.data[p * 4]!;
    const g = img.data[p * 4 + 1]!;
    const b = img.data[p * 4 + 2]!;
    const key = (r << 16) | (g << 8) | b;
    if (exact.size <= maxExact) exact.set(key, (exact.get(key) ?? 0) + 1);
    if (p % step === 0) pts.push([r, g, b]);
  }
  if (exact.size && exact.size <= maxExact) {
    const entries = [...exact.entries()].sort((a, b) => b[1] - a[1]);
    const colors = entries.map(([key]) => rgbToHex([key >> 16, (key >> 8) & 255, key & 255]));
    return { colors, labs: colors.map((c) => lab(...(hexToRgb(c) as Rgb))), counts: entries.map(([, c]) => c), exact: true };
  }
  const labs = pts.map(([r, g, b]) => lab(r, g, b));
  const kk = Math.max(1, Math.min(k, labs.length));
  // k-means++ 비슷하게: 밝기 순으로 고르게 시작점
  const sorted = [...labs].sort((a, b) => a[0] - b[0]);
  let cents: Lab[] = Array.from({ length: kk }, (_, i) => [...sorted[Math.floor(((i + 0.5) / kk) * sorted.length)]!] as Lab);
  const assign = new Int32Array(labs.length);
  for (let it = 0; it < 12; it++) {
    const sum: [number, number, number, number][] = cents.map(() => [0, 0, 0, 0]);
    labs.forEach((l, i) => {
      let best = 0;
      let bd = Infinity;
      cents.forEach((c, j) => {
        const d = d2(l, c);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      assign[i] = best;
      const s = sum[best]!;
      s[0] += l[0];
      s[1] += l[1];
      s[2] += l[2];
      s[3]++;
    });
    cents = cents.map((c, j) => {
      const s = sum[j]!;
      return s[3] ? ([s[0] / s[3], s[1] / s[3], s[2] / s[3]] as Lab) : c;
    });
  }
  const counts = cents.map(() => 0);
  for (const a of assign) counts[a]!++;
  // 대표색은 묶음에서 실제 원본 색의 평균 (OKLab 평균을 RGB로)
  const order = cents.map((_, i) => i).filter((i) => counts[i]! > 0).sort((a, b) => counts[b]! - counts[a]!);
  const colors = order.map((i) => {
    const s: [number, number, number] = [0, 0, 0];
    let m = 0;
    pts.forEach((p, j) => {
      if (assign[j] === i) {
        s[0] += p[0];
        s[1] += p[1];
        s[2] += p[2];
        m++;
      }
    });
    return rgbToHex([s[0] / m, s[1] / m, s[2] / m]);
  });
  return { colors, labs: order.map((i) => cents[i]!), counts: order.map((i) => counts[i]!), exact: false };
}

/** 묶음에 색 하나 배정 (가장 가까운 묶음) */
export function nearest(pal: Palette, r: number, g: number, b: number): number {
  const l = lab(r, g, b);
  let best = 0;
  let bd = Infinity;
  pal.labs.forEach((c, i) => {
    const d = d2(l, c);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

// ─── 묶음 → 색 채널 · 명암 ────────────────────────────────────────────

/** 채널 이름 (render의 CHANNELS와 같음) */
export type ChannelName =
  | 'skin' | 'hair' | 'eye' | 'p' | 'q' | 'a' | 'metal' | 'wood' | 'gold' | 'leather' | 'cream' | 'lip' | 'blush' | 'ink'
  | 'white' | 'mouth' | 'pink';

export interface Mapping {
  /** null = 버림 (넣지 않음) */
  ch: ChannelName | null;
  /** 0 자동, 1 어둡게, 2 그늘, 3 기본, 4 밝게 */
  tone: 0 | 1 | 2 | 3 | 4;
}

const FIXED: [ChannelName, string][] = [
  ['metal', '#c9cdd6'], ['wood', '#8a5a34'], ['gold', '#f2c94c'], ['leather', '#6b4a32'], ['cream', '#f4f0e8'], ['pink', '#f08ca0'],
];

const HAIR_SLOTS = new Set(['hair', 'brows', 'beard', 'tail', 'ears']);

/**
 * 묶음마다 채널·명암을 추측한다. 색상이 비슷한 묶음은 한 무리로 보고 같은 채널 + 밝기 순서대로 명암.
 */
export function guessMapping(pal: Palette, ctx: { slot: string; skin: string; hair: string }): Mapping[] {
  const n = pal.labs.length;
  // 무리 짓기: 색상(a·b)이 가깝고 무채색 여부가 같으면 한 무리
  const chroma = (l: Lab) => Math.hypot(l[1], l[2]);
  const group = new Array<number>(n).fill(-1);
  let g = 0;
  for (let i = 0; i < n; i++) {
    if (group[i]! >= 0) continue;
    group[i] = g;
    for (let j = i + 1; j < n; j++) {
      if (group[j]! >= 0) continue;
      const a = pal.labs[i]!;
      const b = pal.labs[j]!;
      const grayA = chroma(a) < 0.035;
      const grayB = chroma(b) < 0.035;
      const near = grayA === grayB && (grayA || Math.hypot(a[1] - b[1], a[2] - b[2]) < 0.06) && Math.abs(a[0] - b[0]) < 0.35;
      if (near) group[j] = g;
    }
    g++;
  }
  const skin = lab(...(hexToRgb(ctx.skin) as Rgb));
  const hair = lab(...(hexToRgb(ctx.hair) as Rgb));
  const groups = Array.from({ length: g }, (_, k) => {
    const members = group.map((v, i) => (v === k ? i : -1)).filter((i) => i >= 0).sort((x, y) => pal.labs[x]![0] - pal.labs[y]![0]);
    const count = members.reduce((s, i) => s + pal.counts[i]!, 0);
    const mid = pal.labs[members[Math.floor(members.length / 2)]!]!;
    return { members, count, mid };
  }).sort((a, b) => b.count - a.count);

  const out: Mapping[] = new Array(n);
  const free: ChannelName[] = ['p', 'q', 'a'];
  let hairUsed = false;
  let eyeUsed = false;
  for (const gr of groups) {
    const { mid } = gr;
    let ch: ChannelName;
    if (mid[0] < 0.25 && chroma(mid) < 0.05) ch = 'ink';
    else if (mid[0] > 0.94 && chroma(mid) < 0.03) ch = 'white';
    else if (d2(mid, skin) < 0.09 ** 2) ch = 'skin';
    else if (!hairUsed && (HAIR_SLOTS.has(ctx.slot) || d2(mid, hair) < 0.08 ** 2)) {
      ch = 'hair';
      hairUsed = true;
    } else if (!eyeUsed && ctx.slot === 'eyes') {
      ch = 'eye';
      eyeUsed = true;
    } else if (free.length) ch = free.shift()!;
    else {
      // 고정 재질 중 가장 가까운 색
      let best = FIXED[0]![0];
      let bd = Infinity;
      for (const [c, hex] of FIXED) {
        const d = d2(mid, lab(...(hexToRgb(hex) as Rgb)));
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      ch = best;
    }
    const m = gr.members.length;
    // 밝기 순서 → 명암: 1개 = 자동, 2개 = 그늘·기본, 3개 = 그늘·기본·밝게, 4개 이상 = 어둡게부터
    const tones: Mapping['tone'][] = m === 1 ? [0] : m === 2 ? [2, 3] : m === 3 ? [2, 3, 4] : [1, 2, 3, 4];
    gr.members.forEach((i, rank) => {
      const t = tones[Math.min(tones.length - 1, Math.round((rank / Math.max(1, m - 1)) * (tones.length - 1)))]!;
      out[i] = { ch, tone: ch === 'ink' || ch === 'white' ? 3 : t };
    });
  }
  return out;
}

// ─── 배치 → 칸 ─────────────────────────────────────────────────────────

/** 몸체 칸 위의 그림 위치. (cx, cy) = 그림 가운데의 칸 좌표, scale = 원본 1px당 칸 수 */
export interface Placement {
  cx: number;
  cy: number;
  scale: number;
  /** 시계 방향 (도) */
  angle: number;
  flip: boolean;
}

/** 칸 좌표 → 원본 좌표 */
export function toSource(pl: Placement, img: { width: number; height: number }, gx: number, gy: number): [number, number] {
  const r = (-pl.angle * Math.PI) / 180;
  const dx = gx - pl.cx;
  const dy = gy - pl.cy;
  let ux = (dx * Math.cos(r) - dy * Math.sin(r)) / pl.scale;
  const uy = (dx * Math.sin(r) + dy * Math.cos(r)) / pl.scale;
  if (pl.flip) ux = -ux;
  return [img.width / 2 + ux, img.height / 2 + uy];
}

export interface CellResult {
  /** 칸마다 묶음 번호 (−1 = 빈 칸) */
  labels: Int16Array;
  w: number;
  h: number;
}

/**
 * 칸의 색을 고르는 방법 (pixel-cat, MIT의 표본 방식을 이 배치 방식에 맞게 옮김)
 * - ink: 가장 많은 색. 단 어두운 선이 칸의 일부만 지나가도 충분히 대비되면 선을 살린다 (가는 외곽선이 끊기지 않음)
 * - crisp: 가장 많은 색 / center: 칸 가운데 색 그대로
 */
export type SampleMode = 'ink' | 'crisp' | 'center';
const INK_L = 0.42;
const INK_CONTRAST = 0.2;
const INK_COVERAGE = 0.22;

/**
 * 칸마다 여러 점을 찍어 전경이 fill 비율 이상이면 가장 많이 나온 묶음을 고른다.
 * (gw, gh) = 칸 수, (ox, oy) = 칸 좌표 원점 이동 (손 기준 캔버스)
 */
export function sampleCells(
  img: RGBA, mask: Uint8Array, pal: Palette, pl: Placement, gw: number, gh: number, fill = 0.45, mode: SampleMode = 'crisp',
): CellResult {
  const labels = new Int16Array(gw * gh).fill(-1);
  const per = Math.max(2, Math.min(8, Math.ceil(1 / pl.scale)));
  const cache = new Map<number, number>();
  const labelAt = (sx: number, sy: number): number => {
    const x = Math.floor(sx);
    const y = Math.floor(sy);
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return -1;
    const p = y * img.width + x;
    if (!mask[p]) return -1;
    const r = img.data[p * 4]!;
    const g = img.data[p * 4 + 1]!;
    const b = img.data[p * 4 + 2]!;
    const key = (r << 16) | (g << 8) | b;
    let v = cache.get(key);
    if (v === undefined) {
      v = nearest(pal, r, g, b);
      cache.set(key, v);
    }
    return v;
  };
  const counts = new Int32Array(pal.labs.length);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      counts.fill(0);
      let fg = 0;
      for (let sy = 0; sy < per; sy++) {
        for (let sx = 0; sx < per; sx++) {
          const [x, y] = toSource(pl, img, gx + (sx + 0.5) / per, gy + (sy + 0.5) / per);
          const l = labelAt(x, y);
          if (l < 0) continue;
          fg++;
          counts[l]!++;
        }
      }
      if (fg < per * per * fill) continue;
      let best = 0;
      for (let i = 1; i < counts.length; i++) if (counts[i]! > counts[best]!) best = i;
      if (mode === 'center') {
        const [x, y] = toSource(pl, img, gx + 0.5, gy + 0.5);
        const c = labelAt(x, y);
        if (c >= 0) best = c;
      } else if (mode === 'ink') {
        let ink = -1;
        let covered = 0;
        for (let i = 0; i < counts.length; i++) {
          if (!counts[i] || pal.labs[i]![0] > INK_L || pal.labs[best]![0] - pal.labs[i]![0] < INK_CONTRAST) continue;
          covered += counts[i]!;
          if (ink < 0 || counts[i]! > counts[ink]!) ink = i;
        }
        if (ink >= 0 && covered >= per * per * INK_COVERAGE) best = ink;
      }
      labels[gy * gw + gx] = best;
    }
  }
  return { labels, w: gw, h: gh };
}

/**
 * 잡티 정리: 이웃 대부분이 한 색이고 그 색과 비슷한 외톨이 칸만 이웃 색으로 바꾼다.
 * 눈·하이라이트처럼 대비가 큰 칸은 남긴다. 바꾼 칸 수를 돌려준다.
 */
export function cleanSpecks(cells: CellResult, pal: Palette, maxDist = 0.09): number {
  const { w, h, labels } = cells;
  const src = labels.slice();
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = src[y * w + x]!;
    if (l < 0) continue;
    const votes = new Map<number, number>();
    let same = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      const n = nx < 0 || ny < 0 || nx >= w || ny >= h ? -1 : src[ny * w + nx]!;
      if (n === l) same = true;
      else if (n >= 0) votes.set(n, (votes.get(n) ?? 0) + 1);
    }
    if (same || !votes.size) continue;
    const [top, count] = [...votes].sort((a, b) => b[1] - a[1])[0]!;
    if (count < 4 || d2(pal.labs[l]!, pal.labs[top]!) > maxDist ** 2) continue;
    labels[y * w + x] = top;
    changed++;
  }
  return changed;
}

/** 칸 결과 → 파츠 값 (code = 1 + 채널 순번 * 5 + 명암). 바깥 검은 선은 빼면 외곽선이 자동으로 생긴다 */
export function toCodes(
  cells: CellResult, map: Mapping[], channels: readonly string[], opts: { dropOutline?: boolean } = {},
): Uint8Array {
  const { w, h, labels } = cells;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const l = labels[i]!;
    if (l < 0) continue;
    const m = map[l];
    if (!m?.ch) continue;
    out[i] = 1 + channels.indexOf(m.ch) * 5 + m.tone;
  }
  if (opts.dropOutline) {
    const ink = channels.indexOf('ink');
    // 바깥(빈 칸)과 닿은 검은 칸을 지우기를 두 번 (두꺼운 선)
    for (let pass = 0; pass < 2; pass++) {
      const drop: number[] = [];
      for (let i = 0; i < w * h; i++) {
        const v = out[i]!;
        if (!v || Math.floor((v - 1) / 5) !== ink) continue;
        const x = i % w;
        const nb = [x > 0 ? out[i - 1] : 0, x < w - 1 ? out[i + 1] : 0, i >= w ? out[i - w] : 0, i < w * (h - 1) ? out[i + w] : 0];
        if (nb.some((n) => !n)) drop.push(i);
      }
      for (const i of drop) out[i] = 0;
    }
  }
  return out;
}

/** 전체 과정을 한 번에 */
export function convert(
  img: RGBA, mask: Uint8Array, pal: Palette, map: Mapping[], pl: Placement, gw: number, gh: number,
  channels: readonly string[], opts: { fill?: number; dropOutline?: boolean; mode?: SampleMode; clean?: boolean } = {},
): Uint8Array {
  const cells = sampleCells(img, mask, pal, pl, gw, gh, opts.fill ?? 0.45, opts.mode);
  if (opts.clean) cleanSpecks(cells, pal);
  return toCodes(cells, map, channels, opts);
}

// ─── 확대된 도트 그림 · AI 도트 그림의 격자 찾기 ───────────────────────

export interface Grid {
  /** 도트 한 칸의 원본 픽셀 수 */
  size: number;
  ox: number;
  oy: number;
  /** 격자선에 색 경계가 얼마나 모여 있는지 (0~1, 높을수록 확실) */
  confidence: number;
}

/** 한 축의 경계 세기: 이웃 열(행)과 색이 크게 다른 칸 수 */
function edgeProfile(img: RGBA, axis: 'x' | 'y'): Float64Array {
  const { width: w, height: h, data } = img;
  const len = axis === 'x' ? w : h;
  const other = axis === 'x' ? h : w;
  const out = new Float64Array(len);
  for (let i = 1; i < len; i++) {
    let n = 0;
    for (let j = 0; j < other; j++) {
      const a = axis === 'x' ? (j * w + i) * 4 : (i * w + j) * 4;
      const b = axis === 'x' ? (j * w + i - 1) * 4 : ((i - 1) * w + j) * 4;
      const diff = Math.abs(data[a]! - data[b]!) + Math.abs(data[a + 1]! - data[b + 1]!) + Math.abs(data[a + 2]! - data[b + 2]!) + Math.abs(data[a + 3]! - data[b + 3]!);
      if (diff > 48) n++;
    }
    out[i] = n / other;
  }
  return out;
}

/**
 * 격자 크기와 시작점을 찾는다. 크기 p마다 경계가 격자선(시작점 o부터 p 간격) 위에 몰린 비율을 잰다.
 * 진짜 격자와 그 약수(1/2, 1/4 …)는 거의 모든 경계를 담고, 배수는 절반 이하만 담는다.
 * 그래서 가장 많이 담은 값의 90% 이상을 담는 크기 중 가장 큰 것을 고른다.
 */
export function detectGrid(img: RGBA, maxSize = 48): Grid | null {
  const ex = edgeProfile(img, 'x');
  const ey = edgeProfile(img, 'y');
  const tx = ex.reduce((a, b) => a + b, 0);
  const ty = ey.reduce((a, b) => a + b, 0);
  if (tx <= 0 || ty <= 0) return null;
  const offsetFor = (e: Float64Array, total: number, p: number): { o: number; share: number } => {
    let o = 0;
    let bestOn = -1;
    for (let k = 0; k < p; k++) {
      let on = 0;
      for (let i = k; i < e.length; i += p) on += e[i]!;
      if (on > bestOn) {
        bestOn = on;
        o = k;
      }
    }
    return { o, share: bestOn / total };
  };
  const results: { p: number; ox: number; oy: number; share: number }[] = [];
  const limit = Math.min(maxSize, Math.floor(Math.min(img.width, img.height) / 3));
  for (let p = 2; p <= limit; p++) {
    const fx = offsetFor(ex, tx, p);
    const fy = offsetFor(ey, ty, p);
    results.push({ p, ox: fx.o, oy: fy.o, share: (fx.share + fy.share) / 2 });
  }
  if (!results.length) return null;
  const top = Math.max(...results.map((r) => r.share));
  const pick = results.filter((r) => r.share >= top * 0.9).sort((a, b) => b.p - a.p)[0]!;
  return { size: pick.p, ox: pick.ox, oy: pick.oy, confidence: pick.share };
}

/** 격자 칸마다 가장 많은 색 하나로 줄인다 (평균은 없는 색을 만들므로 쓰지 않는다). 반투명은 반 이상이면 불투명 */
export function snapToGrid(img: RGBA, g: Grid): RGBA {
  const cw = Math.ceil((img.width - g.ox) / g.size);
  const ch = Math.ceil((img.height - g.oy) / g.size);
  const out = new Uint8ClampedArray(Math.max(1, cw) * Math.max(1, ch) * 4);
  const counts = new Map<number, number>();
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      counts.clear();
      let opaque = 0;
      let all = 0;
      for (let y = g.oy + cy * g.size; y < Math.min(img.height, g.oy + (cy + 1) * g.size); y++) {
        for (let x = g.ox + cx * g.size; x < Math.min(img.width, g.ox + (cx + 1) * g.size); x++) {
          const p = (y * img.width + x) * 4;
          all++;
          if (img.data[p + 3]! < 128) continue;
          opaque++;
          // 가까운 색은 한 묶음으로 세기 (채널마다 8단계)
          const k = ((img.data[p]! >> 3) << 10) | ((img.data[p + 1]! >> 3) << 5) | (img.data[p + 2]! >> 3);
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
      }
      if (!all || opaque * 2 < all) continue;
      let bk = 0;
      let bn = -1;
      for (const [k, n] of counts) if (n > bn) {
        bn = n;
        bk = k;
      }
      const o = (cy * cw + cx) * 4;
      out[o] = ((bk >> 10) & 31) * 8 + 4;
      out[o + 1] = ((bk >> 5) & 31) * 8 + 4;
      out[o + 2] = (bk & 31) * 8 + 4;
      out[o + 3] = 255;
    }
  }
  return { width: Math.max(1, cw), height: Math.max(1, ch), data: out };
}
