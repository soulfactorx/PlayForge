import { describe, expect, it } from 'vitest';
import {
  createImage, estimateKeypoints, pixelize, rigFromViews, sharedPalette, splitSheet, type RGBAImage,
} from '../src/index.js';

type C = [number, number, number];
function rect(img: RGBAImage, x0: number, y0: number, x1: number, y1: number, c: C) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([...c, 255], (y * img.width + x) * 4);
}
/** 흰 바탕에 사람 네 명(앞·왼쪽·뒤·오른쪽)이 가로로 서 있는 시트 */
function sheet(gap = true): RGBAImage {
  const img = createImage(800, 300);
  img.data.fill(255);
  const w = gap ? 120 : 200;
  for (let i = 0; i < 4; i++) {
    const x = i * 200 + (gap ? 40 : 0);
    rect(img, x + 30, 20, x + w - 30, 90, [240, 200, 160]); // 머리
    rect(img, x + 30, 20, x + w - 30, i === 2 ? 90 : 40, [90, 60, 40]); // 머리카락 (뒤는 전부)
    rect(img, x + 15, 90, x + w - 15, 200, [200, 60, 60]); // 몸
    rect(img, x + 25, 200, x + w - 25, 280, [60, 60, 90]); // 다리
  }
  if (!gap) rect(img, 0, 280, 800, 290, [120, 120, 120]); // 이어진 바닥
  return img;
}

describe('4방향 시트 자르기', () => {
  it('빈 열로 네 명을 나눈다', () => {
    const r = splitSheet(sheet());
    expect(r.clean).toBe(true);
    expect(r.views).toHaveLength(4);
    for (const v of r.views) {
      expect(v.width).toBeGreaterThan(95);
      expect(v.width).toBeLessThan(120);
      expect(v.height).toBe(300);
    }
  });

  it('붙어 있으면 4등분', () => {
    const r = splitSheet(sheet(false));
    expect(r.clean).toBe(false);
    expect(r.views.map((v) => v.width)).toEqual([200, 200, 200, 200]);
  });

  it('작은 잡티는 사람으로 치지 않는다', () => {
    const img = sheet();
    rect(img, 5, 5, 9, 9, [0, 0, 0]);
    const r = splitSheet(img);
    expect(r.clean).toBe(true);
    expect(r.views[0]!.width).toBeGreaterThan(95);
  });
});

describe('공유 팔레트와 방향별 리깅', () => {
  const { views } = splitSheet(sheet());
  const pal = sharedPalette(views, 8);

  it('모든 방향에 같은 팔레트를 쓴다', () => {
    expect(pal.length).toBeGreaterThan(2);
    const sprites = views.map((v) => pixelize(v, { kind: 'character', size: 32, fixedPalette: pal }));
    for (const s of sprites) expect(s.palette).toEqual([null, ...pal]);
  });

  it('앞·뒤·옆 그림으로 12개 동작을 만든다', () => {
    const [down, left, up] = views.map((v) => pixelize(v, { kind: 'character', size: 32, fixedPalette: pal }));
    const anims = rigFromViews(
      { down: down!, up: up!, left: left! },
      { down: estimateKeypoints(down!), up: estimateKeypoints(up!), left: estimateKeypoints(left!) },
    );
    expect(Object.keys(anims)).toHaveLength(12);
    // 뒤는 뒤 그림에서 나온다: 뒷모습 대기 첫 프레임 ≈ 뒤 그림
    const same = (a: Uint8Array, b: Uint8Array) => a.reduce((n, v, i) => n + (v === b[i] ? 1 : 0), 0) / a.length;
    expect(same(anims['idle_up']![0]!, up!.pixels)).toBeGreaterThan(same(anims['idle_up']![0]!, down!.pixels) - 0.001);
    // 오른쪽 = 왼쪽 좌우 반전
    const l = anims['walk_left']![0]!;
    const r = anims['walk_right']![0]!;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) expect(r[y * 32 + x]).toBe(l[y * 32 + 31 - x]);
  });
});
