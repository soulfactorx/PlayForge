import { describe, expect, it } from 'vitest';
import {
  DETAILS, MATERIALS, OBJECTS, THEMES, ambientAt, assetRecipeFromJson, buildBackdrop, encodeGif, frameAt, generateAsset, generatedSprite, getSprite,
  librarySpriteKeys, paintLight, parsePaletteText, registerSprites, setCustomSprites, DEFAULT_OBJECT, DEFAULT_TILE, type DetailId, type MaterialId, type ObjectId,
} from '../src/index.js';
import { registerPack } from '../../assets/index.js';

const N = 32;

describe('타일·오브젝트 조합', () => {
  it('모든 재질과 장식이 꽉 찬 32칸 타일을 만들고, 같은 조합은 늘 같은 그림이다', () => {
    const details = Object.keys(DETAILS) as DetailId[];
    (Object.keys(MATERIALS) as MaterialId[]).forEach((material, i) => {
      const r = { ...DEFAULT_TILE, material, color: MATERIALS[material].color, detail: details[i % details.length]!, density: 8, seed: i };
      const g = generateAsset(r);
      expect(g.palette.length).toBeLessThan(256);
      for (const f of g.frames) {
        expect(f.length).toBe(N * N);
        expect(f.every((v) => v > 0 && v < g.palette.length)).toBe(true);
      }
      expect(generateAsset(r).frames[0]).toEqual(g.frames[0]);
    });
  });

  it('이음새: 맞닿는 가장자리의 색 차이가 타일 안쪽과 비슷하다', () => {
    for (const material of ['grass', 'dirt', 'sand', 'snow', 'cobble', 'water', 'ice'] as MaterialId[]) {
      const g = generateAsset({ ...DEFAULT_TILE, material, color: MATERIALS[material].color, detail: 'none', seed: 4 });
      const lum = [...g.frames[0]!].map((v) => {
        const h = g.palette[v]!;
        return parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
      });
      const col = (a: number, b: number) => Array.from({ length: N }, (_, y) => Math.abs(lum[y * N + a]! - lum[y * N + b]!)).reduce((p, q) => p + q) / N;
      const inner = Array.from({ length: N - 1 }, (_, x) => col(x, x + 1));
      expect(col(N - 1, 0), material).toBeLessThanOrEqual(Math.max(...inner) * 1.25);
    }
  });

  it('테두리 타일은 16장이고, 이웃이 모두 같으면 원래 그림, 없으면 모서리가 투명하다', () => {
    for (const edge of ['soft', 'cliff'] as const) {
      const g = generateAsset({ ...DEFAULT_TILE, edge });
      expect(g.auto).toHaveLength(16);
      expect(g.auto![15]).toEqual(g.frames[0]);
      expect(g.auto![0]![0]).toBe(0);
      // 위아래가 이어진 길: 윗변 가운데는 막히지 않는다
      expect(g.auto![5]![16]).toBeGreaterThan(0);
    }
  });

  it('오브젝트는 바닥 근처에 서고 배경이 투명하다', () => {
    for (const object of Object.keys(OBJECTS) as ObjectId[]) {
      const d = generatedSprite({ ...DEFAULT_OBJECT, object, color: OBJECTS[object].color });
      const f = d.build(32)[0]!;
      expect(f[0], object).toBe(0);
      expect(f.filter(Boolean).length, object).toBeGreaterThan(60);
      expect(d.cutout).toBe(true);
    }
  });

  it('저장된 조합의 이상한 값은 고치고, 모르는 종류는 거절한다', () => {
    const r = assetRecipeFromJson({ kind: 'tile', material: 'sand', color: 'red', density: 99, scale: 'x', edge: '?', detail: 'nope', seed: -3 });
    expect(r).toMatchObject({ material: 'sand', color: MATERIALS.sand.color, density: 8, scale: 1, edge: 'none', detail: 'none', seed: 0 });
    expect(() => assetRecipeFromJson({ kind: 'tile', material: 'constructor' })).toThrow();
    expect(() => assetRecipeFromJson(null)).toThrow();
  });
});

describe('에셋 꾸러미', () => {
  it('모든 그림이 정사각형이고 팔레트 안의 색만 쓴다', () => {
    const list = registerPack();
    expect(list.length).toBeGreaterThan(120);
    expect(new Set(list.map((a) => a.key)).size).toBe(list.length);
    for (const a of list) {
      const d = getSprite(a.key);
      const n = d.size!;
      const all = [...d.build(n as never), ...Object.values(d.buildAnims?.(n as never) ?? {}).flat()];
      for (const f of all) {
        expect(f.length, a.key).toBe(n * n);
        expect(Math.max(...f), a.key).toBeLessThan(d.palette!.length);
      }
    }
  });
  it('동물은 네 방향 대기·걷기·달리기가 있고 왼쪽은 오른쪽의 거울이다', () => {
    const a = getSprite('pet/cat_orange').buildAnims!(32);
    for (const s of ['idle', 'walk', 'run']) for (const d of ['down', 'up', 'left', 'right']) expect(a[`${s}_${d}`]!.length).toBeGreaterThan(1);
    expect(a.walk_left![0]![5 * 32 + 3]).toBe(a.walk_right![0]![5 * 32 + 28]);
  });
  it('내 캐릭터를 바꿔도 꾸러미는 남는다', () => {
    registerSprites({ 'pack/_t': getSprite('pack/slime') });
    setCustomSprites({});
    expect(librarySpriteKeys()).toContain('pack/_t');
  });
});

describe('조명·배경·GIF·팔레트', () => {
  it('낮은 원래 색, 밤은 어둡고, 등불 둘레는 덜 어둡다', () => {
    expect(ambientAt(12)).toEqual([255, 255, 255]);
    const night = ambientAt(0);
    expect(night[0]).toBeLessThan(140);
    const px = new Uint32Array(40 * 40);
    paintLight(px, 40, 40, night, [{ x: 20, y: 20, r: 12 }]);
    expect(px[20 * 40 + 20]! & 255).toBeGreaterThan(px[0]! & 255);
    expect(new Set(px).size).toBeLessThanOrEqual(5);
  });
  it('배경 층은 모두 같은 높이이고 하늘과 땅이 빈틈없다', () => {
    for (const id of Object.keys(THEMES)) {
      const { layers, groundY } = buildBackdrop(id, 160, 90, 2);
      for (const l of layers) expect(l.data.length).toBe(l.w * l.h * 4);
      const sky = layers.find((l) => l.id === 'sky')!;
      const ground = layers.find((l) => l.id === 'ground')!;
      for (let x = 0; x < 160; x++) {
        expect(sky.data[x * 4 + 3]).toBe(255);
        expect(ground.data[(groundY * ground.w + x) * 4 + 3]).toBe(255);
      }
    }
  });
  it('GIF 머리글과 끝이 맞다', () => {
    const f = { width: 4, height: 4, data: new Uint8ClampedArray(64).fill(255) };
    const g = encodeGif([f, f], [100, 100], 2);
    expect(String.fromCharCode(...g.slice(0, 6))).toBe('GIF89a');
    expect(g[6]).toBe(8);
    expect(g[g.length - 1]).toBe(0x3b);
  });
  it('프레임 시간이 제각각인 시트도 맞는 프레임을 고른다', () => {
    expect(frameAt([100, 300, 50], 3, 0.35)).toBe(1);
    expect(frameAt([100, 300, 50], 3, 0.42)).toBe(2);
    expect(frameAt(70, 5, 9)).toBe(4);
  });
  it('GPL·JASC·Pixelorama 팔레트를 읽는다', () => {
    expect(parsePaletteText('GIMP Palette\nName: 3 4 5 test\nColumns: 4\n#\n255   0  16\tRed\n  0 0 0 Black\n')).toEqual(['#ff0010', '#000000']);
    expect(parsePaletteText('JASC-PAL\n0100\n2\n1 2 3\n255 255 255\n')).toEqual(['#010203', '#ffffff']);
    expect(parsePaletteText('{"colors":[{"color":"(1, 0, 0.5, 1)","index":0}]}')).toEqual(['#ff0080']);
    expect(parsePaletteText('ff0000\n#00ff00')).toEqual(['#ff0000', '#00ff00']);
  });
});
