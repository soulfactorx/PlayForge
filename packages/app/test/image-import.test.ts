import { CHANNELS } from '@playforge/render';
import { describe, expect, it } from 'vitest';
import { bounds, convert, crop, detectGrid, foreground, guessMapping, reduceColors, sampleCells, snapToGrid, toCodes, type RGBA } from '../src/image-import';

type C = [number, number, number];
function canvas(w: number, h: number, bg: C | null): RGBA {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) if (bg) data.set([...bg, 255], i * 4);
  return { width: w, height: h, data };
}
function rect(img: RGBA, x0: number, y0: number, x1: number, y1: number, c: C) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([...c, 255], (y * img.width + x) * 4);
}
const ch = (v: number) => CHANNELS[Math.floor((v - 1) / 5)];
const tone = (v: number) => (v - 1) % 5;

/** 흰 배경에 빨간 모자(그늘 띠 포함)와 검은 외곽선 */
function hat(): RGBA {
  const img = canvas(200, 120, [255, 255, 255]);
  rect(img, 38, 18, 162, 102, [20, 18, 30]); // 외곽선
  rect(img, 40, 20, 160, 100, [200, 60, 60]); // 빨강
  rect(img, 40, 80, 160, 100, [140, 35, 40]); // 그늘
  rect(img, 90, 40, 110, 60, [242, 212, 92]); // 금 장식
  return img;
}

describe('배경 · 자르기', () => {
  it('가장자리와 이어진 흰 배경을 지운다', () => {
    const img = hat();
    const m = foreground(img, 0.1);
    expect(m[0]).toBe(0);
    expect(m[60 * 200 + 100]).toBe(1);
    expect(bounds(img, m)).toEqual({ x: 38, y: 18, w: 124, h: 84 });
  });

  it('투명한 PNG는 투명한 곳만 배경', () => {
    const img = canvas(10, 10, null);
    rect(img, 2, 2, 8, 8, [255, 255, 255]);
    const m = foreground(img, 0.1);
    expect(m[5 * 10 + 5]).toBe(1);
    expect(m[0]).toBe(0);
  });

  it('자르기', () => {
    const c = crop(hat(), { x: 90, y: 40, w: 20, h: 20 });
    expect(c.width).toBe(20);
    expect(Array.from(c.data.slice(0, 3))).toEqual([242, 212, 92]);
  });
});

describe('색 줄이기 · 채널 추측', () => {
  it('색이 적은 도트 그림은 원본 색 그대로', () => {
    const img = hat();
    const p = reduceColors(img, foreground(img), 6);
    expect(p.exact).toBe(true);
    expect(p.colors).toHaveLength(4);
  });

  it('비슷한 빨강 두 개는 한 채널, 밝기 순서로 명암', () => {
    const img = hat();
    const pal = reduceColors(img, foreground(img), 6);
    const map = guessMapping(pal, { slot: 'hat', skin: '#f2c79a', hair: '#6b4a32' });
    const idx = (hex: string) => pal.colors.indexOf(hex);
    const red = map[idx('#c83c3c')]!;
    const dark = map[idx('#8c2328')]!;
    expect(red.ch).toBe(dark.ch);
    expect(['p', 'q', 'a']).toContain(red.ch);
    expect(dark.tone).toBeLessThan(red.tone);
    expect(map[idx('#14121e')]!.ch).toBe('ink');
  });

  it('머리 자리에서는 가장 큰 색이 머리색', () => {
    const img = canvas(40, 40, [255, 255, 255]);
    rect(img, 5, 5, 35, 35, [230, 200, 60]);
    const pal = reduceColors(img, foreground(img));
    expect(guessMapping(pal, { slot: 'hair', skin: '#f2c79a', hair: '#6b4a32' })[0]!.ch).toBe('hair');
  });

  it('색이 많으면 k개로 묶는다', () => {
    const img = canvas(64, 64, [255, 255, 255]);
    for (let y = 4; y < 60; y++) for (let x = 4; x < 60; x++) img.data.set([100 + x, 50 + y, 80, 255], (y * 64 + x) * 4);
    const p = reduceColors(img, foreground(img), 5);
    expect(p.exact).toBe(false);
    expect(p.colors.length).toBeLessThanOrEqual(5);
  });
});

describe('몸체 칸에 놓기', () => {
  it('1픽셀 = 1칸이면 도트 그림이 그대로 들어간다', () => {
    // 투명 테두리 1칸 + 4x4 그림 (6x6)
    const img = canvas(6, 6, null);
    rect(img, 1, 1, 3, 5, [200, 60, 60]);
    rect(img, 3, 1, 5, 5, [60, 60, 200]);
    const m = foreground(img);
    const pal = reduceColors(img, m);
    const cells = sampleCells(img, m, pal, { cx: 10, cy: 10, scale: 1, angle: 0, flip: false }, 32, 32);
    expect(cells.labels[8 * 32 + 8]).toBe(cells.labels[11 * 32 + 9]);
    expect(cells.labels[8 * 32 + 8]).not.toBe(cells.labels[8 * 32 + 10]);
    expect(cells.labels[7 * 32 + 8]).toBe(-1);
    expect(cells.labels.reduce((n, v) => n + (v >= 0 ? 1 : 0), 0)).toBe(16);
  });

  it('큰 그림을 줄여 넣고, 바깥 검은 선은 뺀다', () => {
    const img = hat();
    const m = foreground(img);
    const pal = reduceColors(img, m);
    const map = guessMapping(pal, { slot: 'hat', skin: '#f2c79a', hair: '#6b4a32' });
    const pl = { cx: 16, cy: 8, scale: 12 / 124, angle: 0, flip: false };
    const codes = convert(crop(img, bounds(img, m)), foreground(crop(img, bounds(img, m))), pal, map, pl, 32, 32, CHANNELS, { dropOutline: true });
    const n = codes.reduce((s, v) => s + (v ? 1 : 0), 0);
    expect(n).toBeGreaterThan(50);
    expect(n).toBeLessThan(120);
    expect([...codes].filter((v) => v && ch(v) === 'ink')).toHaveLength(0);
    // 아래쪽 띠는 어두운 명암
    const bottom = codes[11 * 32 + 16]!;
    const top = codes[5 * 32 + 12]!;
    expect(ch(bottom)).toBe(ch(top));
    expect(tone(bottom)).toBeLessThan(tone(top));
  });

  it('뒤집기 · 회전', () => {
    const img = canvas(4, 2, null);
    rect(img, 0, 0, 1, 2, [200, 60, 60]);
    rect(img, 1, 0, 4, 2, [60, 60, 200]);
    const m = foreground(img);
    const pal = reduceColors(img, m);
    const red = pal.colors.indexOf('#c83c3c');
    const at = (pl: { cx: number; cy: number; scale: number; angle: number; flip: boolean }) => sampleCells(img, m, pal, pl, 16, 16).labels;
    expect(at({ cx: 8, cy: 8, scale: 1, angle: 0, flip: false })[7 * 16 + 6]).toBe(red);
    expect(at({ cx: 8, cy: 8, scale: 1, angle: 0, flip: true })[7 * 16 + 9]).toBe(red);
    expect(at({ cx: 8, cy: 8, scale: 1, angle: 90, flip: false })[6 * 16 + 7]).toBe(red);
  });

  it('넣지 않음으로 정한 색은 빠진다', () => {
    const cells = { labels: Int16Array.from([0, 1, -1]), w: 3, h: 1 };
    const codes = toCodes(cells, [{ ch: 'p', tone: 3 }, { ch: null, tone: 0 }], CHANNELS);
    expect(Array.from(codes)).toEqual([1 + CHANNELS.indexOf('p') * 5 + 3, 0, 0]);
  });
});

describe('체크무늬 배경', () => {
  it('투명 그림을 캡처한 두 색 체크무늬도 배경으로 지운다', () => {
    const img = canvas(80, 80, null);
    for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) {
      const light = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0;
      img.data.set(light ? [238, 240, 245, 255] : [221, 226, 234, 255], (y * 80 + x) * 4);
    }
    rect(img, 30, 30, 50, 50, [200, 60, 60]);
    const m = foreground(img, 0.1);
    expect(m.reduce((n, v) => n + v, 0)).toBe(400);
  });
});

describe('도트 격자 맞추기', () => {
  it('8배로 확대되고 어긋나게 잘린 도트 그림의 격자를 찾아 원래대로 줄인다', () => {
    // 6x6 원본 도트 그림
    const small: C[][] = Array.from({ length: 6 }, (_, y) => Array.from({ length: 6 }, (_, x) => (
      (x + y) % 3 === 0 ? [200, 60, 60] : x < 3 ? [60, 60, 200] : [242, 212, 92]
    ) as C));
    const big = canvas(6 * 8 + 3, 6 * 8 + 5, [255, 255, 255]);
    for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
      // 살짝 흔들린 색 (AI 그림처럼 거의 같은 색들)
      const [r, g, b] = small[Math.floor(y / 8)]![Math.floor(x / 8)]!;
      const j = (x * 7 + y * 3) % 5;
      big.data.set([r + j, g - j, b], ((y + 5) * big.width + x + 3) * 4);
    }
    const g = detectGrid(big)!;
    expect(g.size).toBe(8);
    expect(g.ox).toBe(3);
    expect(g.oy).toBe(5);
    const snapped = snapToGrid(big, g);
    expect(snapped.width).toBe(6);
    expect(snapped.height).toBe(6);
    const at = (x: number, y: number) => Array.from(snapped.data.slice((y * 6 + x) * 4, (y * 6 + x) * 4 + 3));
    expect(Math.abs(at(0, 0)[0]! - 200)).toBeLessThan(10);
    expect(Math.abs(at(1, 0)[2]! - 200)).toBeLessThan(10);
    expect(Math.abs(at(4, 0)[1]! - 212)).toBeLessThan(10);
  });

  it('격자가 없는 그림은 확실도가 낮거나 못 찾는다', () => {
    const flat = canvas(40, 40, [120, 120, 120]);
    expect(detectGrid(flat)).toBeNull();
  });
});
