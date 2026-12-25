/**
 * 파츠 조합 → 프레임. 부위마다 관절 변환(이동·회전)을 계산해 파츠 레이어를 놓고,
 * 명암·부위 경계·외곽선·효과를 입힌다. 회전은 Scale2x 두 번(4배)으로 키운 뒤 뽑아 도트가 덜 깨지게 한다.
 */
import { mix, type Ramp } from '../color.js';
import { outlineStyle, paletteRamp, snapColor } from '../palettes.js';
import { DOLL_ANIMS, type AnimDef, type DollAnim, type Fx, type Pose } from './anims.js';
import { getPart } from './registry.js';
import { ID, RIG, SIZE, SLOT_Z, apply, invert, mul, rotateAbout, translate, type Mat, type P2 } from './rig.js';
import { CHANNELS, SLOTS, decode, type Channel, type Layer, type Part, type Recipe, type Seg, type Slot, type Tone, type View, type WeaponKind } from './types.js';

const S = SIZE;
export const OUTLINE = '#1e1a28';

export const FIXED: Partial<Record<Channel, string>> = {
  metal: '#c9cdd6', wood: '#8a5a34', gold: '#f2c94c', leather: '#6b4a32', cream: '#f4f0e8',
  ink: '#1e1a28', white: '#ffffff', mouth: '#5a1f2a', pink: '#f08ca0',
};
export const DEFAULT_PQA = { p: '#3e6ec8', q: '#55536a', a: '#f2d45c' } as const;

export const DEFAULT_RECIPE: Recipe = {
  parts: {
    body: 'body.base', eyes: 'eyes.shine', brows: 'brows.thin', mouth: 'mouth.neutral', hair: 'hair.short',
    top: 'top.tunic', bottom: 'bottom.pants', shoes: 'shoes.shoes',
  },
  colors: { skin: '#f2c79a', hair: '#6b4a32', eye: '#2a2233' },
};

// ─── 레이어 준비 (자동 명암 확정 + 4배 확대본) ───────────────────────

interface Prepared {
  /** 명암이 정해진 값 */
  px: Uint8Array;
  /** Scale2x 두 번 (회전용) */
  x4?: Uint8Array;
}
const prepCache = new WeakMap<Layer, Prepared>();

function prepare(l: Layer): Prepared {
  let p = prepCache.get(l);
  if (p) return p;
  const px = new Uint8Array(l.px);
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < l.w && y < l.h ? l.px[y * l.w + x]! : 0);
  const chOf = (v: number) => (v ? Math.floor((v - 1) / 5) : -1);
  for (let y = 0; y < l.h; y++) {
    for (let x = 0; x < l.w; x++) {
      const v = l.px[y * l.w + x]!;
      if (!v || (v - 1) % 5 !== 0) continue;
      const ch = chOf(v);
      const same = (xx: number, yy: number) => chOf(at(xx, yy)) === ch;
      const tone: Tone = !same(x + 1, y) || !same(x, y + 1) ? 2 : !same(x - 1, y) || !same(x, y - 1) ? 4 : 3;
      px[y * l.w + x] = v + tone;
    }
  }
  p = { px };
  prepCache.set(l, p);
  return p;
}

function scale2x(src: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * 2 * h * 2);
  const at = (x: number, y: number) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]!;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const E = at(x, y);
      const B = at(x, y - 1);
      const D = at(x - 1, y);
      const F = at(x + 1, y);
      const H = at(x, y + 1);
      let e0 = E, e1 = E, e2 = E, e3 = E;
      if (B !== H && D !== F) {
        e0 = D === B ? D : E;
        e1 = B === F ? F : E;
        e2 = D === H ? D : E;
        e3 = H === F ? F : E;
      }
      const o = y * 2 * w * 2 + x * 2;
      out[o] = e0;
      out[o + 1] = e1;
      out[o + w * 2] = e2;
      out[o + w * 2 + 1] = e3;
    }
  }
  return out;
}

function x4(l: Layer): Uint8Array {
  const p = prepare(l);
  return (p.x4 ??= scale2x(scale2x(p.px, l.w, l.h), l.w * 2, l.h * 2));
}

// ─── 프레임 ────────────────────────────────────────────────────────────

/** 한 프레임의 칸별 정보 (색은 마지막에 정한다) */
interface Buf {
  val: Uint8Array;
  slot: Uint8Array;
  seg: Uint8Array;
  z: Float32Array;
}
const SEG_IDX: Record<Seg, number> = {
  torso: 1, head: 2, headBack: 3, torsoBack: 4, armMain: 5, armOff: 6, legMain: 7, legOff: 8, tail: 9, weapon: 10, offhand: 11,
};

export interface ResolvedParts {
  bySlot: Partial<Record<Slot, Part>>;
  weapon: WeaponKind;
  long: boolean;
}

export function resolveParts(r: Recipe): ResolvedParts {
  const bySlot: Partial<Record<Slot, Part>> = {};
  for (const slot of SLOTS) {
    const id = r.parts[slot] === undefined && slot === 'body' ? 'body.base' : r.parts[slot];
    const p = id ? getPart(id) : undefined;
    if (p) bySlot[slot] = p;
  }
  const w = bySlot.weapon;
  return { bySlot, weapon: w?.weapon ?? 'none', long: Boolean(w?.long) };
}

/** 손에 든 것을 내려놓은 조합 */
function emptyHanded(rp: ResolvedParts): ResolvedParts {
  return { bySlot: { ...rp.bySlot, weapon: undefined, offhand: undefined }, weapon: 'none', long: false };
}

/** 앞모습 기준 무기 각도 (생략 시) */
function restAngle(view: View, kind: WeaponKind, long: boolean): number {
  if (view === 'side') {
    if (kind === 'bow') return 0;
    return long ? -10 : -130;
  }
  const a = kind === 'bow' || long ? 0 : 12;
  return view === 'up' ? -a : a;
}

interface Frame {
  buf: Buf;
  hand: P2;
  tip: P2;
}

function placeLayer(buf: Buf, l: Layer, m: Mat, z: number, slotIdx: number): void {
  const rotated = Math.abs(m[1]) > 1e-6 || Math.abs(m[0] - 1) > 1e-6;
  const segI = SEG_IDX[l.seg];
  const put = (i: number, v: number) => {
    if (!v || buf.z[i]! > z) return;
    buf.val[i] = v;
    buf.z[i] = z;
    buf.slot[i] = slotIdx;
    buf.seg[i] = segI;
  };
  if (!rotated) {
    const ox = Math.round(m[4]);
    const oy = Math.round(m[5]);
    const px = prepare(l).px;
    for (let y = 0; y < l.h; y++) {
      const dy = l.y + y + oy;
      if (dy < 0 || dy >= S) continue;
      for (let x = 0; x < l.w; x++) {
        const dx = l.x + x + ox;
        if (dx < 0 || dx >= S) continue;
        put(dy * S + dx, px[y * l.w + x]!);
      }
    }
    return;
  }
  const big = x4(l);
  const inv = invert(m);
  const corners: P2[] = [[l.x, l.y], [l.x + l.w, l.y], [l.x, l.y + l.h], [l.x + l.w, l.y + l.h]].map((p) => apply(m, p as P2));
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(S - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(S - 1, Math.ceil(Math.max(...ys)));
  const W = l.w * 4;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const [sx, sy] = apply(inv, [x + 0.5, y + 0.5]);
      const gx = Math.floor((sx - l.x) * 4);
      const gy = Math.floor((sy - l.y) * 4);
      if (gx < 0 || gy < 0 || gx >= W || gy >= l.h * 4) continue;
      put(y * S + x, big[gy * W + gx]!);
    }
  }
}

/** 한 방향·한 자세를 칸 정보로 그린다 */
function drawPose(rp: ResolvedParts, view: View, pose: Pose): Frame {
  const rig = RIG[view];
  const flip = view === 'up' ? -1 : 1;
  const sideV = view === 'side';
  const dx = (pose.dx ?? 0) * flip;
  const root = translate(dx, pose.dy ?? 0);
  const torso = mul(root, mul(translate(0, pose.bob ?? 0), rotateAbout((pose.tilt ?? 0) * flip, rig.hip)));
  const head = mul(torso, mul(translate((pose.hx ?? 0) * flip, pose.hy ?? 0), rotateAbout((pose.hr ?? 0) * flip, rig.neck)));
  const rotM = sideV ? pose.aM ?? 0 : view === 'down' ? -(pose.aM ?? 0) : pose.aM ?? 0;
  const rotO = sideV ? pose.aO ?? 0 : view === 'down' ? pose.aO ?? 0 : -(pose.aO ?? 0);
  const armMain = mul(torso, mul(translate(0, pose.mDy ?? 0), rotateAbout(rotM, rig.shoulderMain)));
  const armOff = mul(torso, mul(translate(0, pose.oDy ?? 0), rotateAbout(rotO, rig.shoulderOff)));
  const legRot = (v?: number) => (sideV ? v ?? 0 : 0);
  const legMain = mul(root, mul(translate(0, -(pose.uM ?? 0)), rotateAbout(legRot(pose.lM), rig.legMain)));
  const legOff = mul(root, mul(translate(0, -(pose.uO ?? 0)), rotateAbout(legRot(pose.lO), rig.legOff)));
  const tail = mul(root, mul(translate(0, pose.bob ?? 0), rotateAbout((pose.tail ?? 0) * flip, rig.tail)));
  const back = mul(torso, translate(0, -Math.round((pose.wing ?? 0) * 0.6)));

  const hand = apply(armMain, rig.handMain);
  const handO = apply(armOff, rig.handOff);
  const wAngle = pose.w !== undefined ? pose.w * flip : restAngle(view, rp.weapon, rp.long) + rotM;
  const snap = (p: P2, deg: number): P2 => (deg % 360 === 0 ? [Math.round(p[0]), Math.round(p[1])] : p);
  const weapon = mul(translate(...snap(hand, wAngle)), rotateAbout(wAngle, [0, 0]));
  const offAngle = Math.max(-40, Math.min(40, rotO));
  const offhand = mul(translate(...snap(handO, offAngle)), rotateAbout(offAngle, [0, 0]));

  const mats: Record<Seg, Mat> = {
    torso, head, headBack: head, torsoBack: back, armMain, armOff, legMain, legOff, tail, weapon, offhand,
  };

  const buf: Buf = { val: new Uint8Array(S * S), slot: new Uint8Array(S * S), seg: new Uint8Array(S * S), z: new Float32Array(S * S).fill(-1) };
  SLOTS.forEach((slot, si) => {
    const part = rp.bySlot[slot];
    if (!part) return;
    part.layers.forEach((l, li) => {
      if (l.view !== view) return;
      const z = rig.z[l.seg] + ((SLOT_Z[slot] ?? 0) + l.dz) * 0.05 + li * 1e-5 + si * 1e-6;
      placeLayer(buf, l, mats[l.seg] ?? ID, z, si + 1);
    });
  });
  const tipD = (wAngle * Math.PI) / 180;
  return { buf, hand, tip: [hand[0] + Math.sin(tipD) * 13, hand[1] - Math.cos(tipD) * 13] };
}

// ─── 색 ────────────────────────────────────────────────────────────────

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

function colorOf(r: Recipe, rp: ResolvedParts, ch: Channel, slot: Slot | undefined): string {
  switch (ch) {
    case 'skin':
      return r.colors.skin;
    case 'hair':
      return r.colors.hair;
    case 'eye':
      return r.colors.eye;
    case 'lip':
      return mix(r.colors.skin, '#8a2f3c', 0.65);
    case 'blush':
      return mix(r.colors.skin, '#f08ca0', 0.55);
    case 'p':
    case 'q':
    case 'a': {
      const part = slot ? rp.bySlot[slot] : undefined;
      return (slot && r.colors.slots?.[slot]?.[ch]) || part?.colors?.[ch] || DEFAULT_PQA[ch];
    }
    default:
      return FIXED[ch] ?? '#ff00ff';
  }
}

const TONE_KEY: Record<number, keyof Ramp> = { 1: 'dark', 2: 'shade', 3: 'base', 4: 'light' };

// ─── 효과 ──────────────────────────────────────────────────────────────

function drawFx(out: Uint8Array, pal: PaletteBuilder, fx: Fx, view: View, f: Frame, hasWeapon: boolean): void {
  const set = (x: number, y: number, hex: string) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi >= 0 && yi >= 0 && xi < S && yi < S) out[yi * S + xi] = pal.idx(snapColor(hex));
  };
  const flip = view === 'up';
  const arc = (cx: number, cy: number, from: number, to: number, r: number) => {
    for (let a = from; a <= to; a += 5) set(cx + Math.cos((a * Math.PI) / 180) * r - 0.5, cy + Math.sin((a * Math.PI) / 180) * r - 0.5, '#ffffff');
  };
  const star = (x: number, y: number, c: string, big = false) => {
    set(x, y, '#ffffff');
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) set(x + dx, y + dy, c);
    if (big) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) set(x + dx, y + dy, c);
  };
  const [hx, hy] = f.hand;
  const [tx, ty] = hasWeapon ? f.tip : [hx, hy - 6];
  switch (fx) {
    case 'swoosh':
      if (view === 'side') arc(14, 22, 160, 320, 10);
      else if (flip) arc(10, 22, 160, 320, 10);
      else arc(21.5, 22, -140, 20, 10);
      return;
    case 'stab': {
      const ddx = tx - hx;
      const ddy = ty - hy;
      const len = Math.hypot(ddx, ddy) || 1;
      for (const t of [2, 3, 5]) set(tx + (ddx / len) * t, ty + (ddy / len) * t, '#ffffff');
      return;
    }
    case 'arrow': {
      const y = Math.round(hy) - 1;
      if (view === 'side') {
        for (let x = Math.round(hx) - 12; x <= Math.round(hx) - 3; x++) set(x, y, FIXED.wood!);
        set(Math.round(hx) - 13, y, FIXED.metal!);
        set(Math.round(hx) - 2, y - 1, '#ffffff');
        set(Math.round(hx) - 2, y + 1, '#ffffff');
      } else {
        for (let yy = y + 2; yy <= y + 6; yy++) set(hx, yy, FIXED.wood!);
        set(hx, y + 7, FIXED.metal!);
      }
      return;
    }
    case 'spark':
      star(tx, ty - 1, '#f2d45c');
      return;
    case 'spark2':
      star(tx + 2, ty - 3, '#86bce8', true);
      star(tx - 3, ty, '#f2d45c');
      return;
    case 'hit':
      if (view === 'side') star(6, 9, '#f2d45c', true);
      else star(flip ? 7 : 25, 6, '#f2d45c', true);
      return;
    case 'dust':
      for (const [x, y] of [[9, 30], [10, 29], [22, 30], [21, 29]] as const) set(x, y, '#d8d2c4');
      return;
    case 'heart': {
      const hx0 = view === 'side' ? 20 : 23;
      for (const [x, y] of [[0, 0], [1, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]] as const) set(hx0 + x, 1 + y, '#e0566e');
      set(hx0, 0 + 0, '#f4a0b0');
      return;
    }
    case 'tear':
      if (view !== 'up') {
        const x = view === 'side' ? 9 : 12;
        set(x, 14, '#86bce8');
        set(x, 15, '#86bce8');
      }
      return;
    case 'anger':
      for (const [x, y] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]] as const) set(24 + x, 2 + y, '#e04040');
      return;
  }
}

// ─── 결과 ──────────────────────────────────────────────────────────────

export interface DollSheet {
  palette: (string | null)[];
  /** `${동작}_${방향}` → 32x32 프레임들 */
  anims: Record<string, Uint8Array[]>;
  ms: Record<string, number>;
  /** 프레임마다의 길이 (ms): 자세를 잠시 멈추는 프레임은 길다 */
  durations: Record<string, number[]>;
  loop: Record<string, boolean>;
}

const ARMS = new Set([SEG_IDX.armMain, SEG_IDX.armOff]);

function finishFrame(r: Recipe, rp: ResolvedParts, pal: PaletteBuilder, view: View, pose: Pose): Uint8Array {
  const f = drawPose(rp, view, pose);
  let { val, slot, seg, z } = f.buf;
  // 부위 경계: 팔 아래에 깔린 몸통·다리 칸을 어둡게 해 팔이 묻히지 않게
  const dark = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    if (!val[i] || ARMS.has(seg[i]!)) continue;
    const x = i % S;
    const nb = [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S];
    if (nb.some((n) => n >= 0 && n < S * S && ARMS.has(seg[n]!) && z[n]! > z[i]!)) dark[i] = 1;
  }
  if (pose.lie) {
    // 시계 방향으로 90° 돌려 눕히고 바닥에 붙인다
    const rot = <T extends Uint8Array | Float32Array>(a: T): T => {
      const o = new (a.constructor as new (n: number) => T)(S * S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) o[y * S + x] = a[(S - 1 - x) * S + y]!;
      return o;
    };
    val = rot(val);
    slot = rot(slot);
    seg = rot(seg);
    const d2 = rot(dark);
    let maxY = 0;
    for (let i = 0; i < S * S; i++) if (val[i]) maxY = Math.max(maxY, Math.floor(i / S));
    const sh = Math.max(0, 30 - maxY);
    const shift = <T extends Uint8Array>(a: T): T => {
      const o = new (a.constructor as new (n: number) => T)(S * S);
      for (let i = 0; i < S * S - sh * S; i++) o[i + sh * S] = a[i]!;
      return o;
    };
    val = shift(val);
    slot = shift(slot);
    seg = shift(seg);
    dark.set(shift(d2));
  }
  if (pose.blink && view !== 'up') {
    // 눈 깜빡임: 눈 자리의 도트를 피부로 덮고 맨 아래 줄만 어두운 선으로
    const eyeSlot = SLOTS.indexOf('eyes') + 1;
    const skin = 1 + CHANNELS.indexOf('skin') * 5 + 3;
    const lid = 1 + CHANNELS.indexOf('eye') * 5 + 1;
    const next = new Uint8Array(val);
    for (let i = 0; i < S * S; i++) {
      if (slot[i] !== eyeSlot || !val[i]) continue;
      next[i] = i + S < S * S && slot[i + S] === eyeSlot && val[i + S] ? skin : lid;
    }
    val = next;
  }
  const far = view === 'side' ? new Set([SEG_IDX.armOff, SEG_IDX.legOff]) : new Set<number>();
  const out = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const v = val[i]!;
    if (!v) continue;
    const { ch, tone } = decode(v);
    let t: number = tone || 3;
    if (far.has(seg[i]!)) t = Math.max(1, t - 1);
    if (dark[i]) t = t <= 2 ? 1 : 2;
    const sl = slot[i] ? SLOTS[slot[i]! - 1] : undefined;
    let hex = paletteRamp(colorOf(r, rp, ch, sl))[TONE_KEY[t]!];
    if (pose.flash) hex = snapColor(mix(hex, '#ffffff', 0.65));
    out[i] = pal.idx(hex);
  }
  // 외곽선: 검정 또는 선택적 외곽선 (빛 받는 왼쪽 위는 옆 색의 어두운 색, 그늘 쪽은 검정에 가깝게)
  const ink = snapColor(OUTLINE);
  const o = pal.idx(ink);
  const selective = outlineStyle() === 'selective';
  const add: [number, number][] = [];
  for (let i = 0; i < S * S; i++) {
    if (out[i]) continue;
    const x = i % S;
    // 이웃: 왼쪽, 오른쪽, 위, 아래
    const L = x > 0 ? out[i - 1]! : 0;
    const R = x < S - 1 ? out[i + 1]! : 0;
    const U = i >= S ? out[i - S]! : 0;
    const D = i < S * S - S ? out[i + S]! : 0;
    if (![L, R, U, D].some((v) => v && v !== o)) continue;
    if (!selective) {
      add.push([i, o]);
      continue;
    }
    // 그림의 아래·오른쪽 바깥 = 그늘 쪽
    const shadow = (U && U !== o) || (L && L !== o);
    const nb = [D, R, U, L].find((v) => v && v !== o)!;
    const r2 = paletteRamp(pal.colors[nb]!);
    add.push([i, pal.idx(shadow ? snapColor(mix(r2.dark, OUTLINE, 0.75)) : r2.dark)]);
  }
  for (const [i, c] of add) out[i] = c;
  if (pose.fx) drawFx(out, pal, pose.fx, view, f, Boolean(rp.bySlot.weapon));
  return out;
}

function mirror(px: Uint8Array): Uint8Array {
  const out = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = px[y * S + (S - 1 - x)]!;
  return out;
}

/** 무기 종류에 맞는 공격 동작 */
export function attackAnim(kind: WeaponKind): keyof typeof DOLL_ANIMS {
  switch (kind) {
    case 'thrust':
      return 'attack_thrust';
    case 'bow':
      return 'attack_bow';
    case 'cast':
      return 'attack_cast';
    case 'tool':
      return 'work';
    default:
      return 'attack_slash';
  }
}

/** 조합 하나로 모든 동작 x 4방향 프레임을 만든다 */
export function buildDoll(r: Recipe, only?: DollAnim[]): DollSheet {
  const held = resolveParts(r);
  const pal = new PaletteBuilder();
  const sheet: DollSheet = { palette: pal.colors, anims: {}, ms: {}, durations: {}, loop: {} };
  const names = (only ?? (Object.keys(DOLL_ANIMS) as DollAnim[])).filter((n) => n !== 'attack' && n !== 'action') as (keyof typeof DOLL_ANIMS)[];
  const want = new Set(names);
  if (!only || only.includes('attack') || only.includes('action')) want.add(attackAnim(held.weapon));
  for (const name of want) {
    const def: AnimDef = DOLL_ANIMS[name];
    const rp = def.emptyHands ? emptyHanded(held) : held;
    const down = def.front.map((p) => finishFrame(r, rp, pal, 'down', p));
    const up = def.front.map((p) => finishFrame(r, rp, pal, 'up', p));
    const left = def.side.map((p) => finishFrame(r, rp, pal, 'side', p));
    sheet.anims[`${name}_down`] = down;
    sheet.anims[`${name}_up`] = up;
    sheet.anims[`${name}_left`] = left;
    sheet.anims[`${name}_right`] = left.map(mirror);
    sheet.ms[name] = def.ms;
    sheet.durations[name] = def.front.map((p) => Math.round(def.ms * (p.hold ?? 1)));
    sheet.loop[name] = def.loop;
  }
  // 무기에 맞는 공격을 attack·action 이름으로도 (게임은 action을 쓴다)
  const atk = attackAnim(held.weapon);
  if (want.has(atk)) {
    for (const alias of ['attack', 'action']) {
      if (only && !only.includes(alias as DollAnim)) continue;
      for (const d of ['down', 'up', 'left', 'right']) sheet.anims[`${alias}_${d}`] = sheet.anims[`${atk}_${d}`]!;
      sheet.ms[alias] = sheet.ms[atk]!;
      sheet.durations[alias] = sheet.durations[atk]!;
      sheet.loop[alias] = true;
    }
  }
  return sheet;
}

/** 미리보기용: 한 프레임만 */
export function dollFrame(r: Recipe, anim: keyof typeof DOLL_ANIMS, dir: 'down' | 'up' | 'left' | 'right', frame = 0): { palette: (string | null)[]; px: Uint8Array } {
  const pal = new PaletteBuilder();
  const def: AnimDef = DOLL_ANIMS[anim];
  const rp = def.emptyHands ? emptyHanded(resolveParts(r)) : resolveParts(r);
  const poses = dir === 'left' || dir === 'right' ? def.side : def.front;
  const pose = poses[frame % poses.length]!;
  const px = finishFrame(r, rp, pal, dir === 'down' ? 'down' : dir === 'up' ? 'up' : 'side', pose);
  return { palette: pal.colors, px: dir === 'right' ? mirror(px) : px };
}

export { CHANNELS };
