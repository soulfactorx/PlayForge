/** 기본 라이브러리: 머리카락·모자·귀 */
import { part, type PartBuilder } from './builder.js';
import { headCx, headMask } from './lib-body.js';
import { C32 as c, flipX, type Mask, type Pt } from './shapes.js';
import type { Part, View } from './types.js';

const VIEWS3: View[] = ['down', 'up', 'side'];

function curls(cx: number, view: View): Mask {
  const ms: Mask[] = [];
  const from = view === 'side' ? -200 : -195;
  const to = view === 'side' ? 40 : 15;
  for (let a = from; a <= to; a += 22) {
    const r = (a * Math.PI) / 180;
    const x = cx + Math.cos(r) * 7.8;
    const y = 10.5 + Math.sin(r) * 7.4;
    if (view !== 'up' && y > 13 && (view === 'down' || x < cx)) continue;
    ms.push(c.ellipse(x, y, 2.1, 2.1));
  }
  return c.or(...ms);
}

function braid(pts: Pt[]): Mask {
  const ms: Mask[] = [c.stroke(pts, 2.6)];
  for (let t = 0.15; t <= 1; t += 0.28) {
    const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
    const f = t * (pts.length - 1) - i;
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    ms.push(c.ellipse(ax + (bx - ax) * f, ay + (by - ay) * f, 1.9, 1.5));
  }
  return c.or(...ms);
}

const spikes = (cx: number) => c.or(...[-5.5, -2, 1.5, 5].map((d) => c.poly([[cx + d - 1.8, 5.5], [cx + d + 1.8, 5.5], [cx + d + 0.6, 0.8]])));

type HairFn = (v: View, H: Mask, cx: number) => { front: Mask; back?: Mask };

/** 기본 앞머리 덮개 */
function baseFront(v: View, H: Mask): Mask {
  if (v === 'up') return H;
  if (v === 'down') {
    const top = c.and(H, c.where((_x, y) => y < 9));
    const sides = c.and(H, c.where((x, y) => (x <= 9 || x >= 22) && y < 12));
    const fringe = c.and(H, c.where((x, y) => y === 9 && x >= 10 && x <= 21 && x % 3 !== 1));
    return c.or(top, sides, fringe);
  }
  return c.or(
    c.and(H, c.where((x, y) => x >= 16 || y < 7 || (x >= 15 && y < 12))),
    c.and(H, c.where((x, y) => y === 7 && x >= 8 && x <= 14 && x % 2 === 1)),
  );
}

const HAIR: Record<string, [string, string[], HairFn]> = {
  short: ['짧은 머리', ['기본'], (v, H) => ({ front: baseFront(v, H) })],
  sidepart: ['옆 가르마', ['기본'], (v, H) => {
    if (v !== 'down') return { front: baseFront(v, H) };
    const top = c.and(H, c.where((_x, y) => y < 9));
    const sides = c.and(H, c.where((x, y) => (x <= 9 || x >= 22) && y < 12));
    return { front: c.or(top, sides, c.and(H, c.poly([[7, 8], [17, 8], [8, 11]]))) };
  }],
  spiky: ['삐죽 머리', ['기본', '모험가'], (v, H, cx) => ({ front: c.or(baseFront(v, H), spikes(v === 'side' ? cx + 1 : cx)) })],
  curly: ['곱슬', ['기본'], (v, H, cx) => ({ front: c.or(baseFront(v, H), curls(v === 'side' ? cx + 1 : cx, v)) })],
  mohawk: ['모히칸', ['펑크'], (v, H) => {
    if (v === 'up') return { front: c.or(c.and(H, c.where((x, y) => y < 9 && x >= 13 && x <= 18)), c.rect(14, 0, 17, 8)) };
    if (v === 'down') return { front: c.or(c.and(H, c.where((_x, y) => y < 6)), c.rect(14, 0, 17, 6)) };
    return { front: c.or(c.and(H, c.where((x, y) => y < 6 || (x >= 17 && y < 9))), c.stroke([[10, 3], [15, 0.5], [21, 2.5]], 3)) };
  }],
  bob: ['단발', ['여성스러운'], (v, H, cx) => {
    if (v === 'up') return { front: c.or(H, c.and(c.ellipse(cx, 10.5, 8.6, 8), c.where((_x, y) => y < 17))) };
    if (v === 'down') return { front: c.or(baseFront(v, H), c.and(c.ellipse(cx, 10.5, 8.7, 8.2), c.where((x, y) => (x <= 9 || x >= 22) && y < 17))) };
    return { front: c.or(baseFront(v, H), c.and(c.ellipse(cx + 1, 10.5, 8.3, 8.2), c.where((x, y) => x >= 16 && y < 17))) };
  }],
  long: ['긴 생머리', ['여성스러운'], (v, H, cx) => {
    if (v === 'up') return { front: c.or(H, c.rect(8, 10, 23, 23)) };
    if (v === 'down') {
      return {
        front: c.or(baseFront(v, H), c.and(c.ellipse(cx, 10.5, 8.7, 8.2), c.where((x, y) => (x <= 9 || x >= 22) && y < 17))),
        back: c.rect(8, 12, 23, 23),
      };
    }
    return { front: c.or(baseFront(v, H), c.and(c.ellipse(cx + 1, 10.5, 8.3, 8.2), c.where((x, y) => x >= 16 && y < 17))), back: c.rect(16, 12, 22, 23) };
  }],
  ponytail: ['포니테일', ['여성스러운', '활동적'], (v, H) => {
    if (v === 'up') return { front: c.or(H, c.stroke([[15.5, 8], [15.5, 15], [16.5, 21]], 3.2)) };
    if (v === 'down') return { front: baseFront(v, H), back: c.stroke([[22, 7], [25.5, 11], [25, 19]], 3.2) };
    return { front: baseFront(v, H), back: c.stroke([[20, 7], [24.5, 10], [25, 18]], 3.2) };
  }],
  braid: ['한 갈래 땋은 머리', ['여성스러운', '시골'], (v, H) => {
    if (v === 'up') return { front: c.or(H, braid([[15.5, 12], [15.5, 18], [16, 24]])) };
    if (v === 'down') return { front: c.or(baseFront(v, H), braid([[10.5, 13], [10, 19], [11, 25]])) };
    return { front: baseFront(v, H), back: braid([[20, 12], [21, 18], [20.5, 24]]) };
  }],
  twintails: ['양갈래', ['여성스러운', '귀여운'], (v, H) => {
    if (v === 'side') return { front: baseFront(v, H), back: c.ellipse(21.5, 14, 2.3, 6) };
    return { front: baseFront(v, H), back: c.or(c.ellipse(5.5, 14, 2.3, 6), c.ellipse(25.5, 14, 2.3, 6)) };
  }],
  bun: ['똥머리', ['여성스러운'], (v, H, cx) => ({ front: c.or(baseFront(v, H), c.ellipse(v === 'side' ? cx + 2.5 : cx, v === 'side' ? 2.8 : 2.5, 3, 2.5)) })],
  buzz: ['까까머리', ['남성스러운', '군인'], (v, H) => {
    if (v === 'up') return { front: c.and(H, c.where((_x, y) => y < 13)) };
    if (v === 'down') return { front: c.and(H, c.where((_x, y) => y < 7)) };
    return { front: c.and(H, c.where((x, y) => y < 7 || (x >= 17 && y < 11))) };
  }],
  afro: ['아프로', ['펑크', '현대'], (v, _H, cx) => {
    const big = c.ellipse(v === 'side' ? cx + 1 : cx, 8.5, 9.5, 8);
    if (v === 'up') return { front: big };
    const face = v === 'down' ? c.ellipse(cx, 12.5, 6.2, 5.6) : c.ellipse(cx - 3, 12.5, 5, 5.4);
    return { front: c.minus(big, face) };
  }],
  hime: ['공주 머리', ['여성스러운', '귀족'], (v, H, cx) => {
    if (v === 'up') return { front: c.or(H, c.rect(8, 10, 23, 25)) };
    if (v === 'down') {
      const top = c.and(H, c.where((_x, y) => y < 9));
      const bangs = c.and(H, c.where((x, y) => y === 9 && x >= 10 && x <= 21));
      const locks = c.or(c.rect(7, 9, 9, 18), c.rect(22, 9, 24, 18));
      return { front: c.or(top, bangs, locks), back: c.rect(8, 12, 23, 25) };
    }
    return { front: c.or(baseFront(v, H), c.and(c.ellipse(cx + 1, 10.5, 8.3, 8.4), c.where((x, y) => x >= 16 && y < 18))), back: c.rect(16, 12, 22, 25) };
  }],
};

function hairParts(): Part[] {
  return Object.entries(HAIR).map(([key, [name, tags, fn]]) => {
    const b = part(`hair.${key}`, name, 'hair', tags);
    for (const v of VIEWS3) {
      const { front, back } = fn(v, headMask(v), headCx(v));
      b.fill(v, 'head', front, 'hair');
      if (back) b.fill(v, 'headBack', back, 'hair');
    }
    return b.build();
  });
}

// ─── 모자 ──────────────────────────────────────────────────────────────

type HatFn = (b: PartBuilder, v: View, cx: number) => void;
const HATS: Record<string, [string, string[], HatFn, Partial<Record<'p' | 'q' | 'a', string>>?]> = {
  wizard: ['고깔모자', ['판타지', '마법사'], (b, v, cx) => {
    const side = v === 'side';
    const tipX = side ? cx + 6.5 : cx + 4;
    b.fill(v, 'head', c.poly([[cx - 5.5, 6.5], [cx + 5.5, 6.5], [cx + 2, 2], [tipX, -0.5], [cx - 1, 2]]), 'p');
    b.fill(v, 'head', c.and(c.poly([[cx - 5.5, 6.5], [cx + 5.5, 6.5], [cx + 3, 3.5], [cx - 3, 3.5]]), c.where((_x, y) => y === 5)), 'a', 'flat', 1);
    b.fill(v, 'head', c.ellipse(side ? cx - 1 : cx, 6.8, side ? 9.5 : 10.5, 1.7), 'p', 'soft', 1);
  }, { p: '#3e6ec8', a: '#f2d45c' }],
  crown: ['왕관', ['판타지', '왕족'], (b, v, cx) => {
    const x0 = Math.round(cx - 5.5);
    const band = c.rect(x0, 3, x0 + 11, 4);
    const points = c.or(...[0, 3, 5.5, 8, 11].map((d) => c.poly([[x0 + d - 0.2, 3], [x0 + d + 1.2, 3], [x0 + d + 0.5, d === 5.5 ? -0.4 : 0.6]])));
    b.fill(v, 'head', c.or(band, points), 'gold');
    if (v !== 'up') b.fill(v, 'head', c.dots([[x0 + 5, 3], [x0 + 6, 3]]), 'p', 'flat', 1);
  }, { p: '#c8403c' }],
  helmet: ['기사 투구', ['판타지', '전사', '기사'], (b, v, cx) => {
    const side = v === 'side';
    const cap = c.and(c.ellipse(cx, 10.5, side ? 7.8 : 8.1, 7.7), c.where((x, y) => y < 11 || (!side && v === 'down' && (x <= 9 || x >= 22) && y < 15) || (side && x >= 15 && y < 15) || (v === 'up' && y < 16)));
    b.fill(v, 'head', cap, 'p');
    if (v !== 'up') {
      b.fill(v, 'head', c.where((x, y) => y === 10 && x >= (side ? 8 : 10) && x <= (side ? 13 : 21)), 'p', 'dark', 1);
      if (!side) b.fill(v, 'head', c.rect(15, 10, 16, 13), 'p', 'shade', 1);
    }
    b.fill(v, 'head', c.stroke([[cx + (side ? 2 : 0), 3], [cx + (side ? 5 : 1.5), -0.5]], 2.4), 'a', 'volume', 2);
  }, { p: '#9a98a6', a: '#c8403c' }],
  viking: ['뿔 투구', ['판타지', '바이킹'], (b, v, cx) => {
    const side = v === 'side';
    b.fill(v, 'head', c.and(c.ellipse(cx, 10.5, side ? 7.8 : 8.1, 7.7), c.where((_x, y) => y < 11)), 'p');
    const l: Pt[] = side ? [[17, 5], [20, 3], [21, -0.5]] : [[9.5, 6], [6.5, 4], [5.5, 0.5]];
    b.fill(v, 'head', side ? c.stroke(l, 2.2) : c.or(c.stroke(l, 2.2), c.stroke(flipX(l), 2.2)), 'cream', 'volume', 1);
  }, { p: '#9a98a6' }],
  straw: ['밀짚모자', ['시골', '농부'], (b, v, cx) => {
    b.fill(v, 'head', c.ellipse(v === 'side' ? cx - 0.5 : cx, 6.8, v === 'side' ? 11 : 12, 2.1), 'p', 'soft');
    b.fill(v, 'head', c.ellipse(cx, 4.5, 6, 3.3), 'p', 'volume', 1);
    b.fill(v, 'head', c.and(c.ellipse(cx, 4.5, 6, 3.3), c.where((_x, y) => y === 6)), 'a', 'flat', 2);
  }, { p: '#f2d45c', a: '#c8403c' }],
  cap: ['챙 모자', ['현대', '활동적'], (b, v, cx) => {
    b.fill(v, 'head', c.and(c.ellipse(cx, 10.5, 7.9, 7.6), c.where((_x, y) => y < 8)), 'p');
    if (v === 'down') b.fill(v, 'head', c.ellipse(cx, 8.2, 8.2, 1.3), 'p', 'soft', 1);
    if (v === 'side') b.fill(v, 'head', c.ellipse(cx - 7, 8.2, 5, 1.3), 'p', 'soft', 1);
  }, { p: '#62a84e' }],
  beret: ['베레모', ['현대', '예술가'], (b, v, cx) => {
    b.fill(v, 'head', c.ellipse(cx - 1, 4.6, 8.5, 2.9), 'p');
    b.fill(v, 'head', c.ellipse(cx - 1, 1.6, 1.2, 1.2), 'p');
  }, { p: '#c8403c' }],
  bandana: ['두건', ['해적', '모험가'], (b, v, cx) => {
    b.fill(v, 'head', c.and(c.ellipse(cx, 10.5, 8, 7.7), c.where((_x, y) => y < 8)), 'p');
    const tails: Pt[] = v === 'side' ? [[21, 7], [25, 9], [26, 12]] : [[22, 7], [25.5, 9], [26, 12]];
    b.fill(v, 'head', c.stroke(tails, 2), 'p');
  }, { p: '#c8403c' }],
  hood: ['후드', ['판타지', '도적', '마법사'], (b, v, cx) => {
    const side = v === 'side';
    const outer = c.ellipse(cx + (side ? 0.5 : 0), 10.5, 8.7, 8.4);
    const face = v === 'up' ? c.empty() : c.ellipse(side ? cx - 3 : cx, 12, side ? 4.8 : 5.6, 5.3);
    b.fill(v, 'head', c.or(c.minus(outer, face), c.rect(side ? 13 : 9, 16, side ? 21 : 22, 18)), 'p');
    if (v === 'up') b.fill(v, 'head', c.stroke([[cx, 4], [cx + 1, 15]], 1), 'p', 'shade', 1);
  }, { p: '#55536a' }],
  tophat: ['실크햇', ['귀족', '마술사'], (b, v, cx) => {
    b.fill(v, 'head', c.ellipse(cx, 5.5, v === 'side' ? 9 : 9.5, 1.5), 'p', 'soft');
    b.fill(v, 'head', c.rect(Math.round(cx) - 5, -1, Math.round(cx) + 4, 5), 'p', 'volume', 1);
    b.fill(v, 'head', c.rect(Math.round(cx) - 5, 3, Math.round(cx) + 4, 3), 'a', 'flat', 2);
  }, { p: '#2a2233', a: '#c8403c' }],
  chef: ['요리사 모자', ['요리사', '카페'], (b, v, cx) => {
    b.fill(v, 'head', c.rect(Math.round(cx) - 5, 3, Math.round(cx) + 4, 6), 'cream', 'soft');
    b.fill(v, 'head', c.or(c.ellipse(cx - 3, 1.5, 3, 2.5), c.ellipse(cx + 2.5, 1.5, 3, 2.5), c.ellipse(cx, 0.5, 3, 2.5)), 'cream', 'volume', 1);
  }],
  ribbon: ['리본', ['귀여운', '여성스러운'], (b, v, cx) => {
    const x = v === 'side' ? cx + 3 : cx + 4;
    const m = c.or(c.poly([[x, 3], [x - 3.5, 1], [x - 3.5, 5]]), c.poly([[x, 3], [x + 3.5, 1], [x + 3.5, 5]]));
    b.fill(v, 'head', m, 'p');
    b.fill(v, 'head', c.ellipse(x, 3, 1, 1), 'p', 'shade', 1);
  }, { p: '#e0566e' }],
  flower: ['꽃 장식', ['귀여운', '자연'], (b, v, cx) => {
    const x = v === 'up' ? cx - 5 : cx + 5;
    b.fill(v, 'head', c.or(c.ellipse(x - 1.2, 4, 1.2, 1.2), c.ellipse(x + 1.2, 4, 1.2, 1.2), c.ellipse(x, 2.8, 1.2, 1.2), c.ellipse(x, 5.2, 1.2, 1.2)), 'p', 'soft');
    b.fill(v, 'head', c.dot(Math.floor(x), 4), 'gold', 'flat', 1);
  }, { p: '#f08ca0' }],
  headband: ['머리띠', ['활동적', '격투가'], (b, v, cx) => {
    b.fill(v, 'head', c.and(c.ellipse(cx, 10.5, 7.9, 7.6), c.where((_x, y) => y === 6 || y === 7)), 'p', 'soft');
    if (v !== 'down') b.fill(v, 'head', c.stroke(v === 'side' ? [[21, 7], [25, 10]] : [[16, 7], [18, 12]], 1.5), 'p', 'soft');
  }, { p: '#c8403c' }],
};

function hatParts(): Part[] {
  return Object.entries(HATS).map(([key, [name, tags, fn, colors]]) => {
    const b = part(`hat.${key}`, name, 'hat', tags, colors ? { colors } : {});
    for (const v of VIEWS3) fn(b, v, headCx(v));
    return b.build();
  });
}

// ─── 귀 · 뿔 ───────────────────────────────────────────────────────────

function earParts(): Part[] {
  const elf = part('ears.elf', '엘프 귀', 'ears', ['판타지', '엘프']);
  elf.fill('side', 'head', c.poly([[15, 10], [17.5, 13.5], [20, 7]]), 'skin', 'volume', -4);
  for (const v of ['down', 'up'] as View[]) {
    const l: Pt[] = [[9, 10], [9, 13.5], [4.5, 7.5]];
    elf.fill(v, 'head', c.or(c.poly(l), c.poly(flipX(l))), 'skin', 'volume', -4);
  }
  const cat = part('ears.cat', '고양이 귀', 'ears', ['동물', '귀여운']);
  for (const v of VIEWS3) {
    const l: Pt[] = v === 'side' ? [[14, 6], [19, 5], [17, 0.3]] : [[8.8, 6.5], [13.5, 4.5], [9.8, 0.2]];
    cat.fill(v, 'head', v === 'side' ? c.poly(l) : c.or(c.poly(l), c.poly(flipX(l))), 'hair');
    if (v === 'down') cat.fill(v, 'head', c.dots([[10, 3], [21, 3]]), 'pink', 'flat', 1);
  }
  const bunny = part('ears.bunny', '토끼 귀', 'ears', ['동물', '귀여운']);
  for (const v of VIEWS3) {
    const segs: Pt[][] = v === 'side' ? [[[16, 5], [18.5, -2]]] : [[[11.5, 5], [10.2, -2]], [[19.5, 5], [20.8, -2]]];
    for (const s of segs) {
      bunny.fill(v, 'head', c.stroke(s, 3.2), 'hair');
      if (v === 'down') bunny.fill(v, 'head', c.stroke(s.map(([x, y]) => [x, y + 1] as Pt), 1), 'pink', 'flat', 1);
    }
  }
  const dog = part('ears.dog', '강아지 귀', 'ears', ['동물', '귀여운']);
  for (const v of VIEWS3) {
    const l: Pt[] = v === 'side' ? [[16, 4], [20, 4], [21, 11]] : [[7.5, 5], [11, 4], [7, 12]];
    dog.fill(v, 'head', v === 'side' ? c.poly(l) : c.or(c.poly(l), c.poly(flipX(l))), 'hair', 'soft', 1);
  }
  const horns = part('ears.horns', '작은 뿔', 'ears', ['판타지', '악마']);
  for (const v of VIEWS3) {
    const l: Pt[] = v === 'side' ? [[15.5, 5], [17, 2], [19.5, 0.8]] : [[11.5, 5], [10, 2.5], [11.5, 0.5]];
    horns.fill(v, 'head', v === 'side' ? c.stroke(l, 2) : c.or(c.stroke(l, 2), c.stroke(flipX(l), 2)), 'p');
  }
  const ram = part('ears.ram', '양 뿔', 'ears', ['판타지', '악마', '동물']);
  for (const v of VIEWS3) {
    const l: Pt[] = v === 'side' ? [[16, 5], [20, 3], [22, 6], [20, 9], [18, 8]] : [[10, 5], [6, 4], [4.5, 7.5], [6.5, 10], [8.5, 9]];
    ram.fill(v, 'head', v === 'side' ? c.stroke(l, 2.2) : c.or(c.stroke(l, 2.2), c.stroke(flipX(l), 2.2)), 'p');
  }
  const halo = part('ears.halo', '천사 고리', 'ears', ['판타지', '천사']);
  for (const v of VIEWS3) halo.fill(v, 'head', c.minus(c.ellipse(headCx(v), 1.5, 5.5, 1.4), c.ellipse(headCx(v), 1.5, 3.6, 0.6)), 'gold', 'soft', 4);
  const antenna = part('ears.antenna', '더듬이', 'ears', ['곤충', '재미']);
  for (const v of VIEWS3) {
    const l: Pt[] = v === 'side' ? [[15, 4], [13, 0.5]] : [[13, 4], [11, 0.5]];
    antenna.fill(v, 'head', v === 'side' ? c.stroke(l, 1) : c.or(c.stroke(l, 1), c.stroke(flipX(l), 1)), 'p', 'flat');
    const tips: Pt[] = v === 'side' ? [[12.5, 0]] : [[10.5, 0], [20.5, 0]];
    antenna.fill(v, 'head', c.or(...tips.map(([x, y]) => c.ellipse(x, y + 0.5, 1.2, 1.2))), 'a', 'soft', 1);
  }
  return [
    elf.build(), cat.build(), bunny.build(), dog.build(),
    { ...horns.build(), colors: { p: '#e8e0d0' } }, { ...ram.build(), colors: { p: '#d8c8a8' } },
    halo.build(), { ...antenna.build(), colors: { p: '#2a2233', a: '#f2d45c' } },
  ];
}

export function headParts(): Part[] {
  return [...hairParts(), ...hatParts(), ...earParts()];
}
