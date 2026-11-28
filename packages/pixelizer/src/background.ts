import { dist2, toLab, type Lab, type RGB } from './color.js';
import type { RGBAImage } from './image.js';

/**
 * 배경 제거: 가장자리에서 가장 흔한 색을 배경으로 보고, 가장자리부터 그 색과 비슷한 픽셀을 지워 나간다.
 * 이미 투명한 픽셀은 배경. 반환: 1 = 남길 부분(전경), 0 = 배경
 *
 * @param tolerance 0~1. 클수록 배경으로 보는 색 범위가 넓다 (기본 0.12)
 */
export function removeBackground(img: RGBAImage, tolerance = 0.12, holes = true): Uint8Array {
  const { width: w, height: h, data } = img;
  const mask = new Uint8Array(w * h).fill(1);
  const alpha = (p: number) => data[p * 4 + 3]!;
  const rgb = (p: number): RGB => [data[p * 4]!, data[p * 4 + 1]!, data[p * 4 + 2]!];

  // 가장자리 색을 거칠게 묶어 가장 많은 묶음의 평균을 배경색으로
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  for (const p of border) {
    if (alpha(p) < 128) continue;
    const [r, g, b] = rgb(p);
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++;
    e.r += r;
    e.g += g;
    e.b += b;
    buckets.set(k, e);
  }
  const top = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
  const bg: Lab | null = top ? toLab([top.r / top.n, top.g / top.n, top.b / top.n]) : null;
  const tol2 = (tolerance * 0.6) ** 2;
  const isBg = (p: number) => alpha(p) < 128 || (bg !== null && dist2(toLab(rgb(p)), bg) <= tol2);

  const queue: number[] = [];
  for (const p of border) {
    if (mask[p] && isBg(p)) {
      mask[p] = 0;
      queue.push(p);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const p = queue[q]!;
    const x = p % w;
    const y = (p - x) / w;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const n of nb) {
      if (n >= 0 && mask[n] && isBg(n)) {
        mask[n] = 0;
        queue.push(n);
      }
    }
  }
  // 원래 투명한 부분은 가장자리와 이어지지 않아도 배경
  for (let p = 0; p < w * h; p++) if (alpha(p) < 128) mask[p] = 0;

  // 외곽선에 둘러싸인 배경 (팔과 몸 사이 등): 배경색과 거의 같은 덩어리가 충분히 크면 지운다.
  // 눈의 하이라이트처럼 작은 덩어리는 남긴다.
  if (holes && bg) {
    const strict2 = (tolerance * 0.4) ** 2;
    const minArea = Math.max(4, Math.round(w * h * 0.002));
    const seen = new Uint8Array(w * h);
    for (let start = 0; start < w * h; start++) {
      if (!mask[start] || seen[start] || dist2(toLab(rgb(start)), bg) > strict2) continue;
      const comp = [start];
      seen[start] = 1;
      for (let q = 0; q < comp.length; q++) {
        const p = comp[q]!;
        const x = p % w;
        const y = (p - x) / w;
        for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
          if (n >= 0 && mask[n] && !seen[n] && dist2(toLab(rgb(n)), bg) <= strict2) {
            seen[n] = 1;
            comp.push(n);
          }
        }
      }
      if (comp.length >= minArea) for (const p of comp) mask[p] = 0;
    }
  }
  return mask;
}

/** 전경이 차지하는 사각형 (없으면 null) */
export function bounds(mask: Uint8Array, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
