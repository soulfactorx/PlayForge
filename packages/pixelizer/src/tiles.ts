import type { RGBAImage } from './image.js';
import { pixelizeWhole, type PixelizeOptions } from './pixelize.js';

export interface TileSet {
  size: number;
  palette: (string | null)[];
  tiles: Uint8Array[];
  /** 한 줄에 한 행, 글자 = 타일 번호 (legend 참고) */
  map: string[];
  /** 글자 → 타일 번호 */
  legend: Record<string, number>;
}

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * 배경 일러스트 → 타일셋 + 타일맵.
 * 그림을 가로 tilesX 칸으로 나눠 도트화하고, 거의 같은 타일은 하나로 합친다 (최대 62종).
 */
export function toTiles(img: RGBAImage, options: Partial<PixelizeOptions> & { size: number; tilesX: number }): TileSet {
  const n = options.size;
  const tx = Math.max(1, options.tilesX);
  const ty = Math.max(1, Math.round((img.height / img.width) * tx));
  const whole = pixelizeWhole(img, tx * n, ty * n, options);
  const cut: Uint8Array[] = [];
  for (let y = 0; y < ty; y++) {
    for (let x = 0; x < tx; x++) {
      const t = new Uint8Array(n * n);
      for (let yy = 0; yy < n; yy++) {
        for (let xx = 0; xx < n; xx++) t[yy * n + xx] = whole.pixels[(y * n + yy) * whole.width + x * n + xx]!;
      }
      cut.push(t);
    }
  }
  // 다른 픽셀 비율이 threshold 이하면 같은 타일로 본다. 62종이 넘으면 기준을 넓힌다
  let threshold = 0.04;
  let unique: Uint8Array[] = [];
  let index: number[] = [];
  for (;;) {
    unique = [];
    index = cut.map((t) => {
      const found = unique.findIndex((u) => diff(u, t) <= threshold);
      if (found >= 0) return found;
      unique.push(t);
      return unique.length - 1;
    });
    if (unique.length <= CHARS.length) break;
    threshold += 0.04;
  }
  const map: string[] = [];
  for (let y = 0; y < ty; y++) map.push(index.slice(y * tx, y * tx + tx).map((i) => CHARS[i]).join(''));
  const legend = Object.fromEntries(unique.map((_, i) => [CHARS[i]!, i]));
  return { size: n, palette: whole.palette, tiles: unique, map, legend };
}

function diff(a: Uint8Array, b: Uint8Array): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d / a.length;
}
