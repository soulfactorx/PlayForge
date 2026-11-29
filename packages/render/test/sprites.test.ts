import { describe, expect, it } from 'vitest';
import { PALETTE, RESOLUTIONS, SPRITES, buildSprite, getSprite } from '../src/index.js';

describe('스프라이트 해상도', () => {
  it('모든 스프라이트가 모든 해상도에서 n x n 프레임을 만든다', () => {
    for (const key of Object.keys(SPRITES)) {
      for (const n of RESOLUTIONS) {
        const frames = buildSprite(key, n);
        const palette = getSprite(key).palette ?? PALETTE;
        expect(frames.length, key).toBeGreaterThan(0);
        for (const f of frames) {
          expect(f.length, `${key}@${n}`).toBe(n * n);
          expect(f.every((c) => c < palette.length), `${key}@${n} 팔레트 밖 색`).toBe(true);
          expect(f.some((c) => c !== 0), `${key}@${n} 빈 그림`).toBe(true);
        }
      }
    }
  });

  it('높은 해상도일수록 지형에 쓰인 픽셀 패턴이 더 세밀하다 (윤곽선 1px 유지)', () => {
    // 나무: 윤곽선 픽셀 비율은 해상도가 높을수록 줄어든다 (선이 1px로 유지되므로)
    const ratio = (n: number) => buildSprite('tree', n)[0]!.filter((c) => c === 1).length / (n * n);
    expect(ratio(32)).toBeLessThan(ratio(16));
    expect(ratio(48)).toBeLessThan(ratio(32));
    expect(ratio(128)).toBeLessThan(ratio(64));
    expect(ratio(256)).toBeLessThan(ratio(128));
  });

  it('사람: 32px 틀의 형태를 유지한 채 확대·축소', () => {
    const solid = (n: number) => buildSprite('knight', n)[0]!.filter((c) => c !== 0).length / (n * n);
    const base = solid(32);
    for (const n of RESOLUTIONS) expect(Math.abs(solid(n) - base), `${n}px`).toBeLessThan(0.08);
  });

  it('같은 입력이면 같은 그림 (결정적)', () => {
    expect(buildSprite('grass', 32)[0]).toEqual(buildSprite('grass', 32)[0]);
  });
});

import { customSprite, setCustomSprites, setSpriteOverrides, spriteVersion } from '../src/index.js';

describe('사용자 에셋', () => {
  it('등록한 에셋으로 기본 스프라이트를 바꿔 그린다', () => {
    const frame = new Uint8Array(24 * 24).fill(1);
    const v0 = spriteVersion();
    setCustomSprites({ my_test: customSprite({ size: 24, palette: [null, '#ff0000'], frames: [frame] }) });
    setSpriteOverrides({ hero: 'my_test' });
    expect(spriteVersion()).toBeGreaterThan(v0);
    expect(buildSprite('hero', 16)[0]).toBe(frame); // 해상도와 무관하게 고정 크기
    expect(buildSprite('my_test', 48)[0]).toHaveLength(24 * 24);
    setSpriteOverrides({});
    expect(buildSprite('hero', 16)[0]).toHaveLength(256);
    setCustomSprites({});
  });
});
