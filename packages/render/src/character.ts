/**
 * 캐릭터 틀 라이브러리 (기본 그림체: 32px, 2.5등신).
 *
 * 부위를 고르고 색을 정하면 4방향 x 대기·걷기·행동 애니메이션 프레임을 만든다.
 * 그림은 좌표를 직접 찍지 않고 도형(타원·다각형·굵은 선)을 쌓은 뒤
 * 자동 명암(왼쪽 위 빛)과 자동 외곽선을 입힌다. 소지품은 각도대로 회전한다.
 *
 * DOM을 쓰지 않는다: 결과는 32x32 팔레트 인덱스 배열과 팔레트.
 */
import { mix, ramp, type Ramp } from './color.js';

// ─── 부위 목록 ─────────────────────────────────────────────────────────

export const HAIR_STYLES = {
  short: '짧은 머리', sidepart: '옆 가르마', spiky: '삐죽 머리', curly: '곱슬', mohawk: '모히칸', bob: '단발',
  long: '긴 생머리', ponytail: '포니테일', braid: '한 갈래 땋은 머리', twintails: '양갈래', bun: '똥머리',
  buzz: '까까머리', bald: '대머리',
} as const;
export const GENDERS = { neutral: '구분 없음', male: '남성', female: '여성' } as const;
export const BODIES = { normal: '보통', slim: '마른', sturdy: '건장한', child: '어린이' } as const;
export const BROWS = { thin: '얇은 눈썹', thick: '짙은 눈썹', angry: '치켜뜬 눈썹', worried: '처진 눈썹', none: '없음' } as const;
export const NOSES = { none: '없음', dot: '점', line: '콧대' } as const;
export const MOUTHS = { neutral: '기본', smile: '미소', grin: '활짝 (이)', open: '벌린 입', cat: '고양이 입', frown: '시무룩' } as const;
export const BEARDS = { none: '없음', mustache: '콧수염', beard: '턱수염', stubble: '수염 자국' } as const;
export const GLASSES = { none: '없음', round: '동그란 안경', square: '네모 안경', shades: '선글라스' } as const;
export const HATS = {
  none: '없음', wizard: '고깔모자', crown: '왕관', helmet: '기사 투구', viking: '뿔 투구', straw: '밀짚모자',
  cap: '모자 (챙)', beret: '베레모', bandana: '두건', hood: '후드',
} as const;
export const EARS = {
  none: '없음', elf: '엘프 귀', cat: '고양이 귀', bunny: '토끼 귀', horns: '작은 뿔', halo: '천사 고리',
} as const;
export const OUTFITS = {
  tunic: '평상복', robe: '로브', dress: '드레스', armor: '갑옷', coat: '코트', apron: '앞치마',
} as const;
export const ITEMS = {
  none: '없음', sword: '검', staff: '지팡이', spear: '창', axe: '도끼', wand: '마법봉',
  bow: '활', shield: '방패', book: '책', lantern: '랜턴',
} as const;
export const WINGS = { none: '없음', angel: '천사 날개', bat: '박쥐 날개', fairy: '요정 날개', dragon: '용 날개' } as const;
export const TAILS = { none: '없음', cat: '고양이 꼬리', fox: '여우 꼬리', devil: '악마 꼬리', lizard: '용 꼬리', bunny: '토끼 꼬리' } as const;
export const EYES = {
  shine: '반짝 눈', round: '큰 눈', sharp: '날카로운 눈', dot: '점 눈', happy: '웃는 눈', sleepy: '졸린 눈',
} as const;

export type HairStyle = keyof typeof HAIR_STYLES;
export type Hat = keyof typeof HATS;
export type Ears = keyof typeof EARS;
export type Outfit = keyof typeof OUTFITS;
export type Item = keyof typeof ITEMS;
export type Wings = keyof typeof WINGS;
export type Tail = keyof typeof TAILS;
export type EyeStyle = keyof typeof EYES;
export type Gender = keyof typeof GENDERS;
export type Body = keyof typeof BODIES;
export type Brows = keyof typeof BROWS;
export type Nose = keyof typeof NOSES;
export type Mouth = keyof typeof MOUTHS;
export type Beard = keyof typeof BEARDS;
export type Glasses = keyof typeof GLASSES;

export interface CharacterSpec {
  /** 성별: 여성은 속눈썹과 잘록한 허리, 남성은 넓은 어깨 */
  gender: Gender;
  body: Body;
  brows: Brows;
  nose: Nose;
  mouth: Mouth;
  beard: Beard;
  glasses: Glasses;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eyes: string;
  eyeStyle: EyeStyle;
  blush: boolean;
  hat: Hat;
  hatColor: string;
  ears: Ears;
  /** 귀·뿔 색 (고양이·토끼 귀는 보통 머리색) */
  earColor: string;
  outfit: Outfit;
  outfitColor: string;
  /** 허리띠·장식·안감 */
  accent: string;
  pants: string;
  shoes: string;
  boots: boolean;
  cape: boolean;
  capeColor: string;
  item: Item;
  /** 보석·방패 문양·책 표지 */
  itemColor: string;
  wings: Wings;
  wingColor: string;
  tail: Tail;
  tailColor: string;
}

export const DEFAULT_CHARACTER: CharacterSpec = {
  gender: 'neutral', body: 'normal', brows: 'thin', nose: 'none', mouth: 'neutral', beard: 'none', glasses: 'none',
  skin: '#f2c79a', hair: '#6b4a32', hairStyle: 'short', eyes: '#2a2233', eyeStyle: 'shine', blush: true,
  hat: 'none', hatColor: '#c8403c', ears: 'none', earColor: '#6b4a32',
  outfit: 'tunic', outfitColor: '#3e6ec8', accent: '#f2d45c', pants: '#55536a', shoes: '#6b4a32', boots: false,
  cape: false, capeColor: '#c8403c', item: 'none', itemColor: '#86bce8',
  wings: 'none', wingColor: '#f4f0e8', tail: 'none', tailColor: '#6b4a32',
};

export type Direction = 'down' | 'up' | 'left' | 'right';
export type AnimName = 'idle' | 'walk' | 'action';
export const DIRECTIONS: Direction[] = ['down', 'left', 'right', 'up'];
export const ANIMS: Record<AnimName, { label: string; ms: number }> = {
  idle: { label: '대기', ms: 480 },
  walk: { label: '걷기', ms: 140 },
  action: { label: '행동', ms: 130 },
};

// ─── 그리기 도구 ───────────────────────────────────────────────────────

const S = 32;
const OUTLINE = '#1e1a28';
const WOOD = '#8a5a34';
const STEEL = '#c9cdd6';
const GOLD = '#f2c94c';
const PINK = '#f08ca0';

type Mask = Uint8Array;
type Pt = [number, number];

function maskOf(fn: (x: number, y: number) => boolean): Mask {
  const m = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (fn(x + 0.5, y + 0.5)) m[y * S + x] = 1;
  return m;
}

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  maskOf((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);

/** 정수 칸 x0..x1, y0..y1 (양 끝 포함) */
const rect = (x0: number, y0: number, x1: number, y1: number) =>
  maskOf((x, y) => x >= x0 && x <= x1 + 1 && y >= y0 && y <= y1 + 1);

function poly(pts: Pt[]): Mask {
  return maskOf((x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!;
      const [xj, yj] = pts[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

/** 꺾인 선을 굵기 w로 */
function stroke(pts: Pt[], w: number): Mask {
  const r2 = (w / 2) ** 2;
  return maskOf((x, y) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[i + 1]!;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
      if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= r2) return true;
    }
    return pts.length === 1 && (x - pts[0]![0]) ** 2 + (y - pts[0]![1]) ** 2 <= r2;
  });
}

const or = (...ms: Mask[]) => maskOf((x, y) => ms.some((m) => m[Math.floor(y) * S + Math.floor(x)]));
const and = (a: Mask, b: Mask) => maskOf((x, y) => !!a[Math.floor(y) * S + Math.floor(x)] && !!b[Math.floor(y) * S + Math.floor(x)]);
const minus = (a: Mask, b: Mask) => maskOf((x, y) => !!a[Math.floor(y) * S + Math.floor(x)] && !b[Math.floor(y) * S + Math.floor(x)]);
const where = (fn: (x: number, y: number) => boolean) => maskOf((x, y) => fn(Math.floor(x), Math.floor(y)));
const flipX = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [31 - x, y]);

type Shading = 'volume' | 'flat' | 'far' | 'soft';

/** 공유 팔레트에 색을 모으는 프레임 한 장 */
class Paint {
  readonly px = new Uint8Array(S * S);

  constructor(private readonly pal: PaletteBuilder) {}

  set(x: number, y: number, hex: string): void {
    if (x >= 0 && y >= 0 && x < S && y < S) this.px[y * S + x] = this.pal.idx(hex);
  }

  /**
   * 도형을 칠한다. volume: 아래·오른쪽 가장자리는 그늘, 위·왼쪽은 밝게.
   * far: 뒤쪽(먼 팔·다리)이라 전체를 한 단계 어둡게.
   */
  fill(m: Mask, color: string | Ramp, mode: Shading = 'volume'): void {
    const r = typeof color === 'string' ? ramp(color) : color;
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && m[y * S + x] === 1;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        if (!m[y * S + x]) continue;
        let c = r.base;
        if (mode === 'far') c = at(x + 1, y) && at(x, y + 1) ? r.shade : r.dark;
        else if (mode === 'volume' || mode === 'soft') {
          if (!at(x + 1, y) || !at(x, y + 1)) c = r.shade;
          else if (mode === 'volume' && (!at(x - 1, y) || !at(x, y - 1))) c = r.light;
        }
        this.px[y * S + x] = this.pal.idx(c);
      }
    }
  }

  /** 칠해진 곳 바깥 1px에 외곽선 */
  outline(): void {
    const o = this.pal.idx(OUTLINE);
    const add: number[] = [];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        if (this.px[y * S + x]) continue;
        const n = [x > 0 && this.px[y * S + x - 1], x < S - 1 && this.px[y * S + x + 1],
          y > 0 && this.px[(y - 1) * S + x], y < S - 1 && this.px[(y + 1) * S + x]];
        if (n.some((v) => v && v !== o)) add.push(y * S + x);
      }
    }
    for (const i of add) this.px[i] = o;
  }

  mirrored(): Uint8Array {
    const out = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = this.px[y * S + (S - 1 - x)]!;
    return out;
  }
}

class PaletteBuilder {
  readonly colors: (string | null)[] = [null];
  private readonly map = new Map<string, number>();

  idx(hex: string): number {
    const k = hex.toLowerCase();
    let i = this.map.get(k);
    if (i === undefined) {
      i = this.colors.length;
      this.colors.push(k);
      this.map.set(k, i);
    }
    return i;
  }
}

// ─── 자세 ──────────────────────────────────────────────────────────────

interface Pose {
  /** 몸통·머리 위아래 (−1 = 위로) */
  by: number;
  /** 다리 들기 (정면·뒷면) */
  liftL: number;
  liftR: number;
  /** 팔 흔들기 (정면: 위아래, 옆: 앞뒤) */
  armL: number;
  armR: number;
  /** 옆모습 보폭 */
  stride: number;
  wing: number;
  tail: number;
  /** 소지품 각도 (도, 화면 기준: −90 = 위). null = 기본 */
  angle: number | null;
  /** 손 올리기 */
  raise: number;
  swoosh: boolean;
}

const P = (p: Partial<Pose>): Pose => ({
  by: 0, liftL: 0, liftR: 0, armL: 0, armR: 0, stride: 0, wing: 0, tail: 0, angle: null, raise: 0, swoosh: false, ...p,
});

const POSES: Record<AnimName, Pose[]> = {
  idle: [P({}), P({ by: 1, wing: 1, tail: 1 })],
  walk: [
    P({ stride: 2, armL: 1, armR: -1, tail: 0 }),
    P({ by: -1, liftL: 2, armL: 0, armR: 0, wing: 1, tail: 1 }),
    P({ stride: -2, armL: -1, armR: 1, tail: 2 }),
    P({ by: -1, liftR: 2, wing: 1, tail: 1 }),
  ],
  action: [
    P({ angle: -150, raise: 4, by: -1 }),
    P({ angle: 15, raise: -1, by: 1, swoosh: true }),
    P({ angle: -45, raise: 1 }),
  ],
};

// ─── 체형 ──────────────────────────────────────────────────────────────

/** 체형별 몸 치수 (32px 기준). 머리 크기는 같고 몸통·팔·다리가 달라진다 */
interface Geo {
  /** 정면 몸통 x 범위 */
  tx0: number;
  tx1: number;
  /** 옆모습 몸통 x 범위 */
  sx0: number;
  sx1: number;
  /** 정면 어깨(팔 시작) x */
  armL: number;
  armR: number;
  /** 정면 다리 시작 x와 폭 */
  legL: number;
  legR: number;
  legW: number;
  /** 머리를 아래로 (어린이) */
  headDy: number;
  /** 몸통 위쪽을 아래로 (어린이: 몸통이 짧다) */
  bodyDy: number;
}

function geometry(s: CharacterSpec): Geo {
  const g: Geo = { tx0: 11, tx1: 20, sx0: 12, sx1: 19, armL: 9.7, armR: 21.3, legL: 12, legR: 17, legW: 3, headDy: 0, bodyDy: 0 };
  switch (s.body) {
    case 'slim':
      return { ...g, tx0: 12, tx1: 19, sx0: 13, sx1: 18, armL: 10.7, armR: 20.3, legL: 13, legR: 17, legW: 2 };
    case 'sturdy':
      return { ...g, tx0: 10, tx1: 21, sx0: 11, sx1: 20, armL: 8.6, armR: 22.4, legL: 11, legR: 17, legW: 4 };
    case 'child':
      return { ...g, tx0: 12, tx1: 19, sx0: 13, sx1: 18, armL: 10.6, armR: 20.4, legL: 12, legR: 17, legW: 3, headDy: 2, bodyDy: 3 };
    default:
      return g;
  }
}

// ─── 부위 그리기 ───────────────────────────────────────────────────────

type View = 'down' | 'up' | 'side';

interface Ctx {
  p: Paint;
  s: CharacterSpec;
  v: View;
  pose: Pose;
  /** 머리 중심 x */
  cx: number;
  /** 머리 위아래 위치 (자세 + 체형) */
  hb: number;
  g: Geo;
}

const head = (c: Ctx) => ellipse(c.cx, 10.5 + c.hb, c.v === 'side' ? 7.3 : 7.6, 7.2);

function hairMasks(c: Ctx): { front: Mask; back: Mask } {
  const { s, v, cx } = c;
  const by = c.hb;
  const H = head(c);
  const none = new Uint8Array(S * S);
  if (s.hairStyle === 'bald') return { front: none, back: none };
  if (v === 'up') {
    let m = s.hairStyle === 'buzz' ? and(H, where((_x, y) => y < 13 + by)) : H;
    const back: Mask[] = [];
    if (s.hairStyle === 'long') m = or(m, rect(8, 10 + by, 23, 23));
    if (s.hairStyle === 'bob') m = or(m, and(ellipse(cx, 10.5 + by, 8.6, 8), where((_x, y) => y < 17 + by)));
    if (s.hairStyle === 'ponytail') m = or(m, stroke([[15.5, 8 + by], [15.5, 15 + by], [16.5, 21 + by]], 3.2));
    if (s.hairStyle === 'twintails') back.push(ellipse(5.5, 14 + by, 2.3, 6), ellipse(25.5, 14 + by, 2.3, 6));
    if (s.hairStyle === 'bun') m = or(m, ellipse(cx, 2.5 + by, 3, 2.5));
    if (s.hairStyle === 'spiky') m = or(m, spikes(cx, by));
    if (s.hairStyle === 'curly') m = or(m, curls(cx, by, 'up'));
    if (s.hairStyle === 'mohawk') m = or(and(H, where((x, y) => y < 9 + by && x >= 13 && x <= 18)), rect(14, 0 + by, 17, 8 + by));
    if (s.hairStyle === 'braid') m = or(m, braid([[15.5, 12 + by], [15.5, 18 + by], [16, 24 + by]]));
    return { front: m, back: or(...back, none) };
  }
  if (v === 'down') {
    const top = and(H, where((_x, y) => y < 9 + by));
    const sides = and(H, where((x, y) => (x <= 9 || x >= 22) && y < 12 + by));
    const fringe = and(H, where((x, y) => y === 9 + by && x >= 10 && x <= 21 && x % 3 !== 1));
    let front = or(top, sides, fringe);
    const back: Mask[] = [];
    switch (s.hairStyle) {
      case 'spiky':
        front = or(front, spikes(cx, by));
        break;
      case 'bob':
      case 'long':
        front = or(front, and(ellipse(cx, 10.5 + by, 8.7, 8.2), where((x, y) => (x <= 9 || x >= 22) && y < 17 + by)));
        if (s.hairStyle === 'long') back.push(rect(8, 12 + by, 23, 23));
        break;
      case 'ponytail':
        back.push(stroke([[22, 7 + by], [25.5, 11 + by], [25, 19 + by]], 3.2));
        break;
      case 'twintails':
        back.push(ellipse(5.5, 14 + by, 2.3, 6), ellipse(25.5, 14 + by, 2.3, 6));
        break;
      case 'bun':
        front = or(front, ellipse(cx, 2.5 + by, 3, 2.5));
        break;
      case 'buzz':
        front = and(H, where((_x, y) => y < 7 + by));
        break;
      case 'curly':
        front = or(front, curls(cx, by, 'down'));
        break;
      case 'mohawk':
        front = or(and(H, where((_x, y) => y < 6 + by)), rect(14, 0 + by, 17, 6 + by));
        break;
      case 'sidepart':
        // 한쪽으로 쓸어 넘긴 앞머리: 화면 왼쪽 눈썹 위까지 덮는다
        front = or(top, sides, and(H, poly([[7, 8 + by], [17, 8 + by], [8, 11 + by]])));
        break;
      case 'braid':
        front = or(front, braid([[10.5, 13 + by], [10, 19 + by], [11, 25 + by]]));
        break;
      default:
        break;
    }
    return { front, back: or(...back, none) };
  }
  // 옆모습 (왼쪽을 봄): 뒤통수와 정수리를 덮고, 앞머리 조금. 얼굴이 머리 앞쪽 절반을 차지하게
  let front = or(
    and(H, where((x, y) => x >= 16 || y < 7 + by || (x >= 15 && y < 12 + by))),
    and(H, where((x, y) => y === 7 + by && x >= 8 && x <= 14 && x % 2 === 1)),
  );
  const back: Mask[] = [];
  switch (s.hairStyle) {
    case 'spiky':
      front = or(front, spikes(cx + 1, by));
      break;
    case 'bob':
      front = or(front, and(ellipse(cx + 1, 10.5 + by, 8.3, 8.2), where((x, y) => x >= 16 && y < 17 + by)));
      break;
    case 'long':
      front = or(front, and(ellipse(cx + 1, 10.5 + by, 8.3, 8.2), where((x, y) => x >= 16 && y < 17 + by)));
      back.push(rect(16, 12 + by, 22, 23));
      break;
    case 'ponytail':
      back.push(stroke([[20, 7 + by], [24.5, 10 + by], [25, 18 + by]], 3.2));
      break;
    case 'twintails':
      back.push(ellipse(21.5, 14 + by, 2.3, 6));
      break;
    case 'bun':
      front = or(front, ellipse(cx + 2.5, 2.8 + by, 3, 2.5));
      break;
    case 'buzz':
      front = and(H, where((x, y) => y < 7 + by || (x >= 17 && y < 11 + by)));
      break;
    case 'curly':
      front = or(front, curls(cx + 1, by, 'side'));
      break;
    case 'mohawk':
      front = or(and(H, where((x, y) => y < 6 + by || (x >= 17 && y < 9 + by))), stroke([[10, 3 + by], [15, 0.5 + by], [21, 2.5 + by]], 3));
      break;
    case 'braid':
      back.push(braid([[20, 12 + by], [21, 18 + by], [20.5, 24 + by]]));
      break;
    default:
      break;
  }
  return { front, back: or(...back, none) };
}

/** 머리 둘레의 작은 곱슬 덩어리 */
function curls(cx: number, by: number, view: 'down' | 'up' | 'side'): Mask {
  const ms: Mask[] = [];
  const from = view === 'side' ? -200 : -195;
  const to = view === 'side' ? 40 : 15;
  for (let a = from; a <= to; a += 22) {
    const r = (a * Math.PI) / 180;
    const x = cx + Math.cos(r) * 7.8;
    const y = 10.5 + by + Math.sin(r) * 7.4;
    if (view !== 'up' && y > 13 + by && (view === 'down' || x < cx)) continue;
    ms.push(ellipse(x, y, 2.1, 2.1));
  }
  return or(...ms);
}

/** 땋은 머리 한 갈래 (마디가 보이게) */
function braid(pts: Pt[]): Mask {
  const ms: Mask[] = [stroke(pts, 2.6)];
  for (let t = 0.15; t <= 1; t += 0.28) {
    const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
    const f = t * (pts.length - 1) - i;
    const [ax, ay] = pts[i]!;
    const [bx, bby] = pts[i + 1]!;
    ms.push(ellipse(ax + (bx - ax) * f, ay + (bby - ay) * f, 1.9, 1.5));
  }
  return or(...ms);
}

function spikes(cx: number, by: number): Mask {
  return or(...[-5.5, -2, 1.5, 5].map((d) => poly([[cx + d - 1.8, 5.5 + by], [cx + d + 1.8, 5.5 + by], [cx + d + 0.6, 0.8 + by]])));
}

function drawFace(c: Ctx): void {
  const { p, s, v } = c;
  if (v === 'up') return;
  const y = 11 + c.hb;
  const front = v === 'down';
  const eyesAt: number[] = front ? [12, 18] : [9];
  const er = ramp(s.eyes);
  const sk = ramp(s.skin);
  const browC = ramp(s.hair).dark;
  eyesAt.forEach((x, i) => {
    // i: 0 = 화면 왼쪽 눈, 1 = 오른쪽 눈. 옆모습은 하나뿐
    const outer = front ? (i === 0 ? x - 1 : x + 2) : x - 1;
    const inner = front ? (i === 0 ? x + 1 : x) : x + 1;
    switch (s.eyeStyle) {
      case 'shine':
        p.set(x, y, er.base);
        p.set(x + 1, y, '#ffffff');
        p.set(x, y + 1, er.dark);
        p.set(x + 1, y + 1, er.base);
        break;
      case 'round':
        for (const [dx, dy] of [[0, -1], [1, -1], [0, 0], [1, 0], [0, 1], [1, 1]] as const) p.set(x + dx, y + dy, dy < 0 ? er.dark : er.base);
        p.set(x + 1, y - 1, '#ffffff');
        p.set(x, y + 1, er.light);
        break;
      case 'sharp':
        p.set(inner, y, er.dark);
        p.set(x, y + 1, er.dark);
        p.set(x + 1, y + 1, er.base);
        break;
      case 'dot':
        p.set(x + 1, y, er.dark);
        p.set(x + 1, y + 1, er.dark);
        break;
      case 'happy':
        p.set(x, y + 1, er.dark);
        p.set(x + 1, y, er.dark);
        p.set(x + 2, y + 1, er.dark);
        break;
      case 'sleepy':
        p.set(x, y + 1, er.dark);
        p.set(x + 1, y + 1, er.dark);
        break;
    }
    // 속눈썹 (여성)
    if (s.gender === 'female' && s.eyeStyle !== 'happy' && s.eyeStyle !== 'sleepy') p.set(outer, y - (s.eyeStyle === 'round' ? 1 : 0), er.dark);
    // 눈썹
    const by = s.eyeStyle === 'round' ? y - 2 : y - 1;
    switch (s.brows) {
      case 'thin':
        p.set(x, by, browC);
        p.set(x + 1, by, browC);
        break;
      case 'thick':
        p.set(x - (front && i === 1 ? 0 : 1), by, browC);
        p.set(x, by, browC);
        p.set(x + 1, by, browC);
        p.set(x + (front && i === 1 ? 2 : 1), by, browC);
        break;
      case 'angry':
        p.set(outer === x - 1 ? x : x + 1, by - 1, browC);
        p.set(inner, by, browC);
        break;
      case 'worried':
        p.set(inner, by - 1, browC);
        p.set(outer === x - 1 ? x : x + 1, by, browC);
        break;
      case 'none':
        break;
    }
    if (s.blush) {
      p.set(x - 1, y + 3, mix(s.skin, PINK, 0.55));
      p.set(x, y + 3, mix(s.skin, PINK, 0.55));
    }
  });

  // 코
  if (front) {
    if (s.nose === 'dot') p.set(15, y + 2, sk.dark);
    if (s.nose === 'line') {
      p.set(16, y + 1, sk.shade);
      p.set(16, y + 2, sk.dark);
    }
  } else if (s.nose !== 'none') {
    p.set(7, y + 2, s.skin);
    p.set(7, y + 3, sk.shade);
  }

  // 입
  const m = y + 4;
  const lip = mix(s.skin, '#8a2f3c', 0.65);
  const mx = front ? 15 : 8;
  switch (s.mouth) {
    case 'neutral':
      p.set(mx, m, sk.dark);
      if (front) p.set(mx + 1, m, sk.dark);
      break;
    case 'smile':
      if (front) {
        p.set(14, m - 1, lip);
        p.set(15, m, lip);
        p.set(16, m, lip);
        p.set(17, m - 1, lip);
      } else {
        p.set(mx, m, lip);
        p.set(mx + 1, m - 1, lip);
      }
      break;
    case 'grin':
      if (front) {
        for (const x of [14, 15, 16, 17]) p.set(x, m, x === 14 || x === 17 ? lip : '#ffffff');
        p.set(15, m + 1, lip);
        p.set(16, m + 1, lip);
      } else {
        p.set(mx, m, '#ffffff');
        p.set(mx + 1, m, lip);
      }
      break;
    case 'open':
      if (front) {
        p.set(15, m, '#5a1f2a');
        p.set(16, m, '#5a1f2a');
        p.set(15, m + 1, PINK);
        p.set(16, m + 1, '#5a1f2a');
      } else {
        p.set(mx, m, '#5a1f2a');
        p.set(mx, m + 1, PINK);
      }
      break;
    case 'cat':
      if (front) {
        p.set(14, m, lip);
        p.set(15, m + 1, lip);
        p.set(16, m + 1, lip);
        p.set(17, m, lip);
        p.set(15, m, lip);
      } else {
        p.set(mx, m, lip);
        p.set(mx + 1, m + 1, lip);
      }
      break;
    case 'frown':
      if (front) {
        p.set(14, m + 1, lip);
        p.set(15, m, lip);
        p.set(16, m, lip);
        p.set(17, m + 1, lip);
      } else {
        p.set(mx, m + 1, lip);
        p.set(mx + 1, m, lip);
      }
      break;
  }
}

/** 수염 (얼굴 위, 머리카락 아래 단계에서 그린다) */
function drawBeard(c: Ctx): void {
  const { p, s, v } = c;
  if (s.beard === 'none' || v === 'up') return;
  const y = 11 + c.hb;
  const m = y + 4;
  const hr = ramp(s.hair);
  const front = v === 'down';
  if (s.beard === 'mustache') {
    const xs = front ? [13, 14, 15, 16, 17, 18] : [7, 8, 9, 10];
    for (const x of xs) p.set(x, m - 1, x === xs[0] || x === xs[xs.length - 1] ? hr.shade : hr.base);
    return;
  }
  if (s.beard === 'stubble') {
    // 턱 둘레에만 옅게 (뺨까지 덮지 않게)
    const chin = and(ellipse(front ? c.cx : c.cx - 2.5, 16.5 + c.hb, front ? 4.6 : 3.6, 2.2), where((x, yy) => (x + yy) % 2 === 0 && yy >= 15 + c.hb));
    p.fill(and(chin, head(c)), mix(s.skin, s.hair, 0.35), 'flat');
    return;
  }
  // 턱수염: 턱을 감싸고 입은 남긴다
  const chin = and(ellipse(front ? c.cx : c.cx - 1.5, 15.2 + c.hb, front ? 6.6 : 5.6, 3.4), where((_x, yy) => yy >= 13 + c.hb));
  p.fill(and(chin, head(c)), s.hair, 'soft');
  p.set(front ? 15 : 8, m, '#5a1f2a');
  if (front) p.set(16, m, '#5a1f2a');
}

/** 안경 */
function drawGlasses(c: Ctx): void {
  const { p, s, v } = c;
  if (s.glasses === 'none' || v === 'up') return;
  const y = 11 + c.hb;
  const frame = '#2a2233';
  const eyes = v === 'down' ? [12, 18] : [9];
  for (const x of eyes) {
    if (s.glasses === 'shades') {
      for (let xx = x - 1; xx <= x + 2; xx++) for (let yy = y; yy <= y + 1; yy++) p.set(xx, yy, '#1e1a28');
      p.set(x, y, '#5a6a8a');
      continue;
    }
    const ring: [number, number][] = s.glasses === 'round'
      ? [[x, y - 1], [x + 1, y - 1], [x - 1, y], [x + 2, y], [x - 1, y + 1], [x + 2, y + 1], [x, y + 2], [x + 1, y + 2]]
      : [[x - 1, y - 1], [x, y - 1], [x + 1, y - 1], [x + 2, y - 1], [x - 1, y], [x + 2, y], [x - 1, y + 1], [x + 2, y + 1], [x - 1, y + 2], [x, y + 2], [x + 1, y + 2], [x + 2, y + 2]];
    for (const [xx, yy] of ring) p.set(xx, yy, frame);
  }
  if (v === 'down') {
    p.set(15, y, frame);
    p.set(16, y, frame);
  } else {
    for (let x = 11; x <= 14; x++) p.set(x, y, frame);
  }
}

function drawEars(c: Ctx, layer: 'side' | 'top'): void {
  const { p, s, v, cx } = c;
  const by = c.hb;
  if (s.ears === 'elf' && layer === 'side') {
    if (v === 'side') p.fill(poly([[15, 10 + by], [17.5, 13.5 + by], [20, 7 + by]]), s.skin);
    else {
      const l: Pt[] = [[9, 10 + by], [9, 13.5 + by], [4.5, 7.5 + by]];
      p.fill(or(poly(l), poly(flipX(l))), s.skin);
    }
  }
  if (layer !== 'top') return;
  const ec = s.earColor;
  if (s.ears === 'cat') {
    const l: Pt[] = v === 'side' ? [[14, 6 + by], [19, 5 + by], [17, 0.3 + by]] : [[8.8, 6.5 + by], [13.5, 4.5 + by], [9.8, 0.2 + by]];
    const m = v === 'side' ? poly(l) : or(poly(l), poly(flipX(l)));
    p.fill(m, ec);
    if (v === 'down') {
      p.set(10, 3 + by, PINK);
      p.set(21, 3 + by, PINK);
    }
  } else if (s.ears === 'bunny') {
    const l: Pt[][] = v === 'side' ? [[[16, 5 + by], [18.5, -2 + by]]] : [[[11.5, 5 + by], [10.2, -2 + by]], [[19.5, 5 + by], [20.8, -2 + by]]];
    for (const seg of l) {
      p.fill(stroke(seg, 3.2), ec);
      if (v === 'down') p.fill(stroke(seg.map(([x, y]) => [x, y + 1] as Pt), 1), PINK, 'flat');
    }
  } else if (s.ears === 'horns') {
    const l: Pt[] = v === 'side' ? [[15.5, 5 + by], [17, 2 + by], [19.5, 0.8 + by]] : [[11.5, 5 + by], [10, 2.5 + by], [11.5, 0.5 + by]];
    p.fill(v === 'side' ? stroke(l, 2) : or(stroke(l, 2), stroke(flipX(l), 2)), ec);
  } else if (s.ears === 'halo') {
    p.fill(minus(ellipse(cx, 1.5, 5.5, 1.4), ellipse(cx, 1.5, 3.6, 0.6)), GOLD, 'soft');
  }
}

function drawHat(c: Ctx): void {
  const { p, s, v } = c;
  const by = c.hb;
  const cx = c.cx;
  const hc = s.hatColor;
  const side = v === 'side';
  switch (s.hat) {
    case 'none':
      return;
    case 'wizard': {
      const tipX = side ? cx + 6.5 : cx + 4;
      p.fill(poly([[cx - 5.5, 6.5 + by], [cx + 5.5, 6.5 + by], [cx + 2, 2 + by], [tipX, -0.5 + by], [cx - 1, 2 + by]]), hc);
      p.fill(and(poly([[cx - 5.5, 6.5 + by], [cx + 5.5, 6.5 + by], [cx + 3, 3.5 + by], [cx - 3, 3.5 + by]]), where((_x, y) => y === 5 + by)), s.accent, 'flat');
      p.fill(ellipse(side ? cx - 1 : cx, 6.8 + by, side ? 9.5 : 10.5, 1.7), hc, 'soft');
      return;
    }
    case 'crown': {
      const x0 = Math.round(cx - 5.5);
      const band = rect(x0, 3 + by, x0 + 11, 4 + by);
      const points = or(...[0, 3, 5.5, 8, 11].map((d) => poly([[x0 + d - 0.2, 3 + by], [x0 + d + 1.2, 3 + by], [x0 + d + 0.5, (d === 5.5 ? -0.4 : 0.6) + by]])));
      p.fill(or(band, points), hc === DEFAULT_CHARACTER.hatColor ? GOLD : hc);
      p.set(x0 + 5, 3 + by, '#c8403c');
      p.set(x0 + 6, 3 + by, '#3e6ec8');
      return;
    }
    case 'helmet':
    case 'viking': {
      const H = head(c);
      const cap = and(ellipse(cx, 10.5 + by, side ? 7.8 : 8.1, 7.7), where((x, y) => y < 11 + by || (s.hat === 'helmet' && !side && (x <= 9 || x >= 22) && y < 15 + by) || (side && x >= 15 && y < 15 + by)));
      p.fill(cap, hc === DEFAULT_CHARACTER.hatColor ? '#9a98a6' : hc);
      if (s.hat === 'helmet' && v !== 'up') {
        const r = ramp(hc === DEFAULT_CHARACTER.hatColor ? '#9a98a6' : hc);
        for (let x = side ? 8 : 10; x <= (side ? 13 : 21); x++) p.set(x, 10 + by, r.dark);
        if (!side) {
          for (let y = 10; y <= 13; y++) {
            p.set(15, y + by, r.shade);
            p.set(16, y + by, r.shade);
          }
        }
        p.fill(stroke([[cx + (side ? 2 : 0), 3 + by], [cx + (side ? 5 : 1.5), -0.5 + by]], 2.4), s.accent);
      }
      if (s.hat === 'viking') {
        const l: Pt[] = side ? [[17, 5 + by], [20, 3 + by], [21, -0.5 + by]] : [[9.5, 6 + by], [6.5, 4 + by], [5.5, 0.5 + by]];
        p.fill(side ? stroke(l, 2.2) : or(stroke(l, 2.2), stroke(flipX(l), 2.2)), '#f4f0e8');
      }
      void H;
      return;
    }
    case 'straw':
      p.fill(ellipse(side ? cx - 0.5 : cx, 6.8 + by, side ? 11 : 12, 2.1), hc === DEFAULT_CHARACTER.hatColor ? '#f2d45c' : hc, 'soft');
      p.fill(ellipse(cx, 4.5 + by, 6, 3.3), hc === DEFAULT_CHARACTER.hatColor ? '#f2d45c' : hc);
      p.fill(and(ellipse(cx, 4.5 + by, 6, 3.3), where((_x, y) => y === 6 + by)), s.accent, 'flat');
      return;
    case 'cap': {
      p.fill(and(ellipse(cx, 10.5 + by, 7.9, 7.6), where((_x, y) => y < 8 + by)), hc);
      if (v === 'down') p.fill(ellipse(cx, 8.2 + by, 8.2, 1.3), hc, 'soft');
      if (side) p.fill(ellipse(cx - 7, 8.2 + by, 5, 1.3), hc, 'soft');
      return;
    }
    case 'beret':
      p.fill(ellipse(cx - 1, 4.6 + by, 8.5, 2.9), hc);
      p.fill(ellipse(cx - 1, 1.6 + by, 1.2, 1.2), hc);
      return;
    case 'bandana': {
      p.fill(and(ellipse(cx, 10.5 + by, 8, 7.7), where((_x, y) => y < 8 + by)), hc);
      const tails: Pt[] = side ? [[21, 7 + by], [25, 9 + by], [26, 12 + by]] : [[22, 7 + by], [25.5, 9 + by], [26, 12 + by]];
      p.fill(stroke(tails, 2), hc);
      return;
    }
    case 'hood': {
      const outer = ellipse(cx + (side ? 0.5 : 0), 10.5 + by, 8.7, 8.4);
      const face = v === 'up' ? new Uint8Array(S * S) : ellipse(side ? cx - 3 : cx, 12 + by, side ? 4.8 : 5.6, 5.3);
      p.fill(or(minus(outer, face), rect(side ? 13 : 9, 16 + by, side ? 21 : 22, 18 + by)), hc);
      if (v === 'up') p.fill(stroke([[cx, 4 + by], [cx + 1, 15 + by]], 1), ramp(hc).shade, 'flat');
      return;
    }
  }
}

function drawWings(c: Ctx): void {
  const { p, s, v, pose } = c;
  if (s.wings === 'none') return;
  const w = pose.wing;
  const by = pose.by;
  const shapes: Record<Exclude<Wings, 'none'>, Pt[]> = {
    angel: [[11, 17 + by], [6, 12 - w], [2, 11 - w], [0.5, 15], [2.5, 19], [5, 22], [9.5, 23]],
    bat: [[11, 17 + by], [6, 10 - w], [1.5, 8.5 - w], [0.5, 13], [3, 15.5], [1.5, 19.5], [5.5, 18.5], [7.5, 22], [10, 19.5]],
    fairy: [],
    dragon: [[11, 16 + by], [5, 8 - w], [0, 7 - w], [0, 12], [2.5, 14.5], [0.5, 19], [5, 18], [7, 22.5], [10.5, 20]],
  };
  const color = s.wingColor;
  const draw = (flip: boolean, sideShift = 0) => {
    const fl = (pts: Pt[]) => {
      const q = pts.map(([x, y]) => [x + sideShift, y] as Pt);
      return flip ? flipX(q) : q;
    };
    if (s.wings === 'fairy') {
      const a = fl([[6, 13 - w]]);
      const b = fl([[7, 20]]);
      const m = or(ellipse(a[0]![0], a[0]![1], 4, 4.8), ellipse(b[0]![0], b[0]![1], 3, 2.6));
      p.fill(m, ramp(color).light === ramp(color).base ? color : mix(color, '#ffffff', 0.35), 'soft');
      return;
    }
    const m = poly(fl(shapes[s.wings as Exclude<Wings, 'none' | 'fairy'>]));
    p.fill(m, color);
    const r = ramp(color);
    if (s.wings === 'angel') {
      // 깃털 줄
      p.fill(and(m, where((x, y) => (y + (flip ? 0 : 1)) % 3 === 0 && (flip ? x > 21 : x < 10))), r.shade, 'flat');
    } else {
      // 날개 뼈
      const shoulder = fl([[11, 17 + by]])[0]!;
      const tips = fl([[1.5, 8.5 - w], [3, 15.5], [5.5, 18.5]]);
      for (const t of tips) p.fill(stroke([shoulder, t], 1), r.dark, 'flat');
    }
  };
  if (v === 'side') draw(true, -2);
  else {
    draw(false);
    draw(true);
  }
}

function drawTail(c: Ctx): void {
  const { p, s, v, pose } = c;
  if (s.tail === 'none') return;
  const t = pose.tail - 1; // −1..1 흔들림
  const color = s.tailColor;
  // 정면은 오른쪽으로 살짝, 옆모습은 뒤(오른쪽)로, 뒷모습은 가운데에서
  const ox = v === 'up' ? -4 : v === 'side' ? 1 : 0;
  const sh = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [x + ox, y]);
  switch (s.tail) {
    case 'cat':
      p.fill(stroke(sh([[19, 25], [23.5, 24], [26, 20], [25.5 + t, 15]]), 2.2), color);
      return;
    case 'fox': {
      const [[x, y]] = sh([[24.5 + t * 0.6, 20.5]]) as [Pt];
      p.fill(ellipse(x, y, 3.6, 6.2), color);
      p.fill(ellipse(x + 0.3, y - 4.4, 2.4, 2), '#f4f0e8');
      return;
    }
    case 'devil': {
      p.fill(stroke(sh([[19, 25], [24, 24], [26, 19.5], [25.5 + t, 17]]), 1.4), color);
      const [[x, y]] = sh([[25.5 + t, 15.5]]) as [Pt];
      p.fill(poly([[x - 2, y + 1.5], [x + 2, y + 1.5], [x, y - 2]]), color);
      return;
    }
    case 'lizard':
      p.fill(poly(sh([[18, 23.5], [24, 26], [29 + t, 29], [29.5 + t, 30.5], [23, 29.5], [18, 28]])), color);
      return;
    case 'bunny':
      if (v === 'down') return;
      p.fill(ellipse(v === 'up' ? 15.5 : 20.5, 24.5, 2.3, 2.1), color, 'soft');
      return;
  }
}

function drawCape(c: Ctx, over: boolean): void {
  const { p, s, v, pose } = c;
  if (!s.cape) return;
  const by = pose.by;
  if (v === 'side') {
    if (!over) p.fill(poly([[16, 17 + by], [19.5, 17 + by], [24 + (pose.stride !== 0 ? 1 : 0), 29], [15, 29]]), s.capeColor);
    return;
  }
  const m = poly([[10, 17 + by], [21, 17 + by], [25, 29], [6, 29]]);
  if (v === 'down' && !over) {
    p.fill(m, s.capeColor, 'far');
    return;
  }
  if (v === 'up' && over) {
    p.fill(m, s.capeColor);
    p.fill(rect(11, 16 + by, 20, 16 + by), s.accent, 'flat');
  }
}

function legs(c: Ctx): void {
  const { p, s, v, pose, g } = c;
  if (s.outfit === 'robe') {
    // 로브는 다리를 덮고 신발 끝만 보인다
    if (v === 'side') p.fill(rect(10 + Math.min(0, pose.stride), 30, 14 + Math.min(0, pose.stride), 30), s.shoes, 'soft');
    else {
      p.fill(rect(g.legL - 2, 30, g.legL + g.legW - 1, 30), s.shoes, 'soft');
      p.fill(rect(g.legR, 30, g.legR + g.legW + 1, 30), s.shoes, 'soft');
    }
    return;
  }
  const top = s.outfit === 'dress' ? 28 : 25;
  const pantsColor = s.outfit === 'dress' ? mix(s.skin, s.pants, 0.25) : s.pants;
  const bootTop = s.boots ? 27 : 29;
  if (v === 'side') {
    // 보폭 + 지나가는 다리 들기 (가까운 다리 = liftL, 먼 다리 = liftR)
    const w = g.legW - 1;
    const legAt = (dx: number, far: boolean, lift: number) => {
      const x0 = 13 + dx;
      const mode: Shading = far ? 'far' : 'volume';
      p.fill(rect(x0, top, x0 + w, 28 - lift), pantsColor, mode);
      p.fill(or(rect(x0 - 1, 29 - lift, x0 + w, 30 - lift), rect(x0, bootTop - lift, x0 + w, 30 - lift)), s.shoes, mode);
    };
    legAt(1 - pose.stride, true, Math.min(1, pose.liftR));
    legAt(pose.stride, false, Math.min(1, pose.liftL));
    return;
  }
  const w = g.legW - 1;
  const leg = (x0: number, lift: number) => {
    p.fill(rect(x0, top, x0 + w, 28 - lift), pantsColor);
    p.fill(or(rect(x0 - (x0 < 15 ? 1 : 0), 29 - lift, x0 + w + (x0 < 15 ? 0 : 1), 30 - lift), rect(x0, bootTop - lift, x0 + w, 30 - lift)), s.shoes);
  };
  leg(g.legL, pose.liftL);
  leg(g.legR, pose.liftR);
}

function torso(c: Ctx): void {
  const { p, s, v, pose, g } = c;
  // 어린이는 몸통 위쪽이 내려와 짧다 (아래 끝 24는 같음)
  const by = pose.by + g.bodyDy;
  const oc = s.outfitColor;
  const side = v === 'side';
  const x0 = side ? g.sx0 : g.tx0;
  const x1 = side ? g.sx1 : g.tx1;
  let body = rect(x0, 17 + by, x1, 24);
  // 남성은 어깨가 각지고, 그 외에는 어깨 모서리를 둥글게
  if (s.gender !== 'male') body = minus(body, or(rect(x0, 17 + by, x0, 17 + by), rect(x1, 17 + by, x1, 17 + by)));
  // 여성은 허리가 잘록하다 (갑옷·로브·코트는 제외)
  if (s.gender === 'female' && !side && (s.outfit === 'tunic' || s.outfit === 'apron' || s.outfit === 'dress')) {
    body = minus(body, or(rect(x0, 20 + by, x0, 21 + by), rect(x1, 20 + by, x1, 21 + by)));
  }
  switch (s.outfit) {
    case 'robe': {
      const skirt = side ? poly([[x0, 21 + by], [x1 + 1, 21 + by], [x1 + 3, 30], [x0 - 2, 30]]) : poly([[x0, 21 + by], [x1 + 1, 21 + by], [x1 + 3.5, 30], [x0 - 3.5, 30]]);
      p.fill(or(body, skirt), oc);
      p.fill(and(or(body, skirt), where((_x, y) => y === 22 + by)), s.accent, 'flat');
      if (!side && v === 'down') p.fill(rect(15, 23 + by, 16, 29), ramp(oc).shade, 'flat');
      break;
    }
    case 'dress': {
      const skirt = side ? poly([[x0, 21 + by], [x1 + 1, 21 + by], [x1 + 3.5, 27.5], [x0 - 2.5, 27.5]]) : poly([[x0, 21 + by], [x1 + 1, 21 + by], [x1 + 4.5, 27.5], [x0 - 4.5, 27.5]]);
      p.fill(or(minus(body, where((_x, y) => y > 21 + by)), skirt), oc);
      p.fill(and(skirt, where((_x, y) => y === 27)), s.accent, 'flat');
      break;
    }
    case 'armor': {
      p.fill(body, oc);
      if (v === 'down') {
        p.fill(ellipse(15.5, 20 + by, 3, 2.2), ramp(oc).light, 'flat');
        p.fill(rect(x0, 23, x1, 23), s.accent, 'flat');
      }
      const pads = side ? [ellipse(16, 18.5 + by, 2.8, 2)] : [ellipse(x0 - 1, 18.5 + by, 2.6, 2), ellipse(x1 + 1, 18.5 + by, 2.6, 2)];
      p.fill(or(...pads), oc);
      break;
    }
    case 'coat': {
      const tails = side ? rect(x1 - 3, 24, x1, 28) : v === 'up' ? rect(x0, 24, x1, 27) : or(rect(x0, 24, x0 + 2, 28), rect(x1 - 2, 24, x1, 28));
      p.fill(or(body, tails), oc);
      if (v === 'down') p.fill(rect(15, 17 + by, 16, 24), s.accent, 'flat');
      if (side) p.fill(rect(12, 18 + by, 12, 24), s.accent, 'flat');
      break;
    }
    case 'apron':
    case 'tunic':
    default: {
      p.fill(body, oc);
      if (s.outfit === 'tunic') p.fill(and(body, where((_x, y) => y === 23)), s.accent, 'flat');
      if (v === 'down') {
        p.set(15, 17 + by, s.skin);
        p.set(16, 17 + by, s.skin);
      }
      if (s.outfit === 'apron') {
        if (v === 'down') p.fill(or(rect(x0 + 1, 20 + by, x1 - 1, 27), rect(x0 + 1, 17 + by, x0 + 1, 19 + by), rect(x1 - 1, 17 + by, x1 - 1, 19 + by)), s.accent, 'soft');
        else if (side) p.fill(rect(11, 20 + by, 12, 27), s.accent, 'soft');
        else p.fill(rect(11, 21 + by, 20, 21 + by), s.accent, 'flat');
      }
    }
  }
}

/** 팔 하나 그리기. 손 위치를 돌려준다 */
function arm(c: Ctx, shoulder: Pt, hand: Pt, far: boolean): Pt {
  const { p, s } = c;
  const wide = s.outfit === 'robe' ? 3 : 2.3;
  const sleeve = s.outfit === 'armor' ? s.outfitColor : s.outfitColor;
  const mid: Pt = [hand[0], hand[1] - 1];
  p.fill(stroke([shoulder, mid], wide), sleeve, far ? 'far' : 'volume');
  p.fill(ellipse(hand[0], hand[1], 1.25, 1.25), s.skin, far ? 'far' : 'soft');
  return hand;
}

/** 소지품 (각도 회전) */
function drawItem(c: Ctx, hand: Pt, angleDeg: number, holdSide: 1 | -1): void {
  const { p, s } = c;
  const a = (angleDeg * Math.PI) / 180;
  const d: Pt = [Math.cos(a), Math.sin(a)];
  const at = (t: number, perp = 0): Pt => [hand[0] + d[0] * t - d[1] * perp, hand[1] + d[1] * t + d[0] * perp];
  switch (s.item) {
    case 'sword':
      p.fill(stroke([at(1.5), at(11)], 2.2), STEEL);
      p.fill(stroke([at(11), at(12.3)], 1.2), STEEL, 'flat');
      p.fill(stroke([at(1, -2.2), at(1, 2.2)], 1.6), GOLD);
      p.fill(stroke([at(-1.5), at(0.5)], 1.6), WOOD);
      return;
    case 'staff':
      p.fill(stroke([at(-7), at(12)], 1.7), WOOD);
      p.fill(ellipse(at(14.2)[0], at(14.2)[1], 2.4, 2.4), s.itemColor);
      p.set(Math.floor(at(14.2)[0] - 0.8), Math.floor(at(14.2)[1] - 0.8), '#ffffff');
      return;
    case 'spear':
      p.fill(stroke([at(-7), at(12)], 1.5), WOOD);
      p.fill(poly([at(11.5, -1.8), at(11.5, 1.8), at(17)]), STEEL);
      p.fill(stroke([at(11.2, -1), at(11.2, 1)], 1), s.itemColor, 'flat');
      return;
    case 'axe':
      p.fill(stroke([at(-2), at(9.5)], 1.7), WOOD);
      p.fill(poly([at(6.5, 0.5 * holdSide), at(9.8, 0.5 * holdSide), at(10.8, 4.2 * holdSide), at(5.5, 4.2 * holdSide)]), STEEL);
      return;
    case 'wand': {
      p.fill(stroke([at(0), at(5.5)], 1.2), WOOD, 'flat');
      const [x, y] = at(7);
      p.fill(poly([[x, y - 2.2], [x + 0.7, y - 0.7], [x + 2.2, y], [x + 0.7, y + 0.7], [x, y + 2.2], [x - 0.7, y + 0.7], [x - 2.2, y], [x - 0.7, y - 0.7]]), s.itemColor === DEFAULT_CHARACTER.itemColor ? GOLD : s.itemColor, 'soft');
      return;
    }
    case 'bow': {
      const pts: Pt[] = [];
      for (let t = -1; t <= 1.001; t += 0.25) pts.push([hand[0] + holdSide * (1.5 + 3 * (1 - t * t)), hand[1] + t * 8]);
      p.fill(stroke(pts, 1.6), WOOD);
      p.fill(stroke([[hand[0] + holdSide * 1.3, hand[1] - 8], [hand[0] + holdSide * 1.3, hand[1] + 8]], 0.8), '#f4f0e8', 'flat');
      return;
    }
    case 'book':
      p.fill(rect(Math.round(hand[0]) - 1, Math.round(hand[1]) - 3, Math.round(hand[0]) + 2, Math.round(hand[1])), s.itemColor);
      p.fill(rect(Math.round(hand[0]) + (holdSide > 0 ? 2 : -1), Math.round(hand[1]) - 3, Math.round(hand[0]) + (holdSide > 0 ? 2 : -1), Math.round(hand[1])), '#f4f0e8', 'flat');
      return;
    case 'lantern': {
      const x = Math.round(hand[0]);
      const y = Math.round(hand[1]);
      p.fill(rect(x, y + 1, x, y + 2), '#55536a', 'flat');
      p.fill(rect(x - 1, y + 3, x + 1, y + 6), GOLD, 'soft');
      p.fill(rect(x - 1, y + 3, x + 1, y + 3), '#55536a', 'flat');
      return;
    }
    default:
      return;
  }
}

function drawShield(c: Ctx, hand: Pt): void {
  const { p, s } = c;
  const [x, y] = hand;
  const m = poly([[x - 3.3, y - 4.5], [x + 3.3, y - 4.5], [x + 3.3, y + 0.5], [x, y + 4.5], [x - 3.3, y + 0.5]]);
  p.fill(m, '#9a98a6');
  p.fill(poly([[x - 2.3, y - 3.5], [x + 2.3, y - 3.5], [x + 2.3, y + 0.3], [x, y + 3.2], [x - 2.3, y + 0.3]]), s.itemColor);
  p.fill(or(rect(Math.floor(x), Math.floor(y) - 2, Math.floor(x), Math.floor(y) + 1), rect(Math.floor(x) - 1, Math.floor(y) - 1, Math.floor(x) + 1, Math.floor(y) - 1)), ramp(s.itemColor).light, 'flat');
}

function swoosh(c: Ctx, hand: Pt, from: number, to: number): void {
  const pts: Pt[] = [];
  const r = 10;
  for (let a = from; a <= to; a += 6) pts.push([hand[0] + Math.cos((a * Math.PI) / 180) * r, hand[1] + Math.sin((a * Math.PI) / 180) * r]);
  c.p.fill(stroke(pts, 1.1), '#ffffff', 'flat');
}

const ROTATES: Item[] = ['sword', 'staff', 'spear', 'axe', 'wand'];

/** 한 방향·한 자세의 프레임 */
function drawFrame(pal: PaletteBuilder, s: CharacterSpec, v: View, pose: Pose): Paint {
  const p = new Paint(pal);
  const g = geometry(s);
  const c: Ctx = { p, s, v, pose, cx: v === 'side' ? 15 : 15.5, hb: pose.by + g.headDy, g };
  const by = pose.by;
  const sy = 18.5 + by + g.bodyDy;
  const hair = hairMasks(c);
  const rotates = ROTATES.includes(s.item);
  const raise = rotates || s.item === 'none' ? pose.raise : Math.min(pose.raise, 2);

  if (v === 'down') {
    drawWings(c);
    drawTail(c);
    drawCape(c, false);
    p.fill(hair.back, s.hair);
    legs(c);
    torso(c);
    // 화면 오른쪽 손에 소지품, 왼쪽 손에 방패
    const handL = arm(c, [g.armL, sy], [g.armL - 0.1, 24 + by + pose.armL], false);
    const hr: Pt = [g.armR + 0.3 + (raise > 2 ? 1 : 0), 24 + by + pose.armR - raise];
    if (s.item === 'shield') drawShield(c, [handL[0] - 1.2, handL[1] - 1]);
    p.fill(ellipse(c.cx, 10.5 + c.hb, 7.6, 7.2), s.skin);
    drawEars(c, 'side');
    drawFace(c);
    drawBeard(c);
    p.fill(hair.front, s.hair);
    drawGlasses(c);
    drawEars(c, 'top');
    drawHat(c);
    if (rotates) drawItem(c, hr, pose.angle ?? -78, 1);
    arm(c, [g.armR, sy], hr, false);
    if (!rotates && s.item !== 'shield') drawItem(c, hr, 0, 1);
  } else if (v === 'up') {
    const hl: Pt = [g.armL - 0.1 - (raise > 2 ? 1 : 0), 24 + by + pose.armL - raise];
    if (rotates) drawItem(c, hl, 180 - (pose.angle ?? -78), -1);
    else if (s.item !== 'shield') drawItem(c, hl, 0, -1);
    legs(c);
    torso(c);
    arm(c, [g.armL, sy], hl, false);
    const hr = arm(c, [g.armR, sy], [g.armR + 0.3, 24 + by + pose.armR], false);
    if (s.item === 'shield') drawShield(c, [hr[0] + 1, hr[1] - 1]);
    p.fill(hair.back, s.hair);
    p.fill(ellipse(c.cx, 10.5 + c.hb, 7.6, 7.2), s.skin);
    drawEars(c, 'side');
    p.fill(hair.front, s.hair);
    drawEars(c, 'top');
    drawHat(c);
    drawCape(c, true);
    drawTail(c);
    drawWings(c);
  } else {
    // 옆모습: 왼쪽을 본다. 먼 팔은 몸 뒤, 가까운 팔과 소지품은 앞
    drawWings(c);
    drawTail(c);
    drawCape(c, false);
    p.fill(hair.back, s.hair);
    const swing = pose.stride * 1.2;
    arm(c, [17, sy], [17.2 + swing * 0.8, 23.5 + by], true);
    legs(c);
    torso(c);
    // 소지품은 머리보다 먼저 그려 얼굴을 가리지 않게 (머리 위·아래로만 보인다)
    const hand: Pt = [14.6 - swing * 0.8 - (raise > 0 ? 1.5 : 0), 23.5 + by - raise];
    // 기본 자세: 긴 것(지팡이·창)은 세워 들고, 짧은 것(검·도끼·마법봉)은 앞으로 내려 든다
    const long = s.item === 'staff' || s.item === 'spear';
    const sideAngle = pose.angle === null ? (long ? -100 : 140) : 180 - pose.angle;
    if (rotates) drawItem(c, hand, sideAngle, -1);
    p.fill(ellipse(c.cx, 10.5 + c.hb, 7.3, 7.2), s.skin);
    drawEars(c, 'side');
    drawFace(c);
    drawBeard(c);
    p.fill(hair.front, s.hair);
    drawGlasses(c);
    drawEars(c, 'top');
    drawHat(c);
    arm(c, [15.3, sy], hand, false);
    if (s.item === 'shield') drawShield(c, [hand[0] - 1, hand[1] - 1]);
    else if (!rotates) drawItem(c, hand, 0, -1);
  }

  p.outline();
  if (pose.swoosh && rotates) {
    if (v === 'down') swoosh(c, [21.6, 23 + by], -140, 20);
    else if (v === 'side') swoosh(c, [14, 23 + by], 160, 320);
  }
  return p;
}

// ─── 결과 ──────────────────────────────────────────────────────────────

export interface CharacterSheet {
  palette: (string | null)[];
  /** `${anim}_${direction}` → 32x32 프레임들 (예: walk_left) */
  anims: Record<string, Uint8Array[]>;
}

export const CHARACTER_SIZE = S;

/** 틀과 특징값으로 4방향 x 3동작 프레임을 만든다 (32px) */
export function buildCharacter(spec: Partial<CharacterSpec>): CharacterSheet {
  const s: CharacterSpec = { ...DEFAULT_CHARACTER, ...spec };
  const pal = new PaletteBuilder();
  const anims: Record<string, Uint8Array[]> = {};
  for (const name of Object.keys(POSES) as AnimName[]) {
    const poses = POSES[name];
    const down = poses.map((pose) => drawFrame(pal, s, 'down', pose).px);
    const up = poses.map((pose) => drawFrame(pal, s, 'up', pose).px);
    const sideFrames = poses.map((pose) => drawFrame(pal, s, 'side', pose));
    anims[`${name}_down`] = down;
    anims[`${name}_up`] = up;
    anims[`${name}_left`] = sideFrames.map((f) => f.px);
    anims[`${name}_right`] = sideFrames.map((f) => f.mirrored());
  }
  return { palette: pal.colors, anims };
}

/** 무작위 특징 (같은 seed면 같은 결과) */
export function randomCharacter(seed: number): CharacterSpec {
  let st = seed >>> 0 || 1;
  const rnd = () => {
    st = (st + 0x6d2b79f5) >>> 0;
    let t = st;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
  const keys = <O extends object>(o: O) => Object.keys(o) as (keyof O)[];
  const skins = ['#f7d7b5', '#f2c79a', '#e0a878', '#b9784f', '#8a5636', '#d8f0e0', '#c9b8f0'];
  const hairs = ['#2a2233', '#6b4a32', '#a8774b', '#f2d45c', '#e8e0f0', '#c8403c', '#3e6ec8', '#8a4ab0', '#62a84e', '#f08ca0'];
  const cloth = ['#3e6ec8', '#c8403c', '#62a84e', '#8a4ab0', '#e8903a', '#55536a', '#f4f0e8', '#2f6b3a', '#a8774b', '#86bce8'];
  const hair = pick(hairs);
  const gender = pick(keys(GENDERS));
  return {
    ...DEFAULT_CHARACTER,
    gender,
    body: pick(keys(BODIES)),
    brows: pick(keys(BROWS)),
    nose: pick(keys(NOSES)),
    mouth: pick(keys(MOUTHS)),
    beard: gender === 'male' && rnd() < 0.35 ? pick(['mustache', 'beard', 'stubble'] as const) : 'none',
    glasses: rnd() < 0.2 ? pick(['round', 'square', 'shades'] as const) : 'none',
    skin: pick(skins),
    hair,
    hairStyle: pick(keys(HAIR_STYLES)),
    eyes: pick(['#2a2233', '#3e6ec8', '#62a84e', '#8a4ab0', '#c8403c']),
    eyeStyle: pick(keys(EYES)),
    blush: rnd() < 0.6,
    hat: rnd() < 0.45 ? 'none' : pick(keys(HATS)),
    hatColor: pick(cloth),
    ears: rnd() < 0.65 ? 'none' : pick(keys(EARS)),
    earColor: hair,
    outfit: pick(keys(OUTFITS)),
    outfitColor: pick(cloth),
    accent: pick(['#f2d45c', '#f4f0e8', '#c8403c', '#2a2233', '#86bce8']),
    pants: pick(['#55536a', '#6b4a32', '#2a2233', '#3e6ec8']),
    shoes: pick(['#6b4a32', '#2a2233', '#55536a', '#c8403c']),
    boots: rnd() < 0.4,
    cape: rnd() < 0.3,
    capeColor: pick(cloth),
    item: rnd() < 0.25 ? 'none' : pick(keys(ITEMS)),
    itemColor: pick(['#86bce8', '#c8403c', '#62a84e', '#f2d45c', '#8a4ab0']),
    wings: rnd() < 0.75 ? 'none' : pick(keys(WINGS)),
    wingColor: pick(['#f4f0e8', '#2a2233', '#86bce8', '#8a4ab0', '#c8403c']),
    tail: rnd() < 0.7 ? 'none' : pick(keys(TAILS)),
    tailColor: hair,
  };
}
