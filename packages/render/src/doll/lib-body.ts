/** 기본 라이브러리: 몸체와 얼굴 파츠 (눈·눈썹·코·입·볼·수염·얼굴 장식) */
import { part, type PartBuilder } from './builder.js';
import { C32 as c, type Pt } from './shapes.js';
import type { Channel, Part, View } from './types.js';
import type { Shade } from './builder.js';

export const headMask = (v: View) => (v === 'side' ? c.ellipse(15, 10.5, 7.3, 7.2) : c.ellipse(15.5, 10.5, 7.6, 7.2));
export const headCx = (v: View) => (v === 'side' ? 15 : 15.5);

/** 팔: 어깨 → 손 (앞모습·뒷모습은 화면 왼쪽/오른쪽, 옆모습은 가까운/먼 팔) */
export const ARMS: Record<View, { main: { s: Pt; h: Pt }; off: { s: Pt; h: Pt } }> = {
  down: { main: { s: [21.3, 18.5], h: [21.6, 24] }, off: { s: [9.7, 18.5], h: [9.6, 24] } },
  up: { main: { s: [9.7, 18.5], h: [9.6, 24] }, off: { s: [21.3, 18.5], h: [21.6, 24] } },
  side: { main: { s: [15.3, 18.5], h: [14.6, 23.5] }, off: { s: [17, 18.5], h: [17.2, 23.5] } },
};
/** 다리 왼쪽 x (폭 3칸) */
export const LEGS: Record<View, { main: number; off: number }> = {
  down: { main: 17, off: 12 },
  up: { main: 12, off: 17 },
  side: { main: 13, off: 14 },
};
export const torsoRect = (v: View) => (v === 'side' ? [12, 19] : [11, 20]) as [number, number];

/** 몸통 (어깨 모서리 둥글게) */
export function torsoMask(v: View, y0 = 17, y1 = 24) {
  const [x0, x1] = torsoRect(v);
  return c.minus(c.rect(x0, y0, x1, y1), c.or(c.dot(x0, y0), c.dot(x1, y0)));
}

/** 발: 앞모습은 바깥쪽, 옆모습은 앞(왼쪽)으로 1칸 */
export function footMask(v: View, x0: number, top = 29) {
  if (v === 'side') return c.rect(x0 - 1, top, x0 + 2, 30);
  const out = x0 < 15;
  return c.rect(x0 - (out ? 1 : 0), top, x0 + 2 + (out ? 0 : 1), 30);
}

const VIEWS3: View[] = ['down', 'up', 'side'];
const FACE: View[] = ['down', 'side'];
const dots = (b: PartBuilder, v: View, pts: Pt[], ch: Channel, shade: Shade = 'flat') => b.fill(v, 'head', c.dots(pts), ch, shade);

function body(): Part {
  const b = part('body.base', '기본 몸체', 'body', ['기본']);
  for (const v of VIEWS3) {
    b.fill(v, 'head', headMask(v), 'skin');
    b.fill(v, 'torso', torsoMask(v), 'skin');
    for (const k of ['main', 'off'] as const) {
      const { s, h } = ARMS[v][k];
      const seg = k === 'main' ? 'armMain' : 'armOff';
      b.fill(v, seg, c.stroke([s, [h[0], h[1] - 1]], 2.3), 'skin');
      b.fill(v, seg, c.ellipse(h[0], h[1], 1.25, 1.25), 'skin', 'soft', 1);
      const x0 = LEGS[v][k];
      const lseg = k === 'main' ? 'legMain' : 'legOff';
      b.fill(v, lseg, c.or(c.rect(x0, 25, x0 + 2, 28), footMask(v, x0)), 'skin');
    }
  }
  return b.build();
}

// ─── 눈 ────────────────────────────────────────────────────────────────

const EY = 11;
const eyeXs = (v: View) => (v === 'down' ? [12, 18] : [9]);

type EyeFn = (b: PartBuilder, v: View, x: number, i: number) => void;
const EYES: Record<string, [string, EyeFn, boolean?]> = {
  shine: ['반짝 눈', (b, v, x) => {
    dots(b, v, [[x, EY], [x + 1, EY + 1]], 'eye');
    dots(b, v, [[x + 1, EY]], 'white');
    dots(b, v, [[x, EY + 1]], 'eye', 'dark');
  }],
  round: ['큰 눈', (b, v, x) => {
    dots(b, v, [[x, EY - 1], [x + 1, EY - 1]], 'eye', 'dark');
    dots(b, v, [[x, EY], [x + 1, EY], [x + 1, EY + 1]], 'eye');
    dots(b, v, [[x + 1, EY - 1]], 'white');
    dots(b, v, [[x, EY + 1]], 'eye', 'light');
  }],
  sharp: ['날카로운 눈', (b, v, x, i) => {
    const inner = v === 'down' ? (i === 0 ? x + 1 : x) : x + 1;
    dots(b, v, [[inner, EY], [x, EY + 1]], 'eye', 'dark');
    dots(b, v, [[x + 1, EY + 1]], 'eye');
  }],
  dot: ['점 눈', (b, v, x) => dots(b, v, [[x + 1, EY], [x + 1, EY + 1]], 'eye', 'dark')],
  happy: ['웃는 눈', (b, v, x) => dots(b, v, [[x, EY + 1], [x + 1, EY], [x + 2, EY + 1]], 'eye', 'dark'), true],
  sleepy: ['졸린 눈', (b, v, x) => dots(b, v, [[x, EY + 1], [x + 1, EY + 1]], 'eye', 'dark'), true],
  wink: ['윙크', (b, v, x, i) => {
    if (i === 1 || v === 'side') dots(b, v, [[x, EY + 1], [x + 1, EY], [x + 2, EY + 1]], 'eye', 'dark');
    else {
      dots(b, v, [[x, EY], [x + 1, EY + 1]], 'eye');
      dots(b, v, [[x + 1, EY]], 'white');
      dots(b, v, [[x, EY + 1]], 'eye', 'dark');
    }
  }, true],
  closed: ['감은 눈', (b, v, x) => dots(b, v, [[x, EY + 1], [x + 1, EY + 1], [x - 1, EY]], 'eye', 'dark'), true],
};

function eyes(): Part[] {
  const out: Part[] = [];
  for (const [key, [name, fn, noLash]] of Object.entries(EYES)) {
    for (const lash of noLash ? [false] : [false, true]) {
      const b = part(`eyes.${key}${lash ? '.lash' : ''}`, `${name}${lash ? ' (속눈썹)' : ''}`, 'eyes', lash ? ['여성스러운'] : ['기본']);
      for (const v of FACE) {
        eyeXs(v).forEach((x, i) => {
          fn(b, v, x, i);
          if (lash) {
            const outer = v === 'down' ? (i === 0 ? x - 1 : x + 2) : x - 1;
            dots(b, v, [[outer, EY - (key === 'round' ? 1 : 0)]], 'eye', 'dark');
          }
        });
      }
      out.push(b.build());
    }
  }
  return out;
}

// ─── 눈썹 · 코 · 입 · 볼 · 수염 ─────────────────────────────────────────

function brows(): Part[] {
  const defs: Record<string, [string, (x: number, i: number, v: View) => Pt[]]> = {
    thin: ['얇은 눈썹', (x) => [[x, EY - 1], [x + 1, EY - 1]]],
    thick: ['짙은 눈썹', (x, i, v) => [[x - (v === 'down' && i === 1 ? 0 : 1), EY - 1], [x, EY - 1], [x + 1, EY - 1], [x + (v === 'down' && i === 1 ? 2 : 1), EY - 1]]],
    angry: ['치켜뜬 눈썹', (x, i, v) => {
      const outer = v === 'down' ? (i === 0 ? x - 1 : x + 2) : x - 1;
      const inner = v === 'down' ? (i === 0 ? x + 1 : x) : x + 1;
      return [[outer === x - 1 ? x : x + 1, EY - 2], [inner, EY - 1]];
    }],
    worried: ['처진 눈썹', (x, i, v) => {
      const outer = v === 'down' ? (i === 0 ? x - 1 : x + 2) : x - 1;
      const inner = v === 'down' ? (i === 0 ? x + 1 : x) : x + 1;
      return [[inner, EY - 2], [outer === x - 1 ? x : x + 1, EY - 1]];
    }],
  };
  return Object.entries(defs).map(([key, [name, fn]]) => {
    const b = part(`brows.${key}`, name, 'brows', ['기본']);
    for (const v of FACE) eyeXs(v).forEach((x, i) => dots(b, v, fn(x, i, v), 'hair', 'dark'));
    return b.build();
  });
}

function noses(): Part[] {
  const dot = part('nose.dot', '점 코', 'nose', ['기본']);
  dots(dot, 'down', [[15, EY + 2]], 'skin', 'dark');
  dots(dot, 'side', [[7, EY + 2]], 'skin');
  dots(dot, 'side', [[7, EY + 3]], 'skin', 'shade');
  const line = part('nose.line', '콧대', 'nose', ['기본']);
  dots(line, 'down', [[16, EY + 1]], 'skin', 'shade');
  dots(line, 'down', [[16, EY + 2]], 'skin', 'dark');
  dots(line, 'side', [[7, EY + 2]], 'skin');
  dots(line, 'side', [[7, EY + 3]], 'skin', 'shade');
  const red = part('nose.red', '빨간 코', 'nose', ['재미']);
  dots(red, 'down', [[15, EY + 2], [16, EY + 2]], 'pink');
  dots(red, 'side', [[7, EY + 2], [7, EY + 3]], 'pink');
  return [dot.build(), line.build(), red.build()];
}

function mouths(): Part[] {
  const M = EY + 4;
  const defs: Record<string, [string, (b: PartBuilder) => void]> = {
    neutral: ['기본 입', (b) => {
      dots(b, 'down', [[15, M], [16, M]], 'skin', 'dark');
      dots(b, 'side', [[8, M]], 'skin', 'dark');
    }],
    smile: ['미소', (b) => {
      dots(b, 'down', [[14, M - 1], [15, M], [16, M], [17, M - 1]], 'lip');
      dots(b, 'side', [[8, M], [9, M - 1]], 'lip');
    }],
    grin: ['활짝 (이)', (b) => {
      dots(b, 'down', [[15, M], [16, M]], 'white');
      dots(b, 'down', [[14, M], [17, M], [15, M + 1], [16, M + 1]], 'lip');
      dots(b, 'side', [[8, M]], 'white');
      dots(b, 'side', [[9, M]], 'lip');
    }],
    open: ['벌린 입', (b) => {
      dots(b, 'down', [[15, M], [16, M], [16, M + 1]], 'mouth');
      dots(b, 'down', [[15, M + 1]], 'pink');
      dots(b, 'side', [[8, M]], 'mouth');
      dots(b, 'side', [[8, M + 1]], 'pink');
    }],
    cat: ['고양이 입', (b) => {
      dots(b, 'down', [[14, M], [15, M + 1], [16, M + 1], [17, M], [15, M]], 'lip');
      dots(b, 'side', [[8, M], [9, M + 1]], 'lip');
    }],
    frown: ['시무룩', (b) => {
      dots(b, 'down', [[14, M + 1], [15, M], [16, M], [17, M + 1]], 'lip');
      dots(b, 'side', [[8, M + 1], [9, M]], 'lip');
    }],
    tongue: ['메롱', (b) => {
      dots(b, 'down', [[14, M], [15, M], [16, M], [17, M]], 'lip');
      dots(b, 'down', [[16, M + 1]], 'pink');
      dots(b, 'side', [[8, M]], 'lip');
      dots(b, 'side', [[8, M + 1]], 'pink');
    }],
    fang: ['송곳니', (b) => {
      dots(b, 'down', [[14, M], [15, M], [16, M], [17, M]], 'lip');
      dots(b, 'down', [[15, M + 1]], 'white');
      dots(b, 'side', [[8, M], [9, M]], 'lip');
      dots(b, 'side', [[8, M + 1]], 'white');
    }],
  };
  return Object.entries(defs).map(([key, [name, fn]]) => {
    const b = part(`mouth.${key}`, name, 'mouth', ['기본']);
    fn(b);
    return b.build();
  });
}

function cheeks(): Part[] {
  const blush = part('cheek.blush', '볼터치', 'cheek', ['기본', '귀여운']);
  for (const v of FACE) for (const x of eyeXs(v)) dots(blush, v, [[x - 1, EY + 3], [x, EY + 3]], 'blush');
  const freckles = part('cheek.freckles', '주근깨', 'cheek', ['기본']);
  for (const v of FACE) for (const x of eyeXs(v)) dots(freckles, v, [[x - 1, EY + 2], [x + 1, EY + 3]], 'skin', 'dark');
  const scar = part('cheek.scar', '흉터', 'cheek', ['전투']);
  dots(scar, 'down', [[19, EY + 1], [20, EY + 2], [19, EY + 3]], 'lip', 'shade');
  dots(scar, 'side', [[10, EY + 1], [11, EY + 2], [10, EY + 3]], 'lip', 'shade');
  const paint = part('cheek.paint', '전투 칠', 'cheek', ['전투', '부족']);
  for (const v of FACE) for (const x of eyeXs(v)) dots(paint, v, [[x - 1, EY + 2], [x, EY + 2], [x + 1, EY + 2]], 'p', 'flat');
  return [blush.build(), freckles.build(), scar.build(), { ...paint.build(), colors: { p: '#c8403c' } }];
}

function beards(): Part[] {
  const M = EY + 4;
  const mus = part('beard.mustache', '콧수염', 'beard', ['남성스러운']);
  dots(mus, 'down', [[13, M - 1], [18, M - 1]], 'hair', 'shade');
  dots(mus, 'down', [[14, M - 1], [15, M - 1], [16, M - 1], [17, M - 1]], 'hair');
  dots(mus, 'side', [[7, M - 1], [10, M - 1]], 'hair', 'shade');
  dots(mus, 'side', [[8, M - 1], [9, M - 1]], 'hair');
  const full = part('beard.full', '턱수염', 'beard', ['남성스러운']);
  for (const v of FACE) {
    const chin = c.and(c.ellipse(v === 'down' ? 15.5 : 13.5, 15.2, v === 'down' ? 6.6 : 5.6, 3.4), c.where((_x, y) => y >= 13));
    full.fill(v, 'head', c.and(chin, headMask(v)), 'hair', 'soft');
  }
  dots(full, 'down', [[15, M], [16, M]], 'mouth');
  dots(full, 'side', [[8, M]], 'mouth');
  const stub = part('beard.stubble', '수염 자국', 'beard', ['남성스러운']);
  for (const v of FACE) {
    const chin = c.and(c.ellipse(v === 'down' ? 15.5 : 12.5, 16.5, v === 'down' ? 4.6 : 3.6, 2.2), c.where((x, y) => (x + y) % 2 === 0 && y >= 15));
    stub.fill(v, 'head', c.and(chin, headMask(v)), 'skin', 'dark');
  }
  const goatee = part('beard.goatee', '염소수염', 'beard', ['남성스러운']);
  dots(goatee, 'down', [[15, M + 2], [16, M + 2], [15, M + 3], [16, M + 3]], 'hair');
  dots(goatee, 'side', [[8, M + 2], [9, M + 2], [9, M + 3]], 'hair');
  return [mus.build(), full.build(), stub.build(), goatee.build()];
}

function faceAcc(): Part[] {
  const ring = (kind: 'round' | 'square', x: number): Pt[] =>
    kind === 'round'
      ? [[x, EY - 1], [x + 1, EY - 1], [x - 1, EY], [x + 2, EY], [x - 1, EY + 1], [x + 2, EY + 1], [x, EY + 2], [x + 1, EY + 2]]
      : [[x - 1, EY - 1], [x, EY - 1], [x + 1, EY - 1], [x + 2, EY - 1], [x - 1, EY], [x + 2, EY], [x - 1, EY + 1], [x + 2, EY + 1], [x - 1, EY + 2], [x, EY + 2], [x + 1, EY + 2], [x + 2, EY + 2]];
  const out: Part[] = [];
  for (const kind of ['round', 'square'] as const) {
    const b = part(`face.glasses.${kind}`, kind === 'round' ? '동그란 안경' : '네모 안경', 'face', ['현대', '학자']);
    for (const v of FACE) for (const x of eyeXs(v)) dots(b, v, ring(kind, x), 'p');
    dots(b, 'down', [[15, EY], [16, EY]], 'p');
    dots(b, 'side', [[11, EY], [12, EY], [13, EY], [14, EY]], 'p');
    out.push({ ...b.build(), colors: { p: '#2a2233' } });
  }
  const shades = part('face.shades', '선글라스', 'face', ['현대', '멋쟁이']);
  for (const v of FACE) for (const x of eyeXs(v)) {
    shades.fill(v, 'head', c.rect(x - 1, EY, x + 2, EY + 1), 'p', 'flat');
    dots(shades, v, [[x, EY]], 'q');
  }
  dots(shades, 'down', [[15, EY], [16, EY]], 'p');
  dots(shades, 'side', [[11, EY], [12, EY], [13, EY], [14, EY]], 'p');
  out.push({ ...shades.build(), colors: { p: '#1e1a28', q: '#5a6a8a' } });
  const patch = part('face.eyepatch', '안대', 'face', ['해적', '전투']);
  patch.fill('down', 'head', c.rect(17, EY - 1, 20, EY + 2), 'p', 'flat');
  patch.fill('down', 'head', c.stroke([[9, 7.5], [17, EY]], 1), 'p', 'flat');
  patch.fill('side', 'head', c.stroke([[9, EY], [16, 8]], 1), 'p', 'flat');
  patch.fill('up', 'head', c.stroke([[8.5, 8], [22.5, 8]], 1), 'p', 'flat');
  out.push({ ...patch.build(), colors: { p: '#1e1a28' } });
  const mask = part('face.mask', '복면', 'face', ['닌자', '도적']);
  for (const v of VIEWS3) {
    const low = c.and(headMask(v), c.where((x, y) => y >= EY + 2 && (v !== 'side' || x <= 16)));
    mask.fill(v, 'head', low, 'p', 'soft');
  }
  out.push({ ...mask.build(), colors: { p: '#2a2233' } });
  return out;
}

export function bodyParts(): Part[] {
  return [body(), ...eyes(), ...brows(), ...noses(), ...mouths(), ...cheeks(), ...beards(), ...faceAcc()];
}
