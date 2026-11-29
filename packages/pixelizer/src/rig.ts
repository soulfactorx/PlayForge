/**
 * 파츠 리깅: 원본을 도트화한 그림을 관절 위치로 부위(머리·몸통·팔·다리)로 나누고,
 * 틀 캐릭터와 같은 동작(대기·걷기·행동 x 4방향)으로 움직인다.
 *
 * 정면 그림 한 장만으로 만들기 때문에 뒷모습은 얼굴을 머리색으로 덮어서,
 * 옆모습은 몸을 좁히고 머리를 앞쪽으로 돌려서 흉내 낸다.
 */
import { hexToRgb, toLab } from './color.js';
import { addOutline, type PixelImage } from './pixelize.js';

export type Pt = [number, number];

/** 관절 위치 (도트 그림 좌표). L/R은 보는 사람 기준 화면 왼쪽/오른쪽 */
export interface Keypoints {
  head: Pt;
  neck: Pt;
  shoulderL: Pt;
  shoulderR: Pt;
  handL: Pt;
  handR: Pt;
  hip: Pt;
  footL: Pt;
  footR: Pt;
}

export const KEYPOINT_LABELS: Record<keyof Keypoints, string> = {
  head: '머리 중심', neck: '목', shoulderL: '어깨(왼쪽)', shoulderR: '어깨(오른쪽)',
  handL: '손(왼쪽)', handR: '손(오른쪽)', hip: '엉덩이', footL: '발(왼쪽)', footR: '발(오른쪽)',
};

export const enum Part {
  None = 0,
  Head = 1,
  Torso = 2,
  ArmL = 3,
  ArmR = 4,
  LegL = 5,
  LegR = 6,
}

function isSkinHex(hex: string | null): boolean {
  if (!hex) return false;
  const [L, a, b] = toLab(hexToRgb(hex));
  return L > 0.55 && L < 0.96 && a > 0.012 && a < 0.12 && b > 0.02 && b < 0.13 && b > a * 0.45;
}

function lightness(hex: string | null): number {
  return hex ? toLab(hexToRgb(hex))[0] : 1;
}

/** 외곽선 색: 그림 가장자리에 가장 많이 쓰인 어두운 색 */
function outlineIndex(img: PixelImage): number {
  let best = 0;
  let bl = Infinity;
  img.palette.forEach((h, i) => {
    if (i === 0 || !h) return;
    const l = lightness(h);
    if (l < bl) {
      bl = l;
      best = i;
    }
  });
  return best;
}

// ─── 관절 자동 추정 ────────────────────────────────────────────────────

/** 실루엣과 피부색으로 관절 위치를 대략 잡는다 (정면 전신 그림 가정) */
export function estimateKeypoints(img: PixelImage): Keypoints {
  const { width: w, height: h, pixels } = img;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && pixels[y * w + x] !== 0;
  let x0 = w;
  let x1 = -1;
  let y0 = h;
  let y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (x1 < 0) {
    const c = w / 2;
    return { head: [c, h * 0.3], neck: [c, h * 0.5], shoulderL: [c - 3, h * 0.55], shoulderR: [c + 3, h * 0.55], handL: [c - 4, h * 0.7], handR: [c + 4, h * 0.7], hip: [c, h * 0.75], footL: [c - 2, h - 1], footR: [c + 2, h - 1] };
  }
  const H = y1 - y0 + 1;
  const skin = new Set(img.palette.map((p, i) => (isSkinHex(p) ? i : -1)).filter((i) => i > 0));
  // 얼굴: 위쪽 60%의 피부색 픽셀
  let fx = 0;
  let fy = 0;
  let fn = 0;
  let chin = -1;
  for (let y = y0; y < y0 + H * 0.6; y++) for (let x = x0; x <= x1; x++) {
    if (skin.has(pixels[y * w + x]!)) {
      fx += x;
      fy += y;
      fn++;
      chin = Math.max(chin, y);
    }
  }
  const cx = fn ? fx / fn : (x0 + x1) / 2;
  const headY = fn ? fy / fn : y0 + H * 0.22;
  const neckY = chin >= 0 ? chin + 1 : y0 + H * 0.42;
  // 발: 맨 아래 줄의 덩어리
  const bottom: number[] = [];
  for (let x = x0; x <= x1; x++) if (solid(x, y1) || solid(x, y1 - 1)) bottom.push(x);
  const segs: number[][] = [];
  for (const x of bottom) {
    const last = segs[segs.length - 1];
    if (last && x - last[last.length - 1]! <= 1) last.push(x);
    else segs.push([x]);
  }
  segs.sort((a, b) => b.length - a.length);
  const mid = (s: number[]) => (s[0]! + s[s.length - 1]!) / 2;
  let footL: Pt;
  let footR: Pt;
  if (segs.length >= 2) {
    const [a, b] = [mid(segs[0]!), mid(segs[1]!)].sort((p, q) => p - q) as [number, number];
    footL = [a, y1 - 1];
    footR = [b, y1 - 1];
  } else {
    const span = segs[0] ? segs[0][segs[0].length - 1]! - segs[0][0]! : 4;
    footL = [cx - Math.max(1.5, span / 4), y1 - 1];
    footR = [cx + Math.max(1.5, span / 4), y1 - 1];
  }
  const hipY = neckY + (y1 - neckY) * 0.55;
  // 어깨: 목 바로 아래 줄의 양 끝
  const rowEnds = (y: number): [number, number] => {
    const yy = Math.round(y);
    let l = -1;
    let r = -1;
    for (let x = x0; x <= x1; x++) if (solid(x, yy)) {
      if (l < 0) l = x;
      r = x;
    }
    return l < 0 ? [cx - 3, cx + 3] : [l, r];
  };
  const [sl, sr] = rowEnds(neckY + 2);
  const shoulderY = neckY + 1.5;
  const half = Math.max(2, Math.min((sr - sl) / 2 - 1, (x1 - x0) * 0.22));
  const handY = neckY + (hipY - neckY) * 0.85;
  const [hl, hr] = rowEnds(handY);
  return {
    head: [cx, headY],
    neck: [cx, neckY],
    shoulderL: [cx - half, shoulderY],
    shoulderR: [cx + half, shoulderY],
    handL: [Math.min(hl + 1, cx - half), handY],
    handR: [Math.max(hr - 1, cx + half), handY],
    hip: [cx, hipY],
    footL,
    footR,
  };
}

// ─── 부위 나누기 ───────────────────────────────────────────────────────

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** 각 픽셀을 가장 가까운 뼈의 부위로 나눈다 */
export function segmentParts(img: PixelImage, kp: Keypoints): Uint8Array {
  const { width: w, height: h, pixels } = img;
  const labels = new Uint8Array(w * h);
  const headR = Math.max(2, Math.hypot(kp.head[0] - kp.neck[0], kp.head[1] - kp.neck[1]) * 1.15);
  const torsoHalf = Math.max(1.5, Math.abs(kp.shoulderR[0] - kp.shoulderL[0]) / 2);
  const hipL: Pt = [kp.hip[0] - Math.max(1, torsoHalf * 0.5), kp.hip[1]];
  const hipR: Pt = [kp.hip[0] + Math.max(1, torsoHalf * 0.5), kp.hip[1]];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!pixels[y * w + x]) continue;
      const p: Pt = [x + 0.5, y + 0.5];
      // 목 위의 머리 둘레는 머리 (모자·머리카락 포함). 머리에서 옆으로 먼 것(날개 등)은 아래에서 판단
      const nearHead = Math.abs(p[0] - kp.head[0]) <= headR * 1.25;
      if ((p[1] < kp.neck[1] && nearHead) || Math.hypot(p[0] - kp.head[0], p[1] - kp.head[1]) <= headR * 0.8) {
        labels[y * w + x] = Part.Head;
        continue;
      }
      const cand: [Part, number][] = [
        [Part.Torso, segDist(p, kp.neck, kp.hip) - torsoHalf],
        [Part.ArmL, segDist(p, kp.shoulderL, kp.handL) - 1],
        [Part.ArmR, segDist(p, kp.shoulderR, kp.handR) - 1],
      ];
      if (p[1] > kp.hip[1] - 1) {
        cand.push([Part.LegL, segDist(p, hipL, kp.footL) - 1.4], [Part.LegR, segDist(p, hipR, kp.footR) - 1.4]);
      }
      // 손 근처(쥔 물건)는 팔에 붙인다
      const nearHand = (hand: Pt) => Math.hypot(p[0] - hand[0], p[1] - hand[1]) <= 2.5;
      cand.sort((a, b) => a[1] - b[1]);
      let part = cand[0]![0];
      // 어느 뼈에서도 먼 부분(날개·망토·넓은 치마·긴 지팡이)은 몸통에 붙여 몸과 함께 움직인다
      if (cand[0]![1] > 1.6 && !nearHand(kp.handL) && !nearHand(kp.handR)) part = Part.Torso;
      labels[y * w + x] = part;
    }
  }
  return labels;
}

// ─── 움직이기 ──────────────────────────────────────────────────────────

interface Move {
  dx?: number;
  dy?: number;
  /** 회전 (도, 화면 기준) 중심 */
  rot?: { a: number; c: Pt };
}

type Pose = Partial<Record<'head' | 'torso' | 'armL' | 'armR' | 'legL' | 'legR', Move>>;

const PART_KEY: Record<number, keyof Pose> = {
  [Part.Head]: 'head', [Part.Torso]: 'torso', [Part.None]: 'torso',
  [Part.ArmL]: 'armL', [Part.ArmR]: 'armR', [Part.LegL]: 'legL', [Part.LegR]: 'legR',
};

/** 부위별 이동·회전을 적용해 새 프레임을 만든다. squash: 옆모습용 가로 압축 */
function compose(
  img: PixelImage, labels: Uint8Array, pose: Pose, order: Part[], outline: number,
  squash?: { cx: number; body: number; head: number; headShift: number },
  recolorHead?: Map<number, number>,
): Uint8Array {
  const { width: w, height: h, pixels } = img;
  const out = new Uint8Array(w * h);
  for (const part of order) {
    const mv = pose[PART_KEY[part]!] ?? {};
    const color = (i: number) => {
      const c = pixels[i]!;
      return recolorHead?.has(i) ? recolorHead.get(i)! : c;
    };
    const place = (x: number, y: number, c: number) => {
      let xx = x;
      if (squash) {
        const k = part === Part.Head ? squash.head : squash.body;
        xx = squash.cx + (x - squash.cx) * k + (part === Part.Head ? squash.headShift : 0);
      }
      const X = Math.round(xx + (mv.dx ?? 0));
      const Y = Math.round(y + (mv.dy ?? 0));
      if (X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = c;
    };
    if (mv.rot) {
      // 회전은 역방향 표본 추출 (구멍이 생기지 않게)
      const { a, c } = mv.rot;
      const r = (a * Math.PI) / 180;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      for (let Y = 0; Y < h; Y++) {
        for (let X = 0; X < w; X++) {
          const px = X + 0.5 - c[0];
          const py = Y + 0.5 - c[1];
          const sx = Math.floor(c[0] + px * cos + py * sin);
          const sy = Math.floor(c[1] - px * sin + py * cos);
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const i = sy * w + sx;
          if (labels[i] === part && pixels[i]) place(X, Y, color(i));
        }
      }
      continue;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (labels[i] === part && pixels[i]) place(x, y, color(i));
    }
  }
  // 부위가 움직이며 생긴 틈에 외곽선 다시
  const tmp: PixelImage = { ...img, pixels: out };
  addOutline(tmp, outline);
  return out;
}

/** 뒷모습: 머리 부위의 얼굴(피부와 그 안의 눈·입)을 머리색으로 덮는다 */
function backHeadColors(img: PixelImage, labels: Uint8Array, outline: number): Map<number, number> {
  const { width: w, pixels } = img;
  const skin = new Set(img.palette.map((p, i) => (isSkinHex(p) ? i : -1)).filter((i) => i > 0));
  const count = new Map<number, number>();
  const headIdx: number[] = [];
  const nearFace: number[] = [];
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;
    // 얼굴 범위 판단은 머리 부위 + 턱 바로 아래(몸통으로 나뉜 턱선)까지
    nearFace.push(i);
    if (labels[i] !== Part.Head) continue;
    headIdx.push(i);
    const c = pixels[i]!;
    if (!skin.has(c) && c !== outline) count.set(c, (count.get(c) ?? 0) + 1);
  }
  const hair = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  const map = new Map<number, number>();
  if (hair === undefined) return map;
  // 줄마다 피부가 처음~마지막으로 나오는 구간(눈·입·얼굴 안쪽 선 포함)을 머리색으로 덮는다
  const rows = new Map<number, [number, number]>();
  for (const i of headIdx) {
    if (!skin.has(pixels[i]!)) continue;
    const x = i % w;
    const y = (i - x) / w;
    const r = rows.get(y);
    rows.set(y, r ? [Math.min(r[0], x), Math.max(r[1], x)] : [x, x]);
  }
  // 얼굴 둘레 선(피부 바로 바깥 1칸)과 턱선까지 덮는다
  const ys = [...rows.keys()];
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanAt = (y: number) => rows.get(Math.min(maxY, Math.max(minY, y)));
  for (const i of nearFace) {
    const x = i % w;
    const y = (i - x) / w;
    const r = y >= minY - 1 && y <= maxY + 2 ? spanAt(y) : undefined;
    if ((r && x >= r[0] - 1 && x <= r[1] + 1) || (labels[i] === Part.Head && skin.has(pixels[i]!))) map.set(i, hair);
  }
  return map;
}

export type RigAnims = Record<string, Uint8Array[]>;

/**
 * 방향별 그림이 따로 있을 때 (AI가 그린 4방향 시트): 앞은 앞 그림, 뒤는 뒤 그림, 옆은 옆 그림을 각자 관절로 움직인다.
 * 오른쪽은 왼쪽을 좌우 반전 (생성 그림끼리 미세하게 다른 것보다 일관성이 낫다)
 */
export function rigFromViews(
  views: { down: PixelImage; up: PixelImage; left: PixelImage },
  kps: { down: Keypoints; up: Keypoints; left: Keypoints },
): RigAnims {
  const down = rigAnimations(views.down, kps.down);
  const up = rigAnimations(views.up, kps.up, { backIsReal: true });
  const left = rigAnimations(views.left, kps.left, { sideIsReal: true });
  const out: RigAnims = {};
  for (const name of ['idle', 'walk', 'action']) {
    out[`${name}_down`] = down[`${name}_down`]!;
    out[`${name}_up`] = up[`${name}_up`]!;
    out[`${name}_left`] = left[`${name}_left`]!;
    out[`${name}_right`] = left[`${name}_right`]!;
  }
  return out;
}

/** 리깅한 그림으로 대기·걷기·행동 x 앞·뒤·왼쪽·오른쪽 프레임을 만든다 */
export function rigAnimations(
  img: PixelImage, kp: Keypoints, opts: { backIsReal?: boolean; sideIsReal?: boolean } = {},
): RigAnims {
  const labels = segmentParts(img, kp);
  const outline = outlineIndex(img);
  // 진짜 뒷모습 그림이면 얼굴 덮기를 하지 않는다
  const back = opts.backIsReal ? undefined : backHeadColors(img, labels, outline);
  const body = (dy: number): Pose => ({ head: { dy }, torso: { dy }, armL: { dy }, armR: { dy } });
  const front: Part[] = [Part.LegL, Part.LegR, Part.Torso, Part.None, Part.Head, Part.ArmL, Part.ArmR];
  const backOrder: Part[] = [Part.ArmL, Part.ArmR, Part.LegL, Part.LegR, Part.Torso, Part.None, Part.Head];
  const sideOrder: Part[] = [Part.ArmL, Part.LegL, Part.LegR, Part.Torso, Part.None, Part.Head, Part.ArmR];

  const idle: Pose[] = [{}, body(1)];
  const walk: Pose[] = [
    { armL: { dy: 1 }, armR: { dy: -1 } },
    { ...body(-1), legL: { dy: -1 } },
    { armL: { dy: -1 }, armR: { dy: 1 } },
    { ...body(-1), legR: { dy: -1 } },
  ];
  const swing = (a: number): Pose => ({ armR: { rot: { a, c: kp.shoulderR } } });
  const action: Pose[] = [swing(-150), { ...swing(-50), ...body(1) }, swing(-20)];

  // 옆모습: 보폭은 다리를 앞뒤로, 팔은 반대로
  const sideWalk: Pose[] = [
    { legL: { dx: -1 }, legR: { dx: 1 }, armL: { dx: 1 }, armR: { dx: -1 } },
    { ...body(-1) },
    { legL: { dx: 1 }, legR: { dx: -1 }, armL: { dx: -1 }, armR: { dx: 1 } },
    { ...body(-1) },
  ];
  const sideSwing = (a: number): Pose => ({ armR: { rot: { a, c: kp.shoulderR } } });
  const sideAction: Pose[] = [sideSwing(150), { ...sideSwing(50), ...body(1) }, sideSwing(20)];
  // 진짜 옆모습 그림이면 좁히지 않는다
  const squash = opts.sideIsReal ? undefined : { cx: kp.neck[0], body: 0.78, head: 0.92, headShift: -1 };

  const anims: RigAnims = {};
  const sets: [string, Pose[], Pose[]][] = [['idle', idle, idle], ['walk', walk, sideWalk], ['action', action, sideAction]];
  for (const [name, fr, side] of sets) {
    anims[`${name}_down`] = fr.map((p) => compose(img, labels, p, front, outline));
    anims[`${name}_up`] = fr.map((p) => compose(img, labels, p, backOrder, outline, undefined, back));
    const left = side.map((p) => compose(img, labels, p, sideOrder, outline, squash));
    anims[`${name}_left`] = left;
    anims[`${name}_right`] = left.map((f) => mirror(f, img.width, img.height));
  }
  return anims;
}

function mirror(f: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(f.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = f[y * w + (w - 1 - x)]!;
  return out;
}
