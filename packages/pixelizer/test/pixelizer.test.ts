import { describe, expect, it } from 'vitest';
import {
  addOutline, assetKey, bobFrame, createImage, decodeFrame, encodeFrame, extractPalette,
  parseAsset, pixelize, removeBackground, toTiles, type RGBAImage,
} from '../src/index.js';

/** 흰 배경 위의 빨간 원 + 갈색 '다리' (캐릭터 흉내) */
function sampleImage(w = 200, h = 240): RGBAImage {
  const img = createImage(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let c = [255, 255, 255];
      if ((x - 100) ** 2 + (y - 100) ** 2 < 60 ** 2) c = [200, 60, 60];
      if (y >= 150 && y < 220 && ((x >= 70 && x < 90) || (x >= 110 && x < 130))) c = [110, 70, 40];
      img.data.set([...c, 255], i);
    }
  }
  return img;
}

describe('배경 제거', () => {
  it('가장자리와 이어진 흰 배경만 지운다', () => {
    const img = sampleImage();
    const m = removeBackground(img);
    expect(m[0]).toBe(0); // 모서리
    expect(m[100 * 200 + 100]).toBe(1); // 원 가운데
    expect(m[200 * 200 + 75]).toBe(1); // 다리
  });

  it('외곽선에 둘러싸인 큰 배경은 지우고, 작은 하이라이트는 남긴다', () => {
    const img = createImage(100, 100);
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        const ring = x >= 20 && x < 80 && y >= 20 && y < 80 && !(x >= 26 && x < 74 && y >= 26 && y < 74);
        const eye = x >= 10 && x < 12 && y >= 10 && y < 12; // 가장자리와 떨어진 2x2 흰 점은 아님 (배경과 이어짐)
        const dot = x === 22 && y === 50; // 고리 안쪽 흰 점 하나 (작은 하이라이트)
        img.data.set(ring && !dot ? [40, 40, 40, 255] : eye ? [255, 255, 255, 255] : [255, 255, 255, 255], (y * 100 + x) * 4);
      }
    }
    const m = removeBackground(img);
    expect(m[50 * 100 + 50]).toBe(0); // 고리 안 큰 흰 영역 → 지움
    expect(m[50 * 100 + 22]).toBe(1); // 고리 위 작은 흰 점 → 남김
    expect(removeBackground(img, 0.12, false)[50 * 100 + 50]).toBe(1); // 끄면 남는다
  });

  it('투명 PNG는 알파로 판단', () => {
    const img = createImage(10, 10);
    img.data.set([0, 0, 255, 255], (5 * 10 + 5) * 4);
    const m = removeBackground(img);
    expect([...m].filter(Boolean)).toHaveLength(1);
  });
});

describe('도트 변환', () => {
  it('캐릭터: 크기·투명 배경·외곽선·아래 정렬', () => {
    const r = pixelize(sampleImage(), { kind: 'character', size: 16 });
    expect(r.pixels).toHaveLength(256);
    expect(r.palette[0]).toBeNull();
    expect(r.pixels[0]).toBe(0); // 모서리는 투명
    const outline = r.palette.indexOf('#1b1a24');
    expect(r.pixels.some((v) => v === outline)).toBe(true);
    // 맨 아래 줄은 외곽선, 그 위 줄에 다리가 있다 (바닥 정렬)
    const row = (y: number) => [...r.pixels.slice(y * 16, y * 16 + 16)];
    expect(row(14).some((v) => v && v !== outline)).toBe(true);
    // 원 가운데는 빨강 계열
    const center = r.palette[r.pixels[6 * 16 + 8]!]!;
    expect(parseInt(center.slice(1, 3), 16)).toBeGreaterThan(150);
  });

  it('해상도마다 결과 크기가 맞다', () => {
    for (const n of [8, 16, 24, 32, 48, 64, 96, 128, 192, 256]) {
      expect(pixelize(sampleImage(), { size: n }).pixels).toHaveLength(n * n);
    }
  });

  it('자동 팔레트: 지정한 색 수 이하 + 외곽선 색', () => {
    const r = pixelize(sampleImage(), { palette: 4, size: 16 });
    expect(r.palette.length - 1).toBeLessThanOrEqual(5);
    expect(new Set(r.pixels).size).toBeLessThanOrEqual(r.palette.length);
  });

  it('부드럽게 + 디더링도 동작', () => {
    const r = pixelize(sampleImage(), { method: 'smooth', dither: true, size: 32 });
    expect(r.pixels.some(Boolean)).toBe(true);
  });

  it('같은 입력이면 같은 결과', () => {
    const a = pixelize(sampleImage(), { palette: 6 });
    const b = pixelize(sampleImage(), { palette: 6 });
    expect(a).toEqual(b);
  });

  it('미디언 컷: 두 색 그림에서 두 색을 찾는다', () => {
    const p = extractPalette([...Array(50).fill([255, 0, 0]), ...Array(50).fill([0, 0, 255])], 2);
    expect(p.sort()).toEqual(['#0000ff', '#ff0000']);
  });
});

describe('애니메이션·외곽선', () => {
  it('통통 프레임: 몸통이 내려가고 발은 남는다', () => {
    const r = pixelize(sampleImage(), { size: 16 });
    const bob = bobFrame(r);
    const firstRow = (px: Uint8Array) => [...Array(16).keys()].find((y) => px.slice(y * 16, y * 16 + 16).some(Boolean));
    expect(firstRow(bob)).toBe(firstRow(r.pixels)! + 1);
    expect([...bob.slice(15 * 16)]).toEqual([...r.pixels.slice(15 * 16)]);
  });

  it('외곽선은 바깥 투명 칸에만', () => {
    const img = { width: 3, height: 3, palette: [null, '#ff0000', '#000000'], pixels: new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0]) };
    addOutline(img, 2);
    expect([...img.pixels]).toEqual([0, 2, 0, 2, 1, 2, 0, 2, 0]);
  });
});

describe('배경 → 타일', () => {
  it('비슷한 타일은 합치고 맵을 만든다', () => {
    const img = createImage(160, 80);
    for (let p = 0; p < 160 * 80; p++) {
      const x = p % 160;
      img.data.set(x < 80 ? [98, 168, 78, 255] : [62, 110, 200, 255], p * 4);
    }
    const t = toTiles(img, { size: 8, tilesX: 4 });
    expect(t.tiles).toHaveLength(2);
    expect(t.map).toEqual(['aabb', 'aabb']);
    expect(t.legend).toEqual({ a: 0, b: 1 });
  });
});

describe('에셋 형식', () => {
  it('저장·불러오기 왕복과 검증', () => {
    const r = pixelize(sampleImage(), { size: 16 });
    const asset = {
      format: 'playforge-asset' as const, version: 1 as const, key: assetKey('My Hero!'), name: 'My Hero!',
      kind: 'character' as const, size: 16, palette: r.palette, frames: [encodeFrame(r.pixels)], frameMs: 260,
    };
    expect(asset.key).toBe('my_my_hero');
    expect(decodeFrame(asset.frames[0]!)).toEqual(r.pixels);
    // 큰 그림은 연속 구간을 줄여 저장한다
    const big = pixelize(sampleImage(), { size: 256 });
    const enc = encodeFrame(big.pixels);
    expect(decodeFrame(enc)).toEqual(big.pixels);
    expect(enc.length).toBeLessThan(big.pixels.length / 2);
    expect(parseAsset(JSON.parse(JSON.stringify(asset))).key).toBe('my_my_hero');
    expect(() => parseAsset({ ...asset, size: 15 })).toThrow('크기');
    expect(() => parseAsset({ ...asset, key: 'hero' })).toThrow('my_');
    expect(assetKey('용사', ['my_asset'])).toBe('my_asset_2');
    expect(assetKey('용사', [], 'character')).toBe('my_character');
  });
});
