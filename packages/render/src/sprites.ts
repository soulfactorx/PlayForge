/**
 * 최소 도트 스타일: 16px 타일, 공통 16색 팔레트.
 * 스프라이트는 이미지 파일 없이 코드로 생성한다 (3단계 도트 변환기가 생기면 교체·추가 가능).
 * 이 파일은 DOM을 쓰지 않는다: 각 프레임은 팔레트 인덱스 배열이다.
 */

export const TILE = 16;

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

/** 16x16 팔레트 인덱스 */
export type Frame = Uint8Array;

export interface SpriteDef {
  frames: Frame[];
  /** 프레임당 ms (애니메이션) */
  frameMs: number;
  /** 단색 실루엣 대신 바닥 그림자를 그릴지 */
  shadow: boolean;
}

function blank(): Frame {
  return new Uint8Array(TILE * TILE);
}

function set(f: Frame, x: number, y: number, c: number): void {
  if (x >= 0 && y >= 0 && x < TILE && y < TILE) f[y * TILE + x] = c;
}

function get(f: Frame, x: number, y: number): number {
  return x >= 0 && y >= 0 && x < TILE && y < TILE ? f[y * TILE + x]! : 0;
}

/** 위치마다 고정된 의사 난수 (같은 입력이면 같은 무늬) */
function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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

type Hat = 'none' | 'cap' | 'crown' | 'helmet' | 'straw' | 'hood' | 'bald';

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

function personFrame(st: PersonStyle, bob: boolean): Frame {
  const f = blank();
  const map: Record<string, number> = {
    '.': 0, o: C.o, h: C[st.hair], s: C.s, e: C.o, t: C[st.shirt], T: C[st.shade],
    a: C[st.accent ?? st.shirt], p: C[st.pants], b: C.b,
  };
  PERSON_HALF.forEach((half, y) => {
    const row = half + [...half].reverse().join('');
    [...row].forEach((ch, x) => {
      // 걷는 프레임: 다리 위쪽 몸통을 1px 내려 '통통' 움직임
      const yy = bob && y < 13 ? y + 1 : y;
      if (map[ch]) set(f, x, yy, map[ch]!);
    });
  });
  const dy = bob ? 1 : 0;
  const hc = C[st.hatColor ?? 'r'];
  switch (st.hat ?? 'none') {
    case 'cap':
      for (let x = 4; x <= 11; x++) set(f, x, 2 + dy, hc);
      for (let x = 5; x <= 10; x++) set(f, x, 1 + dy, hc);
      for (let x = 10; x <= 13; x++) set(f, x, 3 + dy, hc);
      break;
    case 'crown':
      for (let x = 4; x <= 11; x++) set(f, x, 1 + dy, C.y);
      for (const x of [4, 7, 8, 11]) set(f, x, 0 + dy, C.y);
      set(f, 6, 1 + dy, C.r);
      set(f, 9, 1 + dy, C.u);
      break;
    case 'helmet':
      for (let y = 1; y <= 4; y++) for (let x = 4; x <= 11; x++) set(f, x, y + dy, y === 4 ? C.d : C.g);
      for (let x = 5; x <= 10; x++) set(f, x, 5 + dy, C.d);
      set(f, 6, 5 + dy, C.o);
      set(f, 9, 5 + dy, C.o);
      for (let x = 7; x <= 8; x++) set(f, x, 0 + dy, C.r);
      break;
    case 'straw':
      for (let x = 2; x <= 13; x++) set(f, x, 3 + dy, C.y);
      for (let x = 5; x <= 10; x++) {
        set(f, x, 1 + dy, C.y);
        set(f, x, 2 + dy, C.y);
      }
      for (let x = 5; x <= 10; x++) set(f, x, 2 + dy, x % 2 ? C.O : C.y);
      break;
    case 'hood':
      for (let y = 1; y <= 7; y++) {
        set(f, 3, y + dy, hc);
        set(f, 12, y + dy, hc);
      }
      for (let x = 4; x <= 11; x++) {
        set(f, x, 1 + dy, hc);
        set(f, x, 2 + dy, hc);
      }
      break;
    case 'bald':
      for (let y = 2; y <= 3; y++) for (let x = 5; x <= 10; x++) if (get(f, x, y + dy) === C[st.hair]) set(f, x, y + dy, C.s);
      break;
    case 'none':
      break;
  }
  return f;
}

function person(st: PersonStyle): SpriteDef {
  return { frames: [personFrame(st, false), personFrame(st, true)], frameMs: 260, shadow: true };
}

// ─── 타일 ──────────────────────────────────────────────────────────────

function fill(fn: (x: number, y: number) => number): Frame {
  const f = blank();
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) f[y * TILE + x] = fn(x, y);
  return f;
}

function tile(...frames: Frame[]): SpriteDef {
  return { frames, frameMs: 600, shadow: false };
}

const grass = (seed: number) =>
  fill((x, y) => {
    const r = hash(x, y, seed);
    return r < 0.1 ? C.D : r < 0.13 && seed % 3 === 0 ? C.y : C.G;
  });

const plankFloor = () =>
  fill((x, y) => {
    if (y % 4 === 3) return C.b;
    const joint = (Math.floor(y / 4) % 2 ? 4 : 12) === x;
    return joint ? C.b : hash(x, y, 7) < 0.08 ? C.b : C.B;
  });

const stoneFloor = () =>
  fill((x, y) => (x % 8 === 7 || y % 8 === 7 ? C.d : hash(x, y, 3) < 0.1 ? C.d : C.g));

const brickWall = () =>
  fill((x, y) => {
    if (y < 2) return C.o;
    if (y % 4 === 1) return C.d;
    const off = Math.floor(y / 4) % 2 ? 4 : 0;
    if ((x + off) % 8 === 7) return C.d;
    return hash(x, y, 11) < 0.12 ? C.b : C.r;
  });

const counter = () =>
  fill((x, y) => {
    if (y < 1 || y > 14) return C.o;
    if (y < 6) return y === 5 ? C.b : C.B;
    return x % 5 === 0 ? C.o : C.b;
  });

const door = () => {
  const f = brickWall();
  for (let y = 3; y < 16; y++) for (let x = 3; x < 13; x++) set(f, x, y, x === 3 || x === 12 || y === 3 ? C.o : C.B);
  for (let y = 4; y < 16; y++) set(f, 8, y, C.b);
  set(f, 10, 10, C.y);
  return f;
};

const dirt = (seed: number) => fill((x, y) => (hash(x, y, seed) < 0.15 ? C.b : C.B));

const water = (phase: number) =>
  fill((x, y) => {
    const wave = (x + y * 2 + phase * 3) % 8 === 0 && y % 4 === phase % 4;
    return wave ? C.U : hash(x, y, 5) < 0.05 ? C.U : C.u;
  });

const field = () =>
  fill((x, y) => {
    if (y % 4 === 3) return C.b;
    if (y % 4 === 1 && x % 3 === 1) return hash(x, y, 2) < 0.5 ? C.G : C.y;
    if (y % 4 === 0 && x % 3 === 1) return C.D;
    return C.B;
  });

const tree = () => {
  const f = grass(4);
  for (let y = 1; y < 12; y++) {
    for (let x = 2; x < 14; x++) {
      const d = (x - 7.5) ** 2 / 36 + (y - 6) ** 2 / 25;
      if (d < 1) set(f, x, y, d > 0.75 ? C.o : hash(x, y, 9) < 0.3 ? C.G : C.D);
    }
  }
  for (let y = 11; y < 15; y++) for (let x = 7; x < 9; x++) set(f, x, y, C.b);
  return f;
};

const mountain = () => {
  const f = grass(8);
  for (let y = 2; y < 15; y++) {
    const half = Math.floor((y - 2) * 0.55);
    for (let x = 8 - half; x <= 7 + half; x++) {
      const edge = x === 8 - half || x === 7 + half || y === 14;
      set(f, x, y, edge ? C.o : y < 5 ? C.w : x < 8 ? C.g : C.d);
    }
  }
  return f;
};

const table = () => {
  const f = plankFloor();
  for (let y = 3; y < 13; y++) {
    for (let x = 3; x < 13; x++) {
      const d = (x - 7.5) ** 2 + (y - 7.5) ** 2;
      if (d < 26) set(f, x, y, d > 18 ? C.o : C.b);
    }
  }
  set(f, 6, 6, C.w);
  set(f, 9, 8, C.w);
  return f;
};

const plant = () => {
  const f = plankFloor();
  for (let y = 10; y < 15; y++) for (let x = 5; x < 11; x++) set(f, x, y, x === 5 || x === 10 || y === 14 ? C.o : C.O);
  for (let y = 2; y < 10; y++) {
    for (let x = 3; x < 13; x++) if (hash(x, y, 13) < 0.55 && Math.abs(x - 7.5) < 6 - y / 3) set(f, x, y, y % 2 ? C.G : C.D);
  }
  return f;
};

// ─── 건물 (엔티티용) ───────────────────────────────────────────────────

function building(roof: number, wall: number, opts: { towers?: boolean; flag?: number }): SpriteDef {
  const f = blank();
  if (opts.towers) {
    for (const tx of [1, 11]) {
      for (let y = 2; y < 15; y++) for (let x = tx; x < tx + 4; x++) set(f, x, y, x === tx || x === tx + 3 || y === 2 ? C.o : wall);
      for (let x = tx; x < tx + 4; x += 2) set(f, x, 1, C.o);
    }
    for (let y = 6; y < 15; y++) for (let x = 4; x < 12; x++) set(f, x, y, y === 6 ? C.o : wall);
    for (let x = 4; x < 12; x += 2) set(f, x, 5, C.o);
    for (let y = 10; y < 15; y++) for (let x = 6; x < 10; x++) set(f, x, y, y === 10 ? C.o : C.b);
    if (opts.flag) {
      for (let y = 0; y < 5; y++) set(f, 7, y, C.o);
      for (let y = 0; y < 3; y++) for (let x = 8; x < 11; x++) set(f, x, y, opts.flag);
    }
  } else {
    for (let y = 2; y < 9; y++) {
      const half = y - 1;
      for (let x = 8 - half; x < 8 + half; x++) set(f, x, y, x === 8 - half || x === 7 + half ? C.o : roof);
    }
    for (let y = 9; y < 15; y++) for (let x = 3; x < 13; x++) set(f, x, y, x === 3 || x === 12 || y === 14 ? C.o : wall);
    for (let y = 11; y < 15; y++) for (let x = 7; x < 9; x++) set(f, x, y, C.b);
    set(f, 5, 11, C.y);
    set(f, 10, 11, C.y);
  }
  // 아래 윤곽
  for (let x = 0; x < TILE; x++) if (get(f, x, 14) && !get(f, x, 15)) set(f, x, 15, C.o);
  return { frames: [f], frameMs: 1000, shadow: true };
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
  castle: building(C.r, C.g, { towers: true, flag: C.r }),
  castle_blue: building(C.u, C.g, { towers: true, flag: C.u }),
  village: building(C.r, C.B, {}),
  village_blue: building(C.u, C.B, {}),
  farm: building(C.y, C.B, {}),

  // 타일
  grass: tile(grass(1)),
  grass2: tile(grass(3)),
  dirt: tile(dirt(1)),
  road: tile(dirt(6)),
  water: tile(water(0), water(1)),
  field: tile(field()),
  tree: tile(tree()),
  mountain: tile(mountain()),
  floor: tile(plankFloor()),
  stone: tile(stoneFloor()),
  wall: tile(brickWall()),
  counter: tile(counter()),
  door: tile(door()),
  table: tile(table()),
  plant: tile(plant()),
};

/** 정의되지 않은 키를 위한 대체 그림: 보라색 체크무늬 */
export const MISSING: SpriteDef = tile(fill((x, y) => ((x >> 2) + (y >> 2)) % 2 ? C.p : C.o));
