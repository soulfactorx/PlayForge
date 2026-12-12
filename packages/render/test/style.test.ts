import { describe, expect, it, afterEach } from 'vitest';
import {
  DEFAULT_RECIPE, PALETTE_PRESETS, buildDoll, dollFrame, gamePalette, paletteRamp, parsePaletteText, rgbToOklab, hexToRgb,
  setGamePalette, setOutlineStyle, snapColor,
} from '../src/index.js';

const L = (hex: string) => rgbToOklab(hexToRgb(hex))[0];

describe('게임 팔레트', () => {
  afterEach(() => setGamePalette(null));

  it('정하면 모든 캐릭터 색이 팔레트 안의 색이 된다', () => {
    const pico = PALETTE_PRESETS.find((p) => p.id === 'pico8')!.colors!;
    setGamePalette(pico);
    const f = dollFrame(DEFAULT_RECIPE, 'walk', 'down', 1);
    const used = new Set(Array.from(f.px).filter(Boolean).map((v) => f.palette[v]));
    for (const c of used) expect(pico).toContain(c);
    expect(gamePalette()).toEqual(pico);
  });

  it('명암 단계는 밝기 순서를 지킨다', () => {
    setGamePalette(PALETTE_PRESETS.find((p) => p.id === 'endesga32')!.colors);
    for (const c of ['#3e6ec8', '#c8403c', '#f2c79a', '#62a84e']) {
      const r = paletteRamp(c);
      expect(L(r.dark)).toBeLessThanOrEqual(L(r.shade));
      expect(L(r.shade)).toBeLessThanOrEqual(L(r.base));
      expect(L(r.base)).toBeLessThanOrEqual(L(r.light));
      expect(L(r.shade)).toBeLessThan(L(r.light));
    }
  });

  it('제한 없음이면 색을 바꾸지 않는다', () => {
    expect(snapColor('#123456')).toBe('#123456');
  });

  it('Lospec .hex 글 읽기', () => {
    expect(parsePaletteText('ff0044\n#68386C\n\nff0044\nnot a color')).toEqual(['#ff0044', '#68386c']);
  });
});

describe('외곽선 · 동작 타이밍', () => {
  afterEach(() => setOutlineStyle('selective'));

  it('선택적 외곽선은 위쪽(빛)과 아래쪽(그늘) 색이 다르다', () => {
    setOutlineStyle('black');
    const black = dollFrame(DEFAULT_RECIPE, 'idle', 'down');
    const blackOutline = new Set(Array.from(black.px).filter(Boolean).map((v) => black.palette[v]));
    setOutlineStyle('selective');
    const sel = dollFrame(DEFAULT_RECIPE, 'idle', 'down');
    const selColors = new Set(Array.from(sel.px).filter(Boolean).map((v) => sel.palette[v]));
    expect(selColors.size).toBeGreaterThan(blackOutline.size);
    // 모양은 같다
    expect(sel.px.map((v) => (v ? 1 : 0))).toEqual(black.px.map((v) => (v ? 1 : 0)));
  });

  it('걷기는 6프레임, 공격 마무리와 대기 깜빡임은 길이가 다르다', () => {
    const s = buildDoll(DEFAULT_RECIPE, ['idle', 'walk', 'attack_slash']);
    expect(s.anims['walk_down']).toHaveLength(6);
    const idle = s.durations['idle']!;
    expect(idle).toHaveLength(4);
    expect(Math.min(...idle)).toBeLessThan(Math.max(...idle));
    const atk = s.durations['attack_slash']!;
    expect(atk[3]!).toBeGreaterThan(atk[0]!);
    // 깜빡임 프레임은 눈이 다르다
    const f0 = s.anims['idle_down']![0]!;
    const f3 = s.anims['idle_down']![3]!;
    expect(Array.from(f3)).not.toEqual(Array.from(f0));
  });
});
