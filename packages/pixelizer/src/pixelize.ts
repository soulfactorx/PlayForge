import { bounds, removeBackground } from './background.js';
import { nearest, toLab, type Lab, type RGB } from './color.js';
import type { RGBAImage } from './image.js';
import { PLAYFORGE_COLORS, darkest, extractPalette, paletteLab } from './palette.js';

export type AssetKind = 'character' | 'item' | 'tile';

export interface PixelizeOptions {
  kind: AssetKind;
  /** 결과 한 변의 도트 수 */
  size: number;
  /** 'playforge' = 공통 16색, 숫자 = 그림에서 그 수만큼 색을 뽑음 */
  palette: 'playforge' | number;
  removeBackground: boolean;
  /** 배경으로 볼 색의 범위 0~1 */
  tolerance: number;
  /** 외곽선에 둘러싸인 배경색 영역도 지운다 */
  removeHoles: boolean;
  /** 바깥 1px 외곽선 */
  outline: boolean;
  /** sharp = 칸마다 가장 많은 색 (선명), smooth = 평균색 (부드럽게) */
  method: 'sharp' | 'smooth';
  /** smooth일 때 바둑판 디더링 */
  dither: boolean;
  /** tile 전용: 가로 타일 수 */
  tilesX?: number;
  /** 여러 그림의 색을 통일할 때: 이 팔레트(#rrggbb 목록)를 그대로 쓴다 */
  fixedPalette?: string[];
}

export const DEFAULT_OPTIONS: PixelizeOptions = {
  kind: 'character',
  size: 16,
  palette: 'playforge',
  removeBackground: true,
  tolerance: 0.12,
  removeHoles: true,
  outline: true,
  method: 'sharp',
  dither: false,
  tilesX: 8,
};

/** 변환 결과: 팔레트 인덱스 그림 (0 = 투명, 팔레트[0]은 null) */
export interface PixelImage {
  width: number;
  height: number;
  palette: (string | null)[];
  pixels: Uint8Array;
  /** 원본 좌표 → 도트 좌표 변환: 원본 사각형 (sx, sy, sw, sh)이 도트 (ox, oy)부터 cw x ch 칸에 들어갔다 */
  map?: { sx: number; sy: number; sw: number; sh: number; ox: number; oy: number; cw: number; ch: number };
}

/** 원본 이미지 좌표 → 도트 그림 좌표 (칸 단위, 소수) */
export function toSpriteCoords(img: PixelImage, x: number, y: number): [number, number] {
  const m = img.map;
  if (!m) return [x, y];
  return [m.ox + ((x - m.sx) / m.sw) * m.cw, m.oy + ((y - m.sy) / m.sh) * m.ch];
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

/**
 * 원본의 사각 영역(sx, sy, sw, sh)을 outW x outH 칸으로 나눠 칸마다 색을 정한다.
 * 칸 안 전경 비율이 절반 미만이면 투명.
 */
function sample(
  img: RGBAImage, mask: Uint8Array,
  sx: number, sy: number, sw: number, sh: number,
  outW: number, outH: number,
  ox: number, oy: number, out: PixelImage,
  opts: PixelizeOptions, labs: Lab[],
): void {
  const cells = outW * outH;
  const fg = new Float64Array(cells);
  const total = new Float64Array(cells);
  const sum = new Float64Array(cells * 3);
  const votes = new Map<number, Float64Array>(); // 칸 → 팔레트별 득표 (sharp)
  for (let y = Math.max(0, Math.floor(sy)); y < Math.min(img.height, Math.ceil(sy + sh)); y++) {
    const cy = Math.floor(((y - sy) * outH) / sh);
    if (cy < 0 || cy >= outH) continue;
    for (let x = Math.max(0, Math.floor(sx)); x < Math.min(img.width, Math.ceil(sx + sw)); x++) {
      const cx = Math.floor(((x - sx) * outW) / sw);
      if (cx < 0 || cx >= outW) continue;
      const c = cy * outW + cx;
      total[c]! += 1;
      const p = y * img.width + x;
      if (!mask[p]) continue;
      fg[c]! += 1;
      const rgb: RGB = [img.data[p * 4]!, img.data[p * 4 + 1]!, img.data[p * 4 + 2]!];
      if (opts.method === 'sharp') {
        let v = votes.get(c);
        if (!v) votes.set(c, (v = new Float64Array(labs.length)));
        v[nearest(toLab(rgb), labs)]! += 1;
      } else {
        sum[c * 3]! += rgb[0];
        sum[c * 3 + 1]! += rgb[1];
        sum[c * 3 + 2]! += rgb[2];
      }
    }
  }
  for (let cy = 0; cy < outH; cy++) {
    for (let cx = 0; cx < outW; cx++) {
      const c = cy * outW + cx;
      if (!total[c] || fg[c]! / total[c]! < 0.5) continue;
      let idx: number;
      if (opts.method === 'sharp') {
        const v = votes.get(c)!;
        idx = 0;
        for (let i = 1; i < v.length; i++) if (v[i]! > v[idx]!) idx = i;
      } else {
        const n = fg[c]!;
        let rgb: RGB = [sum[c * 3]! / n, sum[c * 3 + 1]! / n, sum[c * 3 + 2]! / n];
        if (opts.dither) {
          const t = BAYER4[((oy + cy) % 4) * 4 + ((ox + cx) % 4)]! * 48;
          rgb = [rgb[0] + t, rgb[1] + t, rgb[2] + t];
        }
        idx = nearest(toLab(rgb), labs);
      }
      out.pixels[(oy + cy) * out.width + ox + cx] = idx + 1;
    }
  }
}

/** 팔레트 결정: 공통 16색이거나, 전경 픽셀에서 뽑은 색 */
function choosePalette(img: RGBAImage, mask: Uint8Array, opts: PixelizeOptions): string[] {
  if (opts.fixedPalette?.length) return [...opts.fixedPalette];
  if (opts.palette === 'playforge') return [...PLAYFORGE_COLORS];
  const colors: RGB[] = [];
  const step = Math.max(1, Math.floor((img.width * img.height) / 40000));
  for (let p = 0; p < img.width * img.height; p += step) {
    if (mask[p]) colors.push([img.data[p * 4]!, img.data[p * 4 + 1]!, img.data[p * 4 + 2]!]);
  }
  const pal = extractPalette(colors, Math.max(2, Math.min(32, opts.palette)));
  // 외곽선용으로 충분히 어두운 색이 없으면 추가
  if (opts.outline && toLab(hexRgb(pal[darkest(pal)]!))[0] > 0.3) pal.push('#1b1a24');
  return pal;
}

/** 여러 그림(전경)에서 함께 쓸 팔레트를 뽑는다 (4방향 그림의 색 통일) */
export function sharedPalette(imgs: RGBAImage[], colors: number, outline = true, tolerance = 0.12): string[] {
  const all: RGB[] = [];
  for (const img of imgs) {
    const mask = removeBackground(img, tolerance, true);
    const step = Math.max(1, Math.floor((img.width * img.height) / 20000));
    for (let p = 0; p < img.width * img.height; p += step) {
      if (mask[p]) all.push([img.data[p * 4]!, img.data[p * 4 + 1]!, img.data[p * 4 + 2]!]);
    }
  }
  const pal = extractPalette(all, Math.max(2, Math.min(32, colors)));
  if (outline && pal.length && toLab(hexRgb(pal[darkest(pal)]!))[0] > 0.3) pal.push('#1b1a24');
  return pal;
}

function hexRgb(h: string): RGB {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

/** 불투명 픽셀 바깥 1px에 외곽선 */
export function addOutline(img: PixelImage, color: number): void {
  const { width: w, height: h, pixels } = img;
  const add: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (pixels[y * w + x]) continue;
      const nb = [x > 0 ? pixels[y * w + x - 1] : 0, x < w - 1 ? pixels[y * w + x + 1] : 0,
        y > 0 ? pixels[(y - 1) * w + x] : 0, y < h - 1 ? pixels[(y + 1) * w + x] : 0];
      if (nb.some((v) => v && v !== color)) add.push(y * w + x);
    }
  }
  for (const i of add) pixels[i] = color;
}

/**
 * 일러스트 한 장 → size x size 도트 그림 (캐릭터·아이템).
 * 캐릭터는 발이 바닥에 닿게 아래 정렬, 아이템은 가운데 정렬.
 */
export function pixelize(img: RGBAImage, options: Partial<PixelizeOptions> = {}): PixelImage {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const { width: w, height: h } = img;
  const mask = opts.removeBackground ? removeBackground(img, opts.tolerance, opts.removeHoles) : alphaMask(img);
  const box = bounds(mask, w, h) ?? { x: 0, y: 0, w, h };

  const palette = choosePalette(img, mask, opts);
  const labs = paletteLab(palette);
  const n = opts.size;
  const out: PixelImage = { width: n, height: n, palette: [null, ...palette], pixels: new Uint8Array(n * n) };

  // 외곽선 자리 1px씩 남기고, 원본 비율을 지켜 맞춘다
  const pad = opts.outline ? 1 : 0;
  const inner = n - pad * 2;
  const side = Math.max(box.w, box.h);
  const cellsW = Math.max(1, Math.round((box.w / side) * inner));
  const cellsH = Math.max(1, Math.round((box.h / side) * inner));
  const ox = pad + Math.floor((inner - cellsW) / 2);
  const oy = opts.kind === 'character' ? n - pad - cellsH : pad + Math.floor((inner - cellsH) / 2);
  sample(img, mask, box.x, box.y, box.w, box.h, cellsW, cellsH, ox, oy, out, opts, labs);
  if (opts.outline) addOutline(out, darkest(palette) + 1);
  out.map = { sx: box.x, sy: box.y, sw: box.w, sh: box.h, ox, oy, cw: cellsW, ch: cellsH };
  return out;
}

function alphaMask(img: RGBAImage): Uint8Array {
  const m = new Uint8Array(img.width * img.height);
  for (let p = 0; p < m.length; p++) m[p] = img.data[p * 4 + 3]! >= 128 ? 1 : 0;
  return m;
}

/** 배경용: 그림 전체를 W x H 칸 (배경 제거·외곽선 없음) */
export function pixelizeWhole(img: RGBAImage, outW: number, outH: number, options: Partial<PixelizeOptions> = {}): PixelImage {
  const opts = { ...DEFAULT_OPTIONS, ...options, removeBackground: false, outline: false };
  const mask = new Uint8Array(img.width * img.height).fill(1);
  const palette = choosePalette(img, mask, opts);
  const out: PixelImage = { width: outW, height: outH, palette: [null, ...palette], pixels: new Uint8Array(outW * outH) };
  sample(img, mask, 0, 0, img.width, img.height, outW, outH, 0, 0, out, opts, paletteLab(palette));
  return out;
}
