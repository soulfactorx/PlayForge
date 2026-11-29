/** 기본 라이브러리: 상의·하의·신발·장갑·목·등·꼬리 */
import { part, type PartBuilder } from './builder.js';
import { ARMS, LEGS, footMask, torsoMask, torsoRect } from './lib-body.js';
import { C32 as c, flipX, type Mask, type Pt } from './shapes.js';
import type { Channel, Part, View } from './types.js';

const VIEWS3: View[] = ['down', 'up', 'side'];
type PQA = Partial<Record<'p' | 'q' | 'a', string>>;

/** 소매: long = 손목까지, short = 팔꿈치 위, none */
function sleeves(b: PartBuilder, v: View, len: 'long' | 'short', ch: Channel = 'p', w = 2.3, dz = 0): void {
  for (const k of ['main', 'off'] as const) {
    const { s, h } = ARMS[v][k];
    const end: Pt = len === 'long' ? [h[0], h[1] - 1] : [s[0] + (h[0] - s[0]) * 0.4, s[1] + 2.5];
    b.fill(v, k === 'main' ? 'armMain' : 'armOff', c.stroke([s, end], w), ch, 'volume', dz);
  }
}

/** 몸통 + 아래로 퍼지는 치마 (y0 = 허리, y1 = 끝) */
function skirt(v: View, y0: number, y1: number, flare: number): Mask {
  const [x0, x1] = torsoRect(v);
  if (v === 'side') return c.poly([[x0, y0], [x1 + 1, y0], [x1 + 1 + flare * 0.75, y1], [x0 - flare * 0.6, y1]]);
  return c.poly([[x0, y0], [x1 + 1, y0], [x1 + 1 + flare, y1], [x0 - flare, y1]]);
}

const neckGap = (v: View, m: Mask) => (v === 'down' ? c.minus(m, c.dots([[15, 17], [16, 17]])) : m);

type TopFn = (b: PartBuilder, v: View) => void;
const TOPS: Record<string, [string, string[], TopFn, PQA]> = {
  tunic: ['평상복', ['기본', '판타지', '시골'], (b, v) => {
    b.fill(v, 'torso', neckGap(v, torsoMask(v)), 'p');
    b.fill(v, 'torso', c.and(torsoMask(v), c.where((_x, y) => y === 23)), 'a', 'flat', 1);
    sleeves(b, v, 'long');
  }, { p: '#3e6ec8', a: '#f2d45c' }],
  shirt: ['반팔 셔츠', ['현대', '기본'], (b, v) => {
    b.fill(v, 'torso', neckGap(v, torsoMask(v)), 'p');
    if (v === 'down') b.fill(v, 'torso', c.dots([[13, 17], [14, 17], [17, 17], [18, 17], [14, 18], [17, 18]]), 'q', 'flat', 1);
    sleeves(b, v, 'short');
  }, { p: '#86bce8', q: '#f4f0e8' }],
  tank: ['민소매', ['현대', '활동적'], (b, v) => {
    const [x0, x1] = torsoRect(v);
    const m = c.minus(torsoMask(v), c.where((x, y) => y <= 18 && (x <= x0 + 1 || x >= x1 - 1)));
    b.fill(v, 'torso', neckGap(v, m), 'p');
  }, { p: '#f4f0e8' }],
  robe: ['로브', ['판타지', '마법사', '학자'], (b, v) => {
    const m = c.or(torsoMask(v), skirt(v, 21, 30, 3.5));
    b.fill(v, 'torso', m, 'p');
    b.fill(v, 'torso', c.and(m, c.where((_x, y) => y === 22)), 'a', 'flat', 1);
    if (v === 'down') b.fill(v, 'torso', c.rect(15, 23, 16, 29), 'p', 'shade', 1);
    sleeves(b, v, 'long', 'p', 3);
  }, { p: '#3e6ec8', a: '#f2d45c' }],
  royal: ['왕의 옷', ['판타지', '왕족'], (b, v) => {
    const m = c.or(torsoMask(v), skirt(v, 21, 30, 3.5));
    b.fill(v, 'torso', m, 'p');
    const [x0, x1] = torsoRect(v);
    const collar = v === 'side' ? c.rect(x0, 17, x1, 18) : c.rect(x0 - 1, 17, x1 + 1, 18);
    b.fill(v, 'torso', collar, 'cream', 'soft', 2);
    b.fill(v, 'torso', c.and(collar, c.where((x, y) => (x + y) % 3 === 0)), 'ink', 'flat', 3);
    if (v === 'down') b.fill(v, 'torso', c.rect(15, 19, 16, 29), 'gold', 'flat', 1);
    sleeves(b, v, 'long', 'p', 3);
  }, { p: '#c8403c' }],
  dress: ['드레스', ['여성스러운', '귀족'], (b, v) => {
    const bodice = c.minus(torsoMask(v), c.where((_x, y) => y > 21));
    const sk = skirt(v, 21, 27.5, 4.5);
    b.fill(v, 'torso', c.or(neckGap(v, bodice), sk), 'p');
    b.fill(v, 'torso', c.and(sk, c.where((_x, y) => y === 27)), 'a', 'flat', 1);
    sleeves(b, v, 'short', 'p', 2.8);
  }, { p: '#e0566e', a: '#f4f0e8' }],
  armor: ['갑옷', ['판타지', '전사', '기사'], (b, v) => {
    const [x0, x1] = torsoRect(v);
    b.fill(v, 'torso', torsoMask(v), 'p');
    if (v === 'down') {
      b.fill(v, 'torso', c.ellipse(15.5, 20, 3, 2.2), 'p', 'light', 1);
      b.fill(v, 'torso', c.rect(x0, 23, x1, 23), 'a', 'flat', 1);
    }
    sleeves(b, v, 'long');
    if (v === 'side') b.fill(v, 'armMain', c.ellipse(16, 18.5, 2.8, 2), 'p', 'volume', 2);
    else {
      const left = c.ellipse(x0 - 1, 18.5, 2.6, 2);
      const right = c.ellipse(x1 + 1, 18.5, 2.6, 2);
      b.fill(v, v === 'down' ? 'armOff' : 'armMain', left, 'p', 'volume', 2);
      b.fill(v, v === 'down' ? 'armMain' : 'armOff', right, 'p', 'volume', 2);
    }
  }, { p: '#9a98a6', a: '#3e6ec8' }],
  coat: ['코트', ['귀족', '모험가', '현대'], (b, v) => {
    const [x0, x1] = torsoRect(v);
    const tails = v === 'side' ? c.rect(x1 - 3, 24, x1, 28) : v === 'up' ? c.rect(x0, 24, x1, 27) : c.or(c.rect(x0, 24, x0 + 2, 28), c.rect(x1 - 2, 24, x1, 28));
    b.fill(v, 'torso', c.or(torsoMask(v), tails), 'p');
    if (v === 'down') b.fill(v, 'torso', c.rect(15, 17, 16, 24), 'a', 'flat', 1);
    if (v === 'side') b.fill(v, 'torso', c.rect(12, 18, 12, 24), 'a', 'flat', 1);
    sleeves(b, v, 'long');
  }, { p: '#8a4ab0', a: '#f2d45c' }],
  apron: ['앞치마', ['카페', '요리사', '상인'], (b, v) => {
    const [x0, x1] = torsoRect(v);
    b.fill(v, 'torso', neckGap(v, torsoMask(v)), 'p');
    if (v === 'down') b.fill(v, 'torso', c.or(c.rect(x0 + 1, 20, x1 - 1, 27), c.rect(x0 + 1, 17, x0 + 1, 19), c.rect(x1 - 1, 17, x1 - 1, 19)), 'a', 'soft', 1);
    else if (v === 'side') b.fill(v, 'torso', c.rect(11, 20, 12, 27), 'a', 'soft', 1);
    else b.fill(v, 'torso', c.rect(11, 21, 20, 21), 'a', 'flat', 1);
    sleeves(b, v, 'long');
  }, { p: '#f4f0e8', a: '#6b4a32' }],
  suit: ['정장', ['현대', '귀족', '사무직'], (b, v) => {
    b.fill(v, 'torso', torsoMask(v), 'p');
    if (v === 'down') {
      b.fill(v, 'torso', c.dots([[14, 17], [15, 17], [16, 17], [17, 17], [15, 18], [16, 18]]), 'cream', 'flat', 1);
      b.fill(v, 'torso', c.rect(15, 18, 16, 22), 'a', 'soft', 2);
    }
    if (v === 'side') b.fill(v, 'torso', c.rect(12, 17, 12, 19), 'cream', 'flat', 1);
    sleeves(b, v, 'long');
  }, { p: '#2a2233', a: '#c8403c' }],
  hoodie: ['후드티', ['현대', '활동적'], (b, v) => {
    b.fill(v, 'torso', torsoMask(v), 'p');
    if (v === 'down') {
      b.fill(v, 'torso', c.rect(13, 21, 18, 22), 'p', 'shade', 1);
      b.fill(v, 'torso', c.dots([[14, 18], [17, 18], [14, 19], [17, 19]]), 'cream', 'flat', 1);
    }
    if (v === 'up') b.fill(v, 'torso', c.rect(12, 17, 19, 19), 'p', 'shade', 1);
    sleeves(b, v, 'long');
  }, { p: '#62a84e' }],
  gi: ['도복', ['격투가', '동양'], (b, v) => {
    b.fill(v, 'torso', torsoMask(v), 'cream');
    if (v === 'down') b.fill(v, 'torso', c.dots([[15, 17], [16, 17], [15, 18]]), 'skin', 'flat', 1);
    b.fill(v, 'torso', c.and(torsoMask(v), c.where((_x, y) => y === 22)), 'p', 'flat', 1);
    if (v === 'down') b.fill(v, 'torso', c.rect(17, 23, 17, 25), 'p', 'flat', 1);
    sleeves(b, v, 'long', 'cream');
  }, { p: '#2a2233' }],
  ninja: ['닌자복', ['닌자', '동양', '도적'], (b, v) => {
    b.fill(v, 'torso', torsoMask(v), 'q');
    b.fill(v, 'torso', c.and(torsoMask(v), c.where((_x, y) => y === 22)), 'p', 'flat', 1);
    sleeves(b, v, 'long', 'q');
  }, { q: '#2a2233', p: '#c8403c' }],
  vest: ['조끼', ['모험가', '시골', '서부'], (b, v) => {
    const [x0, x1] = torsoRect(v);
    b.fill(v, 'torso', neckGap(v, torsoMask(v)), 'q');
    const vest = v === 'down' ? c.or(c.rect(x0, 17, x0 + 2, 24), c.rect(x1 - 2, 17, x1, 24)) : v === 'up' ? torsoMask(v) : c.rect(x0 + 2, 17, x1, 24);
    b.fill(v, 'torso', c.and(vest, torsoMask(v)), 'p', 'volume', 1);
    sleeves(b, v, 'long', 'q');
  }, { p: '#6b4a32', q: '#f4f0e8' }],
  sailor: ['세일러복', ['현대', '학생', '바다'], (b, v) => {
    b.fill(v, 'torso', torsoMask(v), 'cream');
    if (v === 'down') {
      b.fill(v, 'torso', c.or(c.rect(11, 17, 13, 18), c.rect(18, 17, 20, 18)), 'p', 'flat', 1);
      b.fill(v, 'torso', c.dots([[15, 19], [16, 19], [15, 20], [16, 20]]), 'a', 'flat', 2);
    }
    if (v === 'up') b.fill(v, 'torso', c.rect(11, 17, 20, 19), 'p', 'flat', 1);
    if (v === 'side') b.fill(v, 'torso', c.rect(16, 17, 19, 19), 'p', 'flat', 1);
    sleeves(b, v, 'short', 'cream');
  }, { p: '#3e6ec8', a: '#c8403c' }],
};

function topParts(): Part[] {
  return Object.entries(TOPS).map(([key, [name, tags, fn, colors]]) => {
    const b = part(`top.${key}`, name, 'top', tags, { colors });
    for (const v of VIEWS3) fn(b, v);
    return b.build();
  });
}

// ─── 하의 ──────────────────────────────────────────────────────────────

function legsFill(b: PartBuilder, v: View, y0: number, y1: number, ch: Channel = 'p', dz = 0): void {
  for (const k of ['main', 'off'] as const) {
    const x0 = LEGS[v][k];
    b.fill(v, k === 'main' ? 'legMain' : 'legOff', c.rect(x0, y0, x0 + 2, y1), ch, 'volume', dz);
  }
}

function bottomParts(): Part[] {
  const pants = part('bottom.pants', '바지', 'bottom', ['기본'], { colors: { p: '#55536a' } });
  const shorts = part('bottom.shorts', '반바지', 'bottom', ['현대', '활동적'], { colors: { p: '#3e6ec8' } });
  const striped = part('bottom.striped', '줄무늬 바지', 'bottom', ['해적', '재미'], { colors: { p: '#f4f0e8', q: '#c8403c' } });
  const skirtP = part('bottom.skirt', '치마', 'bottom', ['여성스러운', '학생'], { colors: { p: '#3e6ec8' } });
  const longSkirt = part('bottom.longskirt', '긴 치마', 'bottom', ['여성스러운', '시골'], { colors: { p: '#8a4ab0' } });
  const tights = part('bottom.tights', '스타킹', 'bottom', ['여성스러운'], { colors: { p: '#2a2233' } });
  for (const v of VIEWS3) {
    legsFill(pants, v, 25, 28);
    legsFill(shorts, v, 25, 26);
    legsFill(striped, v, 25, 28);
    for (const k of ['main', 'off'] as const) {
      const x0 = LEGS[v][k];
      striped.fill(v, k === 'main' ? 'legMain' : 'legOff', c.where((x, y) => x >= x0 && x <= x0 + 2 && (y === 26 || y === 28)), 'q', 'flat', 1);
    }
    skirtP.fill(v, 'torso', skirt(v, 23, 27.5, 3), 'p', 'volume', -1);
    longSkirt.fill(v, 'torso', skirt(v, 23, 30, 3), 'p', 'volume', -1);
    legsFill(tights, v, 25, 28, 'p', 0);
  }
  return [pants.build(), shorts.build(), striped.build(), skirtP.build(), longSkirt.build(), tights.build()];
}

// ─── 신발 ──────────────────────────────────────────────────────────────

function shoeParts(): Part[] {
  const defs: Record<string, [string, string[], (v: View, x0: number) => [Mask, Channel][], PQA]> = {
    shoes: ['신발', ['기본'], (v, x0) => [[footMask(v, x0), 'p']], { p: '#6b4a32' }],
    boots: ['장화', ['모험가', '시골', '판타지'], (v, x0) => [[c.or(footMask(v, x0), c.rect(x0, 27, x0 + 2, 30)), 'p']], { p: '#6b4a32' }],
    greaves: ['철 장화', ['기사', '전사'], (v, x0) => [[c.or(footMask(v, x0), c.rect(x0, 26, x0 + 2, 30)), 'p'], [c.rect(x0, 26, x0 + 2, 26), 'a']], { p: '#9a98a6', a: '#c9cdd6' }],
    sneakers: ['운동화', ['현대', '활동적'], (v, x0) => [[footMask(v, x0), 'p'], [c.and(footMask(v, x0), c.where((_x, y) => y === 30)), 'q']], { p: '#c8403c', q: '#f4f0e8' }],
    sandals: ['샌들', ['여름', '고대'], (v, x0) => [[c.and(footMask(v, x0), c.where((_x, y) => y === 30)), 'p'], [c.rect(x0, 29, x0 + 2, 29).map((m, i) => (m && i % 2 ? 1 : 0)), 'p']], { p: '#a8774b' }],
    heels: ['구두', ['여성스러운', '귀족'], (v, x0) => [[footMask(v, x0), 'p'], [c.and(footMask(v, x0), c.where((_x, y) => y === 29)), 'skin']], { p: '#c8403c' }],
  };
  return Object.entries(defs).map(([key, [name, tags, fn, colors]]) => {
    const b = part(`shoes.${key}`, name, 'shoes', tags, { colors });
    for (const v of VIEWS3) {
      for (const k of ['main', 'off'] as const) {
        fn(v, LEGS[v][k]).forEach(([m, ch], i) => b.fill(v, k === 'main' ? 'legMain' : 'legOff', m, ch, i ? 'flat' : 'volume', i));
      }
    }
    return b.build();
  });
}

// ─── 장갑 · 목 ─────────────────────────────────────────────────────────

function handParts(): Part[] {
  const gloves = part('hands.gloves', '장갑', 'hands', ['기본', '겨울'], { colors: { p: '#6b4a32' } });
  const gauntlets = part('hands.gauntlets', '건틀릿', 'hands', ['기사', '전사'], { colors: { p: '#9a98a6' } });
  const wraps = part('hands.wraps', '붕대', 'hands', ['격투가'], { colors: { p: '#f4f0e8' } });
  for (const v of VIEWS3) {
    for (const k of ['main', 'off'] as const) {
      const { s, h } = ARMS[v][k];
      const seg = k === 'main' ? 'armMain' : 'armOff';
      gloves.fill(v, seg, c.ellipse(h[0], h[1], 1.3, 1.3), 'p', 'soft', 2);
      const fore: Pt = [s[0] + (h[0] - s[0]) * 0.6, s[1] + (h[1] - s[1]) * 0.6];
      gauntlets.fill(v, seg, c.or(c.stroke([fore, [h[0], h[1] - 1]], 2.6), c.ellipse(h[0], h[1], 1.4, 1.4)), 'p', 'volume', 2);
      wraps.fill(v, seg, c.and(c.or(c.stroke([fore, [h[0], h[1] - 1]], 2.4), c.ellipse(h[0], h[1], 1.3, 1.3)), c.where((_x, y) => y % 2 === 0)), 'p', 'flat', 2);
    }
  }
  return [gloves.build(), gauntlets.build(), wraps.build()];
}

function neckParts(): Part[] {
  const scarf = part('neck.scarf', '목도리', 'neck', ['겨울', '모험가'], { colors: { p: '#c8403c' } });
  scarf.fill('down', 'torso', c.rect(12, 16, 19, 17), 'p', 'volume');
  scarf.fill('down', 'torso', c.rect(17, 18, 18, 21), 'p', 'volume', 1);
  scarf.fill('up', 'torso', c.rect(12, 16, 19, 17), 'p', 'volume');
  scarf.fill('up', 'torso', c.rect(13, 18, 14, 20), 'p', 'volume', 1);
  scarf.fill('side', 'torso', c.rect(12, 16, 18, 17), 'p', 'volume');
  scarf.fill('side', 'torsoBack', c.stroke([[18, 17], [21, 18], [23, 20]], 2), 'p', 'volume');
  const necklace = part('neck.necklace', '목걸이', 'neck', ['귀족', '여성스러운'], { colors: { a: '#3e6ec8' } });
  necklace.fill('down', 'torso', c.dots([[13, 17], [14, 18], [17, 18], [18, 17]]), 'gold', 'flat');
  necklace.fill('down', 'torso', c.dots([[15, 19], [16, 19]]), 'a', 'flat');
  necklace.fill('side', 'torso', c.dots([[12, 18], [13, 19]]), 'gold', 'flat');
  const bowtie = part('neck.bowtie', '나비넥타이', 'neck', ['귀족', '카페', '현대'], { colors: { p: '#c8403c' } });
  bowtie.fill('down', 'torso', c.or(c.poly([[15.5, 18], [13, 16.8], [13, 19.2]]), c.poly([[16, 18], [18.5, 16.8], [18.5, 19.2]])), 'p', 'soft');
  bowtie.fill('side', 'torso', c.dots([[11, 17], [11, 18]]), 'p', 'flat');
  const ruff = part('neck.ruff', '주름 깃', 'neck', ['귀족', '광대'], { colors: { p: '#f4f0e8' } });
  for (const v of VIEWS3) {
    const [x0, x1] = torsoRect(v);
    ruff.fill(v, 'torso', c.and(c.rect(x0 - 1, 16, x1 + 1, 17), c.where((x, y) => (x + y) % 2 === 0 || y === 17)), 'p', 'soft');
  }
  return [scarf.build(), necklace.build(), bowtie.build(), ruff.build()];
}

// ─── 등 (망토·날개·가방) ───────────────────────────────────────────────

function backParts(): Part[] {
  const cape = part('back.cape', '망토', 'back', ['판타지', '모험가', '귀족'], { colors: { p: '#c8403c', a: '#f2d45c' } });
  cape.fill('down', 'torsoBack', c.poly([[10, 17], [21, 17], [25, 29], [6, 29]]), 'p', 'far');
  cape.fill('up', 'torsoBack', c.poly([[10, 17], [21, 17], [25, 29], [6, 29]]), 'p');
  cape.fill('up', 'torsoBack', c.rect(11, 16, 20, 16), 'a', 'flat', 1);
  cape.fill('side', 'torsoBack', c.poly([[16, 17], [19.5, 17], [24, 29], [15, 29]]), 'p');

  const wing = (id: string, name: string, tags: string[], colors: PQA, draw: (b: PartBuilder, v: View, flip: boolean, shift: number) => void) => {
    const b = part(id, name, 'back', tags, { colors });
    for (const v of VIEWS3) {
      if (v === 'side') draw(b, v, true, -2);
      else {
        draw(b, v, false, 0);
        draw(b, v, true, 0);
      }
    }
    return b.build();
  };
  const fl = (pts: Pt[], flip: boolean, shift: number): Pt[] => {
    const q = pts.map(([x, y]) => [x + shift, y] as Pt);
    return flip ? flipX(q) : q;
  };
  const SHAPES: Record<string, Pt[]> = {
    angel: [[11, 17], [6, 12], [2, 11], [0.5, 15], [2.5, 19], [5, 22], [9.5, 23]],
    bat: [[11, 17], [6, 10], [1.5, 8.5], [0.5, 13], [3, 15.5], [1.5, 19.5], [5.5, 18.5], [7.5, 22], [10, 19.5]],
    dragon: [[11, 16], [5, 8], [0, 7], [0, 12], [2.5, 14.5], [0.5, 19], [5, 18], [7, 22.5], [10.5, 20]],
  };
  const angel = wing('back.wings.angel', '천사 날개', ['판타지', '천사'], { p: '#f4f0e8' }, (b, v, flip, sh) => {
    const m = c.poly(fl(SHAPES.angel!, flip, sh));
    b.fill(v, 'torsoBack', m, 'p');
    b.fill(v, 'torsoBack', c.and(m, c.where((x, y) => (y + (flip ? 0 : 1)) % 3 === 0 && (flip ? x > 21 : x < 10))), 'p', 'shade', 1);
  });
  const boned = (key: 'bat' | 'dragon') => (b: PartBuilder, v: View, flip: boolean, sh: number) => {
    b.fill(v, 'torsoBack', c.poly(fl(SHAPES[key]!, flip, sh)), 'p');
    const shoulder = fl([[11, 17]], flip, sh)[0]!;
    for (const t of fl([[1.5, 8.5], [3, 15.5], [5.5, 18.5]], flip, sh)) b.fill(v, 'torsoBack', c.stroke([shoulder, t], 1), 'p', 'dark', 1);
  };
  const bat = wing('back.wings.bat', '박쥐 날개', ['판타지', '악마', '흡혈귀'], { p: '#2a2233' }, boned('bat'));
  const dragon = wing('back.wings.dragon', '용 날개', ['판타지', '용'], { p: '#c8403c' }, boned('dragon'));
  const fairy = wing('back.wings.fairy', '요정 날개', ['판타지', '요정', '귀여운'], { p: '#b8dcf4' }, (b, v, flip, sh) => {
    const a = fl([[6, 13]], flip, sh)[0]!;
    const d = fl([[7, 20]], flip, sh)[0]!;
    b.fill(v, 'torsoBack', c.or(c.ellipse(a[0], a[1], 4, 4.8), c.ellipse(d[0], d[1], 3, 2.6)), 'p', 'soft');
  });

  const pack = part('back.backpack', '배낭', 'back', ['모험가', '현대', '학생'], { colors: { p: '#a8774b', q: '#6b4a32' } });
  pack.fill('up', 'torsoBack', c.rect(12, 18, 19, 25), 'p');
  pack.fill('up', 'torsoBack', c.rect(12, 18, 19, 20), 'q', 'soft', 1);
  pack.fill('down', 'torso', c.or(c.rect(12, 17, 12, 21), c.rect(19, 17, 19, 21)), 'q', 'flat', 5);
  pack.fill('side', 'torsoBack', c.rect(19, 18, 22, 25), 'p');
  pack.fill('side', 'torso', c.rect(16, 17, 16, 21), 'q', 'flat', 5);

  const quiver = part('back.quiver', '화살통', 'back', ['궁수', '사냥꾼', '판타지'], { colors: { p: '#6b4a32', a: '#c8403c' } });
  quiver.fill('up', 'torsoBack', c.stroke([[13, 25], [19, 15]], 3), 'p');
  quiver.fill('up', 'torsoBack', c.dots([[18, 13], [19, 13], [20, 14]]), 'a', 'flat', 1);
  quiver.fill('side', 'torsoBack', c.stroke([[20.5, 25], [22.5, 16]], 3), 'p');
  quiver.fill('side', 'torsoBack', c.dots([[22, 14], [23, 14], [22, 13]]), 'a', 'flat', 1);
  quiver.fill('down', 'torsoBack', c.dots([[21, 15], [22, 14], [22, 15]]), 'a', 'flat', 1);

  const swordBack = part('back.sword', '등에 멘 대검', 'back', ['전사', '판타지'], { colors: { p: '#6b4a32' } });
  swordBack.fill('up', 'torsoBack', c.stroke([[11, 27], [21, 12]], 2.4), 'metal');
  swordBack.fill('up', 'torsoBack', c.stroke([[19, 15], [22, 10]], 1.8), 'p', 'volume', 1);
  swordBack.fill('down', 'torsoBack', c.stroke([[21, 14], [23, 10]], 1.8), 'p');
  swordBack.fill('side', 'torsoBack', c.stroke([[18, 27], [21, 12]], 2.4), 'metal');
  swordBack.fill('side', 'torsoBack', c.stroke([[20.5, 14], [22, 9]], 1.8), 'p', 'volume', 1);

  return [cape.build(), angel, bat, dragon, fairy, pack.build(), quiver.build(), swordBack.build()];
}

// ─── 꼬리 ──────────────────────────────────────────────────────────────

function tailParts(): Part[] {
  const ox = (v: View) => (v === 'up' ? -4 : v === 'side' ? 1 : 0);
  const sh = (v: View, pts: Pt[]): Pt[] => pts.map(([x, y]) => [x + ox(v), y]);
  const defs: Record<string, [string, string[], (b: PartBuilder, v: View) => void, PQA?]> = {
    cat: ['고양이 꼬리', ['동물', '귀여운'], (b, v) => b.fill(v, 'tail', c.stroke(sh(v, [[19, 25], [23.5, 24], [26, 20], [25.5, 15]]), 2.2), 'hair')],
    fox: ['여우 꼬리', ['동물', '판타지'], (b, v) => {
      const [[x, y]] = sh(v, [[24.5, 20.5]]) as [Pt];
      b.fill(v, 'tail', c.ellipse(x, y, 3.6, 6.2), 'hair');
      b.fill(v, 'tail', c.ellipse(x + 0.3, y - 4.4, 2.4, 2), 'cream', 'volume', 1);
    }],
    devil: ['악마 꼬리', ['판타지', '악마'], (b, v) => {
      b.fill(v, 'tail', c.stroke(sh(v, [[19, 25], [24, 24], [26, 19.5], [25.5, 17]]), 1.4), 'p');
      const [[x, y]] = sh(v, [[25.5, 15.5]]) as [Pt];
      b.fill(v, 'tail', c.poly([[x - 2, y + 1.5], [x + 2, y + 1.5], [x, y - 2]]), 'p');
    }, { p: '#c8403c' }],
    lizard: ['용 꼬리', ['판타지', '용'], (b, v) => b.fill(v, 'tail', c.poly(sh(v, [[18, 23.5], [24, 26], [29, 29], [29.5, 30.5], [23, 29.5], [18, 28]])), 'p'), { p: '#62a84e' }],
    bunny: ['토끼 꼬리', ['동물', '귀여운'], (b, v) => {
      if (v !== 'down') b.fill(v, 'tail', c.ellipse(v === 'up' ? 15.5 : 20.5, 24.5, 2.3, 2.1), 'cream', 'soft');
    }],
    dog: ['강아지 꼬리', ['동물'], (b, v) => b.fill(v, 'tail', c.stroke(sh(v, [[19, 24], [22, 21], [23, 17]]), 2.4), 'hair')],
  };
  return Object.entries(defs).map(([key, [name, tags, fn, colors]]) => {
    const b = part(`tail.${key}`, name, 'tail', tags, colors ? { colors } : {});
    for (const v of VIEWS3) fn(b, v);
    return b.build();
  });
}

export function wearParts(): Part[] {
  return [...topParts(), ...bottomParts(), ...shoeParts(), ...handParts(), ...neckParts(), ...backParts(), ...tailParts()];
}
