/**
 * 옆에서 본 배경: 하늘·구름·먼 산·숲·땅을 층으로 나눠 그린다 (먼 층일수록 옅고 천천히 움직인다).
 * 모든 층은 가로로 이어져서 끝없이 걸을 수 있다. 나무·점묘·색 단계는 codixel(MIT)을 쓴다.
 */
import P, { type PBuf, type RGB } from 'codixel';
import { hexToRgb } from './color.js';
import { DEFAULT_TILE, GEN_SIZE, MATERIALS, colorRamp, generateAsset, type MaterialId } from './tilegen.js';

export interface BackdropLayer {
  id: string;
  name: string;
  w: number;
  h: number;
  data: Uint8ClampedArray;
  /** 카메라를 따라가는 비율 (0 = 멈춤, 1 = 주인공 층, 1보다 크면 앞) */
  speed: number;
}

interface Theme {
  name: string;
  sky: string[];
  cloud: string;
  far: string;
  mid: string;
  tree: 'conifer' | 'tree' | 'none';
  leaf: string;
  ground: MaterialId;
  front: string;
}

export const THEMES: Record<string, Theme> = {
  meadow: { name: '들판', sky: ['#cfeaf6', '#a4d4f0', '#78b8e8', '#5a9cdc'], cloud: '#ffffff', far: '#8fb4d0', mid: '#7aa890', tree: 'tree', leaf: '#5fa84a', ground: 'grass', front: '#2f5a34' },
  forest: { name: '숲', sky: ['#cfe4d4', '#a8ccbc', '#84b0a8', '#64949a'], cloud: '#e8f4e8', far: '#7fa8a0', mid: '#4f8478', tree: 'conifer', leaf: '#2f7a52', ground: 'dirt', front: '#1c3a30' },
  winter: { name: '겨울', sky: ['#eef4fa', '#d0e0f0', '#acc6e2', '#88a8d0'], cloud: '#ffffff', far: '#b4c8e0', mid: '#94acca', tree: 'conifer', leaf: '#5a8a94', ground: 'snow', front: '#3c5472' },
  desert: { name: '사막', sky: ['#fbe6bc', '#f6cf98', '#eeb07c', '#d88c72'], cloud: '#fff2d8', far: '#d8a078', mid: '#c88858', tree: 'none', leaf: '#8a9a4a', ground: 'sand', front: '#8a5438' },
  dusk: { name: '노을', sky: ['#ffd8a0', '#f8a47c', '#c8708c', '#6a4c8c'], cloud: '#ffd0c0', far: '#8a608c', mid: '#5c4878', tree: 'conifer', leaf: '#3c4468', ground: 'cobble', front: '#241c3c' },
  cave: { name: '동굴', sky: ['#3c3a54', '#302e46', '#262438', '#1c1a2c'], cloud: '#3c3a54', far: '#3a3650', mid: '#2e2a42', tree: 'none', leaf: '#4a6a5a', ground: 'moss', front: '#14121e' },
};

/** 가로로 감기는 능선 (정수 주기 물결의 합) */
function ridge(w: number, seed: number, waves: [number, number][]): (x: number) => number {
  const ph = waves.map((_, i) => P.hash(i, seed, 3) * Math.PI * 2);
  return (x) => waves.reduce((s, [k, a], i) => s + Math.sin((x / w) * Math.PI * 2 * k + ph[i]!) * a, 0);
}

const layer = (id: string, name: string, b: PBuf, speed: number): BackdropLayer => ({ id, name, w: b.w, h: b.h, data: new Uint8ClampedArray(b.px.buffer.slice(0) as ArrayBuffer), speed });

/** 감기며 붙이기 (왼쪽·오른쪽으로 넘친 부분도 이어서) */
function wrapDraw(dst: PBuf, src: PBuf, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.px[y * src.w + x]!;
    if (!(c >>> 24)) continue;
    const dy = y + oy;
    if (dy < 0 || dy >= dst.h) continue;
    dst.px[dy * dst.w + (((x + ox) % dst.w) + dst.w) % dst.w] = c;
  }
}

/** 배경 층들. groundY = 땅 윗선 (주인공이 서는 높이) */
export function buildBackdrop(themeId: string, w: number, h: number, seed = 1): { layers: BackdropLayer[]; groundY: number } {
  const t = THEMES[themeId] ?? THEMES.meadow!;
  const groundY = Math.round(h * 0.8);
  const rgb = (c: string) => hexToRgb(c) as RGB;
  const layers: BackdropLayer[] = [];

  const sky = new P.Buf(w, h);
  P.sky(sky, { cols: t.sky.map(rgb), y1: groundY, dither: 0.2 });
  for (let y = groundY; y < h; y++) for (let x = 0; x < w; x++) sky.px[y * w + x] = P.col(rgb(t.sky[0]!));
  layers.push(layer('sky', '하늘', sky, 0));

  if (themeId !== 'cave') {
    // 뭉게구름: 아래가 평평한 동그라미 묶음, 위는 밝고 아래는 하늘색에 섞는다
    const cw = w * 2;
    const cl = new P.Buf(cw, h);
    const r = P.rng(seed * 7 + 1);
    const cols = [P.mix(rgb(t.cloud), rgb(t.sky[2]!), 0.45), P.mix(rgb(t.cloud), rgb(t.sky[1]!), 0.2), rgb(t.cloud)];
    for (let i = 0; i < 7; i++) {
      const cx = ((i + r() * 0.7) / 7) * cw;
      const cy = 14 + r() * h * 0.3;
      const s = 0.6 + r() * 0.8;
      const blobs = Array.from({ length: 5 }, (_, k) => ({ x: (k - 2) * 8 * s + r() * 4, r: (9 - Math.abs(k - 2) * 2.4 + r() * 2) * s }));
      const bw = Math.ceil(60 * s) + 8;
      const b = new P.Buf(bw, 30);
      for (let y = 0; y < 30; y++) for (let x = 0; x < bw; x++) {
        if (y > 22) continue;
        let top = 99;
        for (const q of blobs) {
          const dx = x - bw / 2 - q.x;
          if (Math.abs(dx) < q.r) top = Math.min(top, 22 - Math.sqrt(q.r ** 2 - dx * dx));
        }
        if (y >= top) b.pset(x, y, cols[y - top < 3 ? 2 : y > 19 ? 0 : 1]!);
      }
      wrapDraw(cl, b, Math.round(cx), Math.round(cy));
    }
    layers.push(layer('cloud', '구름', cl, 0.08));
  }

  const hills = (id: string, name: string, color: string, base: number, waves: [number, number][], speed: number, s: number, trees: boolean) => {
    const W = w * 2;
    const b = new P.Buf(W, h);
    const f = ridge(W, seed + s, waves);
    const c = colorRamp(color, 4, 0.09);
    for (let x = 0; x < W; x++) {
      const top = Math.round(base - f(x));
      const lit = f(x + 2) - f(x - 2) > 0;
      for (let y = Math.max(0, top); y < h; y++) {
        const d = y - top;
        b.pset(x, y, c[d < 1 ? 3 : lit && d < 10 + ((x * 7) % 5) ? 2 : d > 26 ? 0 : 1]!);
      }
    }
    if (trees && t.tree !== 'none') {
      const r = P.rng(seed * 13 + s);
      const leaf = colorRamp(t.leaf, 5, 0.18);
      const bark = colorRamp('#5a4032', 4, 0.15);
      const n = t.tree === 'conifer' ? 22 : 14;
      for (let i = 0; i < n; i++) {
        const x = Math.round(((i + r() * 0.8) / n) * W);
        const k = 0.7 + r() * 0.6;
        const q = new P.Buf(64, 80);
        const o = { x: 32, base: 78, cols: leaf, bark, seed: Math.floor(r() * 1e6), haze: 0.16, hazeCol: rgb(t.sky[1]!) };
        if (t.tree === 'conifer') P.conifer(q, { ...o, h: 58 * k, rx: 15 * k, bare: 7 });
        else P.tree(q, { ...o, h: 34 * k, rx: 17 * k, ry: 14 * k, trunk: 3 * k, clumps: 34, clumpR: [4 * k, 7 * k], branches: false });
        wrapDraw(b, q, x - 32, Math.round(base - f(x)) - 74);
      }
    }
    layers.push(layer(id, name, b, speed));
  };
  hills('far', '먼 산', t.far, groundY - h * 0.2, [[2, h * 0.1], [3, h * 0.05], [7, h * 0.025], [17, 1.6]], 0.2, 1, false);
  hills('mid', '언덕과 나무', t.mid, groundY - h * 0.03, [[2, h * 0.035], [5, h * 0.02]], 0.5, 2, true);

  // 땅: 타일 공방의 재질을 그대로
  const tile = generateAsset({ ...DEFAULT_TILE, material: t.ground, color: MATERIALS[t.ground].color, detail: 'none', density: 0, seed });
  const gw = Math.ceil((w * 2) / GEN_SIZE) * GEN_SIZE;
  const g = new P.Buf(gw, h);
  const pal = tile.palette.map((c) => (c ? P.col(rgb(c)) : 0));
  const edge = colorRamp(MATERIALS[t.ground].color, 5, 0.24).map((c) => P.col(c));
  for (let y = groundY; y < h; y++) for (let x = 0; x < gw; x++) {
    const d = y - groundY;
    g.px[y * gw + x] = d < 1 ? edge[4]! : d < 2 ? edge[3]! : pal[tile.frames[0]![(y % GEN_SIZE) * GEN_SIZE + (x % GEN_SIZE)]!]!;
  }
  layers.push(layer('ground', '땅', g, 1));

  // 앞쪽 실루엣: 드문드문, 주인공을 가리지 않게 아래쪽에만
  const fw = w * 3;
  const f = new P.Buf(fw, h);
  const dark = P.col(rgb(t.front));
  const r = P.rng(seed * 29);
  for (let i = 0; i < 9; i++) {
    const x0 = Math.floor(((i + r() * 0.6) / 9) * fw);
    for (let b = 0; b < 9; b++) {
      const lean = (b - 4) * 0.9 + (r() - 0.5) * 2;
      const len = 12 + r() * 14;
      for (let k = 0; k < len; k++) {
        const u = k / len;
        const x = Math.round(x0 + b * 2 + lean * u * u * 5);
        for (let q = 0; q < (u < 0.6 ? 2 : 1); q++) {
          const y = h - 1 - k;
          f.px[y * fw + ((((x + q) % fw) + fw) % fw)] = dark;
        }
      }
    }
  }
  layers.push(layer('front', '앞쪽 풀', f, 1.4));
  return { layers, groundY };
}
