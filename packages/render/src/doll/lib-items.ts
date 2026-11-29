/**
 * 기본 라이브러리: 무기(쥐는 손)와 보조 손 물건.
 * 손 = (0, 0), 위쪽이 −y. 무기는 위를 향하게 그리고, 동작이 각도를 정한다.
 */
import { part, type PartBuilder } from './builder.js';
import { CHAND as h, type Pt } from './shapes.js';
import type { Part, View, WeaponKind } from './types.js';

const VIEWS3: View[] = ['down', 'up', 'side'];
/** t = 손에서 위쪽 거리, perp = 옆 (+ = 오른쪽) */
const at = (t: number, perp = 0): Pt => [perp, -t];

/** 날이 한쪽인 무기는 뒷모습·옆모습에서 반대쪽 (앞을 향하게) */
const sideOf = (v: View) => (v === 'down' ? 1 : -1);

type WFn = (b: PartBuilder, v: View, side: number) => void;
const WEAPONS: Record<string, [string, string[], WeaponKind, boolean, WFn, Partial<Record<'p' | 'q' | 'a', string>>?]> = {
  sword: ['검', ['판타지', '전사', '기사'], 'slash', false, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(1.5), at(11)], 2.2), 'metal');
    b.fill(v, 'weapon', h.stroke([at(11), at(12.3)], 1.2), 'metal', 'flat');
    b.fill(v, 'weapon', h.stroke([at(1, -2.2), at(1, 2.2)], 1.6), 'gold', 'volume', 1);
    b.fill(v, 'weapon', h.stroke([at(-1.5), at(0.5)], 1.6), 'wood', 'volume', 1);
  }],
  greatsword: ['대검', ['판타지', '전사'], 'slash', false, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(1.5), at(15)], 3), 'metal');
    b.fill(v, 'weapon', h.stroke([at(2.5), at(14)], 0.8), 'metal', 'light', 1);
    b.fill(v, 'weapon', h.stroke([at(1, -3), at(1, 3)], 1.8), 'p', 'volume', 1);
    b.fill(v, 'weapon', h.stroke([at(-2.5), at(0.5)], 1.6), 'leather', 'volume', 1);
  }, { p: '#55536a' }],
  dagger: ['단검', ['도적', '닌자'], 'thrust', false, (b, v) => {
    b.fill(v, 'weapon', h.poly([at(1, -1), at(1, 1), at(7)]), 'metal');
    b.fill(v, 'weapon', h.stroke([at(0.5, -1.6), at(0.5, 1.6)], 1.2), 'gold', 'flat', 1);
    b.fill(v, 'weapon', h.stroke([at(-1.5), at(0)], 1.4), 'leather', 'volume', 1);
  }],
  axe: ['도끼', ['판타지', '전사', '바이킹', '나무꾼'], 'slash', false, (b, v, s) => {
    b.fill(v, 'weapon', h.stroke([at(-2), at(9.5)], 1.7), 'wood');
    b.fill(v, 'weapon', h.poly([at(6.5, 0.5 * s), at(9.8, 0.5 * s), at(10.8, 4.2 * s), at(5.5, 4.2 * s)]), 'metal', 'volume', 1);
  }],
  hammer: ['망치', ['대장장이', '전사'], 'slash', false, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(-2), at(9)], 1.7), 'wood');
    b.fill(v, 'weapon', h.rect(-3, -11, 2, -8), 'metal', 'volume', 1);
  }],
  spear: ['창', ['판타지', '병사', '기사'], 'thrust', true, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(-7), at(12)], 1.5), 'wood');
    b.fill(v, 'weapon', h.poly([at(11.5, -1.8), at(11.5, 1.8), at(17)]), 'metal', 'volume', 1);
    b.fill(v, 'weapon', h.stroke([at(11.2, -1), at(11.2, 1)], 1), 'a', 'flat', 2);
  }, { a: '#c8403c' }],
  staff: ['지팡이', ['판타지', '마법사'], 'cast', true, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(-7), at(12)], 1.7), 'wood');
    b.fill(v, 'weapon', h.ellipse(0, -14.2, 2.4, 2.4), 'a', 'volume', 1);
    b.fill(v, 'weapon', h.dot(-1, -16), 'white', 'flat', 2);
  }, { a: '#86bce8' }],
  wand: ['마법봉', ['판타지', '마법사', '귀여운'], 'cast', false, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(0), at(5.5)], 1.2), 'wood', 'flat');
    const [x, y] = at(7);
    b.fill(v, 'weapon', h.poly([[x, y - 2.2], [x + 0.7, y - 0.7], [x + 2.2, y], [x + 0.7, y + 0.7], [x, y + 2.2], [x - 0.7, y + 0.7], [x - 2.2, y], [x - 0.7, y - 0.7]]), 'a', 'soft', 1);
  }, { a: '#f2d45c' }],
  bow: ['활', ['판타지', '궁수', '사냥꾼'], 'bow', false, (b, v, s) => {
    const pts: Pt[] = [];
    for (let t = -1; t <= 1.001; t += 0.25) pts.push([s * (1.5 + 3 * (1 - t * t)), t * 8]);
    b.fill(v, 'weapon', h.stroke(pts, 1.6), 'wood');
    b.fill(v, 'weapon', h.stroke([[s * 1.3, -8], [s * 1.3, 8]], 0.8), 'cream', 'flat', 1);
  }],
  pickaxe: ['곡괭이', ['광부', '일꾼'], 'tool', false, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(-2), at(9.5)], 1.6), 'wood');
    b.fill(v, 'weapon', h.stroke([at(8, -5), at(10, -1), at(10, 1), at(8, 5)], 1.6), 'metal', 'volume', 1);
  }],
  hoe: ['괭이', ['농부', '시골'], 'tool', false, (b, v, s) => {
    b.fill(v, 'weapon', h.stroke([at(-2), at(11)], 1.5), 'wood');
    b.fill(v, 'weapon', h.rect(s > 0 ? 0 : -3, -12, s > 0 ? 3 : 0, -10), 'metal', 'volume', 1);
  }],
  rod: ['낚싯대', ['어부', '시골'], 'tool', true, (b, v, s) => {
    b.fill(v, 'weapon', h.stroke([at(-2), at(15, 1.5 * s)], 1.1), 'wood', 'flat');
    b.fill(v, 'weapon', h.stroke([at(15, 1.5 * s), at(9, 3.5 * s)], 0.7), 'cream', 'flat', 1);
  }],
  ladle: ['국자', ['요리사', '카페'], 'tool', false, (b, v) => {
    b.fill(v, 'weapon', h.stroke([at(-1), at(7)], 1.1), 'metal', 'flat');
    b.fill(v, 'weapon', h.ellipse(0, -8.5, 2, 1.6), 'metal', 'volume', 1);
  }],
  katana: ['카타나', ['닌자', '동양', '무사'], 'slash', false, (b, v, s) => {
    b.fill(v, 'weapon', h.stroke([at(2), at(8, 0.5 * s), at(13, 1.5 * s)], 1.6), 'metal');
    b.fill(v, 'weapon', h.stroke([at(1.2, -1.5), at(1.2, 1.5)], 1.2), 'gold', 'flat', 1);
    b.fill(v, 'weapon', h.stroke([at(-2.5), at(0.6)], 1.5), 'p', 'volume', 1);
  }, { p: '#2a2233' }],
};

function weaponParts(): Part[] {
  return Object.entries(WEAPONS).map(([key, [name, tags, kind, long, fn, colors]]) => {
    const b = part(`weapon.${key}`, name, 'weapon', tags, { weapon: kind, long, ...(colors ? { colors } : {}) });
    for (const v of VIEWS3) fn(b, v, sideOf(v));
    return b.build();
  });
}

// ─── 보조 손 ───────────────────────────────────────────────────────────

/** 방패 중심 (손 기준) */
const SHIELD_AT: Record<View, Pt> = { down: [-1.2, -1], up: [1, -1], side: [-1, -1] };

type OFn = (b: PartBuilder, v: View, s: number) => void;
const OFFHAND: Record<string, [string, string[], OFn, Partial<Record<'p' | 'q' | 'a', string>>?]> = {
  shield: ['방패', ['판타지', '기사', '전사'], (b, v) => {
    const [x, y] = SHIELD_AT[v];
    b.fill(v, 'offhand', h.poly([[x - 3.3, y - 4.5], [x + 3.3, y - 4.5], [x + 3.3, y + 0.5], [x, y + 4.5], [x - 3.3, y + 0.5]]), 'q');
    b.fill(v, 'offhand', h.poly([[x - 2.3, y - 3.5], [x + 2.3, y - 3.5], [x + 2.3, y + 0.3], [x, y + 3.2], [x - 2.3, y + 0.3]]), 'p', 'volume', 1);
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    b.fill(v, 'offhand', h.or(h.rect(fx, fy - 2, fx, fy + 1), h.rect(fx - 1, fy - 1, fx + 1, fy - 1)), 'p', 'light', 2);
  }, { p: '#3e6ec8', q: '#9a98a6' }],
  buckler: ['둥근 방패', ['판타지', '전사', '바이킹'], (b, v) => {
    const [x, y] = SHIELD_AT[v];
    b.fill(v, 'offhand', h.ellipse(x, y, 3.6, 3.6), 'p');
    b.fill(v, 'offhand', h.ellipse(x, y, 1.2, 1.2), 'metal', 'volume', 1);
  }, { p: '#8a5a34' }],
  book: ['책', ['학자', '마법사', '상인'], (b, v, s) => {
    b.fill(v, 'offhand', h.rect(-1, -3, 2, 0), 'p');
    b.fill(v, 'offhand', h.rect(s > 0 ? 2 : -1, -3, s > 0 ? 2 : -1, 0), 'cream', 'flat', 1);
  }, { p: '#c8403c' }],
  lantern: ['랜턴', ['모험가', '광부'], (b, v) => {
    b.fill(v, 'offhand', h.rect(0, 1, 0, 2), 'q', 'flat');
    b.fill(v, 'offhand', h.rect(-1, 3, 1, 6), 'gold', 'soft');
    b.fill(v, 'offhand', h.rect(-1, 3, 1, 3), 'q', 'flat', 1);
  }, { q: '#55536a' }],
  torch: ['횃불', ['모험가', '탐험가'], (b, v) => {
    b.fill(v, 'offhand', h.stroke([[0, 2], [0, -5]], 1.4), 'wood');
    b.fill(v, 'offhand', h.ellipse(0, -7, 1.6, 2.2), 'p', 'soft', 1);
    b.fill(v, 'offhand', h.ellipse(0, -6.5, 0.8, 1.1), 'gold', 'light', 2);
  }, { p: '#e8903a' }],
  tray: ['쟁반', ['카페', '종업원'], (b, v) => {
    b.fill(v, 'offhand', h.rect(-3, -1, 3, -1), 'metal', 'soft');
    b.fill(v, 'offhand', h.rect(-1, -4, 1, -2), 'cream', 'soft', 1);
    b.fill(v, 'offhand', h.dot(0, -3), 'p', 'flat', 2);
  }, { p: '#6b4a32' }],
  cup: ['찻잔', ['카페', '귀족'], (b, v) => {
    b.fill(v, 'offhand', h.rect(-1, -2, 1, 0), 'cream', 'soft');
    b.fill(v, 'offhand', h.dot(2, -1), 'cream', 'flat');
  }],
  orb: ['수정 구슬', ['마법사', '점술가'], (b, v) => {
    b.fill(v, 'offhand', h.ellipse(0, -2, 2.2, 2.2), 'p');
    b.fill(v, 'offhand', h.dot(-1, -3), 'white', 'flat', 1);
  }, { p: '#8a4ab0' }],
  bag: ['돈주머니', ['상인', '도적'], (b, v) => {
    b.fill(v, 'offhand', h.ellipse(0, 2.5, 2.3, 2.3), 'p');
    b.fill(v, 'offhand', h.rect(-1, 0, 1, 0), 'gold', 'flat', 1);
  }, { p: '#a8774b' }],
  flower: ['꽃다발', ['귀여운', '정원사'], (b, v) => {
    b.fill(v, 'offhand', h.stroke([[0, 1], [0, -3]], 1), 'q', 'flat');
    b.fill(v, 'offhand', h.or(h.ellipse(-1.2, -4, 1.2, 1.2), h.ellipse(1.2, -4.2, 1.2, 1.2), h.ellipse(0, -5.5, 1.2, 1.2)), 'p', 'soft', 1);
  }, { p: '#f08ca0', q: '#62a84e' }],
};

function offhandParts(): Part[] {
  return Object.entries(OFFHAND).map(([key, [name, tags, fn, colors]]) => {
    const b = part(`offhand.${key}`, name, 'offhand', tags, colors ? { colors } : {});
    for (const v of VIEWS3) fn(b, v, sideOf(v));
    return b.build();
  });
}

export function itemParts(): Part[] {
  return [...weaponParts(), ...offhandParts()];
}
