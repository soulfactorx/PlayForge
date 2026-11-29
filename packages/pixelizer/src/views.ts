/**
 * AI가 그린 '캐릭터 4방향 시트'(한 장에 앞·왼쪽·뒤·오른쪽이 가로로 나란히)를 방향별 그림으로 자른다.
 * 배경을 지운 뒤 세로로 빈 열을 찾아 덩어리를 나누고, 4개가 안 나오면 4등분한다.
 */
import { removeBackground } from './background.js';
import { createImage, type RGBAImage } from './image.js';

export interface SheetViews {
  /** 왼쪽부터 순서대로 자른 그림 */
  views: RGBAImage[];
  /** 빈 열로 깔끔하게 나뉘었는지 (false면 4등분) */
  clean: boolean;
}

function crop(img: RGBAImage, x0: number, x1: number): RGBAImage {
  const w = Math.max(1, x1 - x0);
  const out = createImage(w, img.height);
  for (let y = 0; y < img.height; y++) {
    out.data.set(img.data.subarray((y * img.width + x0) * 4, (y * img.width + x0 + w) * 4), y * w * 4);
  }
  return out;
}

export function splitSheet(img: RGBAImage, count = 4, tolerance = 0.12): SheetViews {
  const { width: w, height: h } = img;
  const mask = removeBackground(img, tolerance, true);
  const colFill = new Array<number>(w).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) colFill[x]!++;
  // 잡티를 무시하려고 열 높이의 1% 이상 차 있어야 '사람이 있는 열'
  const busy = colFill.map((n) => n > h * 0.01);
  let segs: [number, number][] = [];
  for (let x = 0; x < w; x++) {
    if (!busy[x]) continue;
    const last = segs[segs.length - 1];
    if (last && x - last[1] <= Math.max(2, w * 0.01)) last[1] = x;
    else segs.push([x, x]);
  }
  // 너무 좁은 덩어리(잡티)는 버리고, 많으면 가장 넓은 것부터
  segs = segs.filter(([a, b]) => b - a > w * 0.03);
  if (segs.length > count) segs = [...segs].sort((p, q) => q[1] - q[0] - (p[1] - p[0])).slice(0, count).sort((p, q) => p[0] - q[0]);
  if (segs.length === count) {
    const pad = Math.round(w * 0.01);
    return { views: segs.map(([a, b]) => crop(img, Math.max(0, a - pad), Math.min(w, b + 1 + pad))), clean: true };
  }
  const step = w / count;
  return { views: Array.from({ length: count }, (_, i) => crop(img, Math.round(i * step), Math.round((i + 1) * step))), clean: false };
}
