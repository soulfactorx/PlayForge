/**
 * 밤낮 조명 (도트 방식). 부드러운 그라데이션 대신 몇 단계 고리로 떨어지고, 단계 사이만 점묘로 섞는다.
 * 빛을 그림 위에 노란 원으로 얹지 않고, 어두운 색을 곱한 바탕에서 등불 둘레만 덜 어둡게 한다.
 */
import { hexToRgb } from './color.js';

type RGB = [number, number, number];

/** 시각(0~24)별 곱하는 색. 흰색이면 원래 색 그대로 */
const SKY: [number, RGB][] = (
  [[0, '#6872b8'], [4.5, '#7078ba'], [6, '#c89ab0'], [7.5, '#ffecd2'], [9, '#ffffff'], [16.5, '#ffffff'], [18, '#ffd2a0'], [19.2, '#c88a94'], [20.5, '#7c78b6'], [24, '#6872b8']] as [number, string][]
).map(([h, c]) => [h, hexToRgb(c) as RGB]);

/** 그 시각의 하늘빛 (한 번에 1/24씩 끊어 바뀐다) */
export function ambientAt(hour: number): RGB {
  const h = (((hour % 24) + 24) % 24);
  for (let i = 1; i < SKY.length; i++) {
    const [h1, c1] = SKY[i]!;
    if (h > h1) continue;
    const [h0, c0] = SKY[i - 1]!;
    const t = Math.round(((h - h0) / (h1 - h0)) * 8) / 8;
    return [0, 1, 2].map((k) => Math.round(c0[k]! + (c1[k]! - c0[k]!) * t)) as RGB;
  }
  return SKY[0]![1];
}

export interface Light {
  /** 도트 좌표 */
  x: number;
  y: number;
  /** 도트 반지름 */
  r: number;
  color?: RGB;
}

const WARM: RGB = [255, 226, 168];
/** 고리마다 등불 색을 섞는 비율 (안쪽부터) */
const RINGS = [1, 0.72, 0.42, 0.18];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** 곱할 색을 칸마다 채운다 (w x h, RGBA). ox·oy: 월드에 붙은 점묘 무늬의 시작점 */
export function paintLight(out: Uint32Array, w: number, h: number, ambient: RGB, lights: Light[], ox = 0, oy = 0): void {
  const pack = (c: RGB) => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  out.fill(pack(ambient));
  if (!lights.length) return;
  const level = new Uint8Array(w * h); // 0 = 하늘빛, 1.. = 바깥 고리부터
  const tint = new Map<number, number[]>();
  const colors: RGB[] = [];
  const which = new Uint8Array(w * h);
  for (const l of lights) {
    const c = l.color ?? WARM;
    let ci = colors.findIndex((q) => q[0] === c[0] && q[1] === c[1] && q[2] === c[2]);
    if (ci < 0) ci = colors.push(c) - 1;
    const x0 = Math.max(0, Math.floor(l.x - l.r));
    const x1 = Math.min(w - 1, Math.ceil(l.x + l.r));
    const y0 = Math.max(0, Math.floor(l.y - l.r));
    const y1 = Math.min(h - 1, Math.ceil(l.y + l.r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - l.x, (y + 0.5 - l.y) * 1.25) / l.r;
      if (d >= 1) continue;
      const v = (1 - d) * RINGS.length;
      const k = Math.floor(v);
      const f = v - k;
      // 고리 사이 좁은 띠에만 점묘 (월드에 붙어 카메라와 함께 움직인다)
      const lv = Math.min(RINGS.length, k + (f > 0.7 && (f - 0.7) / 0.3 > BAYER[(((y + oy) & 3) << 2) | ((x + ox) & 3)]! ? 1 : 0));
      const i = y * w + x;
      if (lv > level[i]!) {
        level[i] = lv;
        which[i] = ci;
      }
    }
  }
  colors.forEach((c, ci) => tint.set(ci, RINGS.map((_, i) => {
    const t = RINGS[RINGS.length - 1 - i]!;
    return pack(ambient.map((a, k) => Math.round(a + (Math.max(a, c[k]!) - a) * t)) as RGB);
  })));
  for (let i = 0; i < level.length; i++) if (level[i]) out[i] = tint.get(which[i]!)![level[i]! - 1]!;
}
