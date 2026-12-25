import { describe, expect, it } from 'vitest';
import { cleanSpecks, type CellResult, type Palette } from '../src/image-import';
import { ellipsePoints, linePoints, pixelPerfect, rectPoints, shadeCode } from '../src/pixel-tools';

describe('편집 도구', () => {
  it('선은 양 끝을 포함하고 끊기지 않는다', () => {
    const p = linePoints([1, 2], [9, 5]);
    expect(p[0]).toEqual([1, 2]);
    expect(p.at(-1)).toEqual([9, 5]);
    for (let i = 1; i < p.length; i++) expect(Math.max(Math.abs(p[i]![0] - p[i - 1]![0]), Math.abs(p[i]![1] - p[i - 1]![1]))).toBe(1);
  });
  it('사각형과 타원은 채움·테두리를 가린다', () => {
    expect(rectPoints([4, 3], [1, 1], true)).toHaveLength(12);
    expect(rectPoints([1, 1], [4, 3], false)).toHaveLength(10);
    const e = ellipsePoints([0, 0], [6, 6], false);
    expect(e.length).toBeLessThan(ellipsePoints([0, 0], [6, 6], true).length);
    expect(e.some(([x, y]) => x === 0 && y === 3)).toBe(true);
    expect(ellipsePoints([2, 2], [2, 2], true)).toEqual([[2, 2]]);
  });
  it('픽셀 퍼펙트는 ㄱ자 모서리만 뺀다', () => {
    expect(pixelPerfect([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]])).toEqual([[0, 0], [1, 1], [2, 2]]);
    expect(pixelPerfect([[0, 0], [1, 0], [2, 0]])).toEqual([[0, 0], [1, 0], [2, 0]]);
  });
  it('밝게·어둡게는 채널을 지키고 끝에서 멈춘다', () => {
    const v = 1 + 2 * 5 + 3;
    expect(shadeCode(v, 1)).toBe(v + 1);
    expect(shadeCode(v + 1, 1)).toBe(v + 1);
    expect(shadeCode(1 + 2 * 5 + 1, -1)).toBe(1 + 2 * 5 + 1);
    expect(shadeCode(0, 1)).toBe(0);
  });
});

describe('잡티 정리', () => {
  const pal = { labs: [[0.6, 0, 0], [0.64, 0, 0], [0.1, 0, 0]] } as unknown as Palette;
  const cells = (mid: number) => ({ w: 3, h: 3, labels: Int16Array.from([0, 0, 0, 0, mid, 0, 0, 0, 0]) }) as unknown as CellResult;
  it('비슷한 색 외톨이는 정리하고 대비가 큰 칸(눈)은 남긴다', () => {
    const a = cells(1);
    expect(cleanSpecks(a, pal)).toBe(1);
    expect(a.labels[4]).toBe(0);
    const b = cells(2);
    expect(cleanSpecks(b, pal)).toBe(0);
    expect(b.labels[4]).toBe(2);
  });
});
