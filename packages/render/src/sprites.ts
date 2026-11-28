/**
 * 최소 도트 스타일: 공통 16색 팔레트, 해상도 선택 가능 (8 / 16 / 32 / 48px).
 * 스프라이트는 이미지 파일 없이 코드로 생성한다 (3단계 도트 변환기가 생기면 교체·추가 가능).
 *
 * - 지형·타일·건물: 선택한 해상도에서 직접 그린다. 윤곽선은 항상 1px이라 해상도가 높을수록 세밀해진다.
 * - 사람: 16px 원본을 도트 전용 확대 알고리즘(Scale2x/Scale3x)으로 키우거나, 8px은 축소한다.
 *
 * 이 파일은 DOM을 쓰지 않는다: 각 프레임은 n x n 팔레트 인덱스 배열이다.
 */

/** 기본 해상도 (게임 좌표 1칸 = 1타일) */
export const TILE = 16;
export const RESOLUTIONS = [8, 16, 24, 32, 48, 64, 96, 128, 192, 256] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

/** PlayForge 기본 팔레트 (0 = 투명) */
export const PALETTE: readonly (string | null)[] = [
  null,
  '#1b1a24', // 1 윤곽선
  '#f4f0e8', // 2 흰색
  '#9a98a6', // 3 회색
  '#55536a', // 4 어두운 회색
  '#6b4a32', // 5 갈색
  '#a8774b', // 6 밝은 갈색
  '#f2c79a', // 7 피부
  '#c8403c', // 8 빨강
  '#e8903a', // 9 주황
  '#f2d45c', // 10 노랑
  '#62a84e', // 11 초록
  '#2f6b3a', // 12 짙은 초록
  '#3e6ec8', // 13 파랑
  '#86bce8', // 14 하늘색
  '#8a4ab0', // 15 보라
];

const C = {
  _: 0, o: 1, w: 2, g: 3, d: 4, b: 5, B: 6, s: 7, r: 8, O: 9, y: 10, G: 11, D: 12, u: 13, U: 14, p: 15,
} as const;
type ColorName = keyof typeof C;

/** n x n 팔레트 인덱스 */
export type Frame = Uint8Array;

export interface SpriteDef {
  /** 해상도 n에서 프레임들을 만든다 (size가 정해진 에셋은 n을 무시) */
  build: (n: number) => Frame[];
  /** 자체 팔레트 (없으면 PALETTE). 0번은 투명 */
  palette?: readonly (string | null)[];
  /** 고정 크기 (사용자 에셋). 없으면 해상도 n */
  size?: number;
  /** 프레임당 ms (애니메이션) */
  frameMs: number;
  /** 발밑 그림자를 그릴지 (사람·건물) */
  shadow: boolean;
}

// ─── 기본 도구 ─────────────────────────────────────────────────────────

/** n x n 그림. 좌표 계산은 16칸 기준 단위(u)로 하고, 실제 픽셀은 해상도에 맞춘다 */
class Canvas {
  readonly px: Uint8Array;
  /** 16칸 기준 1칸이 몇 픽셀인지 */
  readonly k: number;

  constructor(readonly n: number) {
    this.px = new Uint8Array(n * n);
    this.k = n / TILE;
  }

  get(x: number, y: number): number {
    return x >= 0 && y >= 0 && x < this.n && y < this.n ? this.px[y * this.n + x]! : 0;
  }

  set(x: number, y: number, c: number): void {
    if (x >= 0 && y >= 0 && x < this.n && y < this.n) this.px[y * this.n + x] = c;
  }

  /** 픽셀마다 색 결정. fx, fy는 픽셀 중심의 16칸 기준 좌표 */
  each(fn: (x: number, y: number, fx: number, fy: number) => number | undefined): this {
    for (let y = 0; y < this.n; y++) {
      for (let x = 0; x < this.n; x++) {
        const c = fn(x, y, (x + 0.5) / this.k, (y + 0.5) / this.k);
        if (c !== undefined) this.px[y * this.n + x] = c;
      }
    }
    return this;
  }

  /** 16칸 기준 사각형 [x0, x1) x [y0, y1) */
  rect(x0: number, y0: number, x1: number, y1: number, c: number): this {
    return this.each((_x, _y, fx, fy) => (fx >= x0 && fx < x1 && fy >= y0 && fy < y1 ? c : undefined));
  }

  /** 불투명 픽셀 바깥에 1px 윤곽선 */
  outline(c: number = C.o): this {
    const add: number[] = [];
    for (let y = 0; y < this.n; y++) {
      for (let x = 0; x < this.n; x++) {
        if (this.get(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const v = this.get(x + dx, y + dy);
          if (v && v !== c) {
            add.push(y * this.n + x);
            break;
          }
        }
      }
    }
    for (const i of add) this.px[i] = c;
    return this;
  }

  /** 다른 그림을 위에 겹친다 (투명은 건너뜀) */
  over(top: Canvas): this {
    for (let i = 0; i < this.px.length; i++) if (top.px[i]) this.px[i] = top.px[i]!;
    return this;
  }

}

/** 고해상도에서 잡티가 모래알처럼 보이지 않도록 몇 픽셀씩 뭉친 좌표 */
function clump(v: number, n: number): number {
  // 너무 크게 뭉치면 고해상도에서 오히려 거칠어 보이므로 최대 2px
  return Math.floor(v / Math.max(1, Math.min(2, Math.round((n / TILE) * 0.6))));
}

/** 위치마다 고정된 의사 난수 (같은 입력이면 같은 무늬) */
function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ─── 도트 확대·축소 ────────────────────────────────────────────────────

function scale2x(src: Frame, n: number): Frame {
  const out = new Uint8Array(4 * n * n);
  const g = (x: number, y: number) => src[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))]!;
  const m = 2 * n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const P = g(x, y);
      const A = g(x, y - 1);
      const B = g(x + 1, y);
      const Cc = g(x - 1, y);
      const D = g(x, y + 1);
      out[2 * y * m + 2 * x] = Cc === A && Cc !== D && A !== B ? A : P;
      out[2 * y * m + 2 * x + 1] = A === B && A !== Cc && B !== D ? B : P;
      out[(2 * y + 1) * m + 2 * x] = D === Cc && D !== B && Cc !== A ? Cc : P;
      out[(2 * y + 1) * m + 2 * x + 1] = B === D && B !== A && D !== Cc ? D : P;
    }
  }
  return out;
}

function scale3x(src: Frame, n: number): Frame {
  const m = 3 * n;
  const out = new Uint8Array(m * m);
  const g = (x: number, y: number) => src[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))]!;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const A = g(x - 1, y - 1), B = g(x, y - 1), Cc = g(x + 1, y - 1);
      const D = g(x - 1, y), E = g(x, y), F = g(x + 1, y);
      const G = g(x - 1, y + 1), H = g(x, y + 1), I = g(x + 1, y + 1);
      const e = [E, E, E, E, E, E, E, E, E];
      if (B !== H && D !== F) {
        e[0] = D === B ? D : E;
        e[1] = (D === B && E !== Cc) || (B === F && E !== A) ? B : E;
        e[2] = B === F ? F : E;
        e[3] = (D === B && E !== G) || (D === H && E !== A) ? D : E;
        e[5] = (B === F && E !== I) || (H === F && E !== Cc) ? F : E;
        e[6] = D === H ? D : E;
        e[7] = (D === H && E !== I) || (H === F && E !== G) ? H : E;
        e[8] = H === F ? F : E;
      }
      for (let i = 0; i < 9; i++) out[(3 * y + Math.floor(i / 3)) * m + 3 * x + (i % 3)] = e[i]!;
    }
  }
  return out;
}

/** 2x2 묶음마다 가장 많은 색 (투명이 3칸 이상이면 투명) */
function half(src: Frame, n: number): Frame {
  const m = n / 2;
  const out = new Uint8Array(m * m);
  for (let y = 0; y < m; y++) {
    for (let x = 0; x < m; x++) {
      const cs = [src[2 * y * n + 2 * x]!, src[2 * y * n + 2 * x + 1]!, src[(2 * y + 1) * n + 2 * x]!, src[(2 * y + 1) * n + 2 * x + 1]!];
      const solid = cs.filter((c) => c);
      if (solid.length < 2) {
        out[y * m + x] = 0;
        continue;
      }
      const count = new Map<number, number>();
      for (const c of solid) count.set(c, (count.get(c) ?? 0) + 1);
      // 동점이면 윤곽선보다 색을 남겨 형태가 뭉개지지 않게
      out[y * m + x] = [...count].sort((a, b) => b[1] - a[1] || (a[0] === C.o ? 1 : b[0] === C.o ? -1 : 0))[0]![0];
    }
  }
  return out;
}

/** 가장 가까운 픽셀로 크기 바꾸기 (특수한 크기용 대비책) */
function nearestResize(src: Frame, from: number, to: number): Frame {
  const out = new Uint8Array(to * to);
  for (let y = 0; y < to; y++) {
    const sy = Math.min(from - 1, Math.floor(((y + 0.5) * from) / to));
    for (let x = 0; x < to; x++) out[y * to + x] = src[sy * from + Math.min(from - 1, Math.floor(((x + 0.5) * from) / to))]!;
  }
  return out;
}

/**
 * 16px 원본을 해상도 n으로.
 * 16의 배수는 Scale2x·Scale3x를 이어 붙이고 (32 = 2x, 96 = 2x·3x, 256 = 2x·2x·2x·2x),
 * 24처럼 16의 1.5배는 두 배 크기로 만든 뒤 절반으로 줄인다.
 */
function resample16(src: Frame, n: number): Frame {
  if (n === 16) return src;
  if (n === 8) return half(src, 16);
  if (n % 16 === 0) {
    let f = src;
    let size = 16;
    let k = n / 16;
    while (k % 2 === 0) {
      f = scale2x(f, size);
      size *= 2;
      k /= 2;
    }
    while (k % 3 === 0) {
      f = scale3x(f, size);
      size *= 3;
      k /= 3;
    }
    return k === 1 ? f : nearestResize(f, size, n);
  }
  if ((2 * n) % 16 === 0) return half(resample16(src, 2 * n), 2 * n);
  return nearestResize(src, 16, n);
}

// ─── 사람 ──────────────────────────────────────────────────────────────
// 왼쪽 절반(8칸)만 그리고 좌우 대칭으로 만든다.
// o 윤곽 h 머리 s 피부 e 눈 t 옷 T 옷 그림자 a 앞치마/장식 p 바지 b 신발
const PERSON_HALF = [
  '........',
  '.....ooo',
  '....ohhh',
  '...ohhhh',
  '...ohhss',
  '...ossse',
  '...ossss',
  '....osss',
  '...ootta',
  '..otTtta',
  '..osTtta',
  '..ootTta',
  '...oppTp',
  '....oppp',
  '....opp.',
  '....obb.',
];

type Hat = 'none' | 'cap' | 'crown' | 'helmet' | 'straw' | 'hood';

export interface PersonStyle {
  hair: ColorName;
  shirt: ColorName;
  shade: ColorName;
  pants: ColorName;
  /** 가슴 가운데 줄: 앞치마·장식 (없으면 옷 색) */
  accent?: ColorName;
  hat?: Hat;
  hatColor?: ColorName;
}

function personFrame16(st: PersonStyle, bob: boolean): Frame {
  const f = new Canvas(16);
  const map: Record<string, number> = {
    '.': 0, o: C.o, h: C[st.hair], s: C.s, e: C.o, t: C[st.shirt], T: C[st.shade],
    a: C[st.accent ?? st.shirt], p: C[st.pants], b: C.b,
  };
  PERSON_HALF.forEach((halfRow, y) => {
    const row = halfRow + [...halfRow].reverse().join('');
    [...row].forEach((ch, x) => {
      // 걷는 프레임: 다리 위쪽 몸통을 1px 내려 '통통' 움직임
      const yy = bob && y < 13 ? y + 1 : y;
      if (map[ch]) f.set(x, yy, map[ch]!);
    });
  });
  const dy = bob ? 1 : 0;
  const hc = C[st.hatColor ?? 'r'];
  const set = (x: number, y: number, c: number) => f.set(x, y + dy, c);
  switch (st.hat ?? 'none') {
    case 'cap':
      for (let x = 4; x <= 11; x++) set(x, 2, hc);
      for (let x = 5; x <= 10; x++) set(x, 1, hc);
      for (let x = 10; x <= 13; x++) set(x, 3, hc);
      break;
    case 'crown':
      for (let x = 4; x <= 11; x++) set(x, 1, C.y);
      for (const x of [4, 7, 8, 11]) set(x, 0, C.y);
      set(6, 1, C.r);
      set(9, 1, C.u);
      break;
    case 'helmet':
      for (let y = 1; y <= 4; y++) for (let x = 4; x <= 11; x++) set(x, y, y === 4 ? C.d : C.g);
      for (let x = 5; x <= 10; x++) set(x, 5, C.d);
      set(6, 5, C.o);
      set(9, 5, C.o);
      for (let x = 7; x <= 8; x++) set(x, 0, C.r);
      break;
    case 'straw':
      for (let x = 2; x <= 13; x++) set(x, 3, C.y);
      for (let x = 5; x <= 10; x++) {
        set(x, 1, C.y);
        set(x, 2, x % 2 ? C.O : C.y);
      }
      break;
    case 'hood':
      for (let y = 1; y <= 7; y++) {
        set(3, y, hc);
        set(12, y, hc);
      }
      for (let x = 4; x <= 11; x++) {
        set(x, 1, hc);
        set(x, 2, hc);
      }
      break;
    case 'none':
      break;
  }
  return f.px;
}

function person(st: PersonStyle): SpriteDef {
  const base = [personFrame16(st, false), personFrame16(st, true)];
  return { build: (n) => base.map((f) => resample16(f, n)), frameMs: 260, shadow: true };
}

// ─── 타일 (해상도별로 직접 그림) ───────────────────────────────────────

function tile(frames: ((n: number) => Canvas)[], frameMs = 600): SpriteDef {
  return { build: (n) => frames.map((f) => f(n).px), frameMs, shadow: false };
}

const grass = (seed: number) => (n: number) =>
  new Canvas(n).each((x, y) => {
    const r = hash(clump(x, n), clump(y, n), seed + n);
    if (r < 0.1) return C.D;
    if (seed % 3 === 0 && r < 0.13) return C.y;
    return C.G;
  });

const plankFloor = (n: number) => {
  const c = new Canvas(n);
  const h = Math.max(2, n / 4);
  return c.each((x, y) => {
    const row = Math.floor(y / h);
    if (y % h === h - 1) return C.b;
    const joint = Math.floor((row % 2 ? 0.25 : 0.75) * n);
    if (x === joint) return C.b;
    // 고해상도: 나뭇결
    if (n >= 32 && hash(Math.floor(x / 3), y, 7) < 0.12) return C.b;
    return hash(x, y, 7 + n) < 0.05 ? C.b : C.B;
  });
};

const stoneFloor = (n: number) => {
  const cell = Math.max(2, n / 2);
  return new Canvas(n).each((x, y) => {
    if (x % cell === cell - 1 || y % cell === cell - 1) return C.d;
    if (n >= 32 && (x % cell === 0 || y % cell === 0)) return C.w;
    return hash(x, y, 3 + n) < 0.08 ? C.d : C.g;
  });
};

const brickWall = (n: number) => {
  const h = Math.max(2, n / 4);
  const w = Math.max(4, n / 2);
  const top = Math.max(1, n / 8);
  return new Canvas(n).each((x, y) => {
    if (y < top) return C.o;
    const yy = y - top;
    if (yy % h === h - 1) return C.d;
    const off = Math.floor(yy / h) % 2 ? w / 2 : 0;
    if ((x + off) % w === w - 1) return C.d;
    if (n >= 32 && yy % h === 0) return C.O; // 벽돌 윗면 하이라이트
    return hash(x, y, 11 + n) < 0.1 ? C.b : C.r;
  });
};

const counter = (n: number) => {
  const k = n / TILE;
  const slat = Math.max(2, Math.round(5 * k));
  return new Canvas(n).each((x, y, _fx, fy) => {
    if (y === 0 || y === n - 1) return C.o;
    if (fy < 6) return y === Math.floor(6 * k) - 1 ? C.b : n >= 32 && y === 1 ? C.y : C.B;
    return x % slat === 0 ? C.o : C.b;
  });
};

const door = (n: number) => {
  const c = brickWall(n);
  const d = new Canvas(n).rect(3.5, 3.5, 12.5, 16, C.B).rect(7.75, 4, 8.25 + 0.5 / c.k, 16, C.b);
  d.rect(10, 9.5, 11, 10.5, C.y);
  d.outline();
  return c.over(d);
};

const dirt = (seed: number) => (n: number) =>
  new Canvas(n).each((x, y) => {
    const r = hash(clump(x, n), clump(y, n), seed + n);
    return r < 0.13 ? C.b : n >= 32 && r > 0.96 ? C.g : C.B;
  });

const water = (phase: number) => (n: number) => {
  const k = n / TILE;
  return new Canvas(n).each((x, y, fx, fy) => {
    const band = Math.floor(fy + phase) % 4 === 0;
    const seg = (Math.floor(fx + fy * 2 + phase * 3) % 8) < 2;
    if (band && seg && (k < 2 || y % Math.round(k) === 0)) return C.U;
    return hash(clump(x, n), clump(y, n), 5 + n) < 0.03 ? C.U : C.u;
  });
};

const field = (n: number) => {
  const h = Math.max(2, n / 4);
  const k = n / TILE;
  return new Canvas(n).each((x, y, fx) => {
    const yy = y % h;
    if (yy === h - 1) return C.b;
    const col = Math.floor(fx) % 3 === 1;
    if (col && yy < h / 2) return hash(Math.floor(fx), Math.floor(y / h), 2) < 0.5 ? C.G : C.y;
    if (col && yy < h - 1 && k >= 2 && x % Math.round(k) === 0) return C.D;
    return C.B;
  });
};

const tree = (n: number) => {
  const base = grass(4)(n);
  const top = new Canvas(n).each((x, y, fx, fy) => {
    const d = (fx - 8) ** 2 / 36 + (fy - 6) ** 2 / 25;
    if (d < 1) {
      // 위·왼쪽이 밝은 잎
      const light = fx + fy < 13 && hash(x, y, 9 + n) < 0.5;
      return light ? C.G : hash(x, y, 19 + n) < 0.25 ? C.G : C.D;
    }
    if (fx >= 7 && fx < 9 && fy >= 10 && fy < 15) return C.b;
    return undefined;
  });
  return base.over(top.outline());
};

const mountain = (n: number) => {
  const base = grass(8)(n);
  const m = new Canvas(n).each((_x, _y, fx, fy) => {
    if (fy < 2 || fy >= 15) return undefined;
    const hw = (fy - 2) * 0.55;
    if (Math.abs(fx - 8) >= hw) return undefined;
    if (fy < 5) return C.w;
    return fx < 8 ? C.g : C.d;
  });
  return base.over(m.outline());
};

const table = (n: number) => {
  const base = plankFloor(n);
  const t = new Canvas(n).each((_x, _y, fx, fy) => ((fx - 8) ** 2 + (fy - 8) ** 2 < 20 ? C.b : undefined));
  t.rect(5.5, 5.5, 7, 7, C.w).rect(9, 8, 10.5, 9.5, C.w);
  return base.over(t.outline());
};

const plant = (n: number) => {
  const base = plankFloor(n);
  const p = new Canvas(n).rect(5.5, 10, 10.5, 14.5, C.O);
  p.each((x, y, fx, fy) => {
    if (fy >= 2 && fy < 10 && Math.abs(fx - 8) < 6 - fy / 3 && hash(x, y, 13 + n) < 0.6) return Math.floor(fy) % 2 ? C.G : C.D;
    return undefined;
  });
  return base.over(p.outline());
};

// ─── 건물 (엔티티용) ───────────────────────────────────────────────────

function castle(flag: number): SpriteDef {
  const draw = (n: number) => {
    const c = new Canvas(n);
    // 탑 두 개와 본관
    c.rect(1.5, 3, 5, 15, C.g).rect(11, 3, 14.5, 15, C.g).rect(4.5, 7, 11.5, 15, C.g);
    // 성가퀴
    for (const x0 of [1.5, 3.5, 11, 13]) c.rect(x0, 1.5, x0 + 1.2, 3, C.g);
    for (let x0 = 4.5; x0 < 11.5; x0 += 2) c.rect(x0, 5.5, x0 + 1, 7, C.g);
    // 그늘·문·창
    c.rect(4, 3, 5, 15, C.d).rect(13.5, 3, 14.5, 15, C.d);
    c.rect(6.5, 10.5, 9.5, 15, C.b).rect(7.5, 10, 8.5, 10.5, C.b);
    c.rect(2.75, 6, 3.75, 7.5, C.o).rect(12.25, 6, 13.25, 7.5, C.o);
    // 깃발
    c.rect(7.6, 0.5, 8.4, 6, C.d).rect(8.4, 0.5, 11, 2.5, flag);
    return c.outline();
  };
  return { build: (n) => [draw(n).px], frameMs: 1000, shadow: true };
}

function house(roof: number, wall: number): SpriteDef {
  const draw = (n: number) => {
    const c = new Canvas(n);
    c.each((_x, _y, fx, fy) => (fy >= 2 && fy < 9 && Math.abs(fx - 8) < fy - 1 ? roof : undefined));
    c.each((_x, _y, fx, fy) => (fy >= 7.5 && fy < 8.5 && Math.abs(fx - 8) < fy - 1 ? C.o : undefined));
    c.rect(3.5, 8.5, 12.5, 15, wall);
    c.rect(7, 11, 9, 15, C.b);
    c.rect(4.5, 10, 6, 11.5, C.y).rect(10, 10, 11.5, 11.5, C.y);
    return c.outline();
  };
  return { build: (n) => [draw(n).px], frameMs: 1000, shadow: true };
}

// ─── 라이브러리 ────────────────────────────────────────────────────────

export const SPRITES: Record<string, SpriteDef> = {
  // 사람
  customer: person({ hair: 'b', shirt: 'u', shade: 'd', pants: 'd' }),
  customer_b: person({ hair: 'o', shirt: 'O', shade: 'r', pants: 'b' }),
  barista: person({ hair: 'o', shirt: 'w', shade: 'g', pants: 'o', accent: 'b', hat: 'cap', hatColor: 'G' }),
  peasant: person({ hair: 'b', shirt: 'G', shade: 'D', pants: 'b', hat: 'straw' }),
  merchant: person({ hair: 'o', shirt: 'O', shade: 'b', pants: 'b', accent: 'y' }),
  knight: person({ hair: 'b', shirt: 'g', shade: 'd', pants: 'd', accent: 'u', hat: 'helmet' }),
  scholar: person({ hair: 'g', shirt: 'u', shade: 'd', pants: 'd', hat: 'hood', hatColor: 'u' }),
  lord: person({ hair: 'b', shirt: 'p', shade: 'd', pants: 'd', accent: 'y' }),
  king: person({ hair: 'O', shirt: 'r', shade: 'p', pants: 'd', accent: 'y', hat: 'crown' }),
  hero: person({ hair: 'O', shirt: 'r', shade: 'b', pants: 'b', accent: 'w' }),

  // 건물
  castle: castle(C.r),
  castle_blue: castle(C.u),
  village: house(C.r, C.B),
  village_blue: house(C.u, C.B),
  farm: house(C.y, C.B),

  // 타일
  grass: tile([grass(1)]),
  grass2: tile([grass(3)]),
  dirt: tile([dirt(1)]),
  road: tile([dirt(6)]),
  water: tile([water(0), water(1)]),
  field: tile([field]),
  tree: tile([tree]),
  mountain: tile([mountain]),
  floor: tile([plankFloor]),
  stone: tile([stoneFloor]),
  wall: tile([brickWall]),
  counter: tile([counter]),
  door: tile([door]),
  table: tile([table]),
  plant: tile([plant]),
};

/** 정의되지 않은 키를 위한 대체 그림: 보라색 체크무늬 */
export const MISSING: SpriteDef = tile([(n) => new Canvas(n).each((_x, _y, fx, fy) => ((Math.floor(fx / 4) + Math.floor(fy / 4)) % 2 ? C.p : C.o))]);

// ─── 사용자 에셋 등록 ──────────────────────────────────────────────────

const CUSTOM = new Map<string, SpriteDef>();
let overrides: Record<string, string> = {};
let version = 0;

/** 바뀔 때마다 증가 (렌더러 캐시 무효화) */
export function spriteVersion(): number {
  return version;
}

/** 고정 크기·자체 팔레트를 가진 사용자 스프라이트 */
export function customSprite(opts: {
  size: number;
  palette: readonly (string | null)[];
  frames: Frame[];
  frameMs?: number;
  shadow?: boolean;
}): SpriteDef {
  return {
    build: () => opts.frames,
    palette: opts.palette,
    size: opts.size,
    frameMs: opts.frameMs ?? 260,
    shadow: opts.shadow ?? false,
  };
}

/** 사용자 스프라이트 전체를 교체한다 */
export function setCustomSprites(defs: Record<string, SpriteDef>): void {
  CUSTOM.clear();
  for (const [k, d] of Object.entries(defs)) CUSTOM.set(k, d);
  version++;
}

/** 기본 스프라이트를 다른 스프라이트로 바꿔 그린다. 예: { hero: 'my_arin' } */
export function setSpriteOverrides(map: Record<string, string>): void {
  overrides = { ...map };
  version++;
}

export function spriteOverrides(): Readonly<Record<string, string>> {
  return overrides;
}

/** 교체 규칙을 적용한 스프라이트 정의 */
export function getSprite(key: string): SpriteDef {
  const k = overrides[key] ?? key;
  return CUSTOM.get(k) ?? SPRITES[k] ?? MISSING;
}

export function customSpriteKeys(): string[] {
  return [...CUSTOM.keys()];
}

/** 테스트·도구용: 해상도 n에서 스프라이트 프레임 */
export function buildSprite(key: string, n: number): Frame[] {
  return getSprite(key).build(n);
}
