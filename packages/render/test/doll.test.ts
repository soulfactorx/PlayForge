import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RECIPE, DOLL_ANIMS, PRESETS, SLOTS, buildDoll, dollFrame, getPart, listParts, partFromJson, partToJson,
  randomRecipe, recipeFromJson, setFromJson, type Recipe,
} from '../src/index.js';

const filled = (px: Uint8Array) => px.reduce((n, v) => n + (v ? 1 : 0), 0);

describe('파츠 라이브러리', () => {
  it('자리마다 파츠가 있고 ID가 겹치지 않는다', () => {
    const all = listParts();
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    for (const s of SLOTS) expect(listParts(s).length, s).toBeGreaterThan(0);
    expect(all.length).toBeGreaterThan(120);
  });

  it('모든 파츠가 레이어를 가진다', () => {
    for (const p of listParts()) expect(p.layers.length, p.id).toBeGreaterThan(0);
  });

  it('프리셋이 쓰는 파츠가 모두 있다', () => {
    for (const pr of PRESETS) for (const id of Object.values(pr.recipe.parts)) if (id) expect(getPart(id), `${pr.id}: ${id}`).toBeDefined();
  });
});

describe('조합 → 프레임', () => {
  const sheet = buildDoll(DEFAULT_RECIPE);

  it('모든 동작 x 4방향, 32x32', () => {
    for (const name of Object.keys(DOLL_ANIMS)) {
      for (const d of ['down', 'up', 'left', 'right']) {
        const fs = sheet.anims[`${name}_${d}`]!;
        expect(fs, `${name}_${d}`).toBeDefined();
        expect(fs.length).toBe(DOLL_ANIMS[name as keyof typeof DOLL_ANIMS].front.length);
        for (const f of fs) {
          expect(f.length).toBe(32 * 32);
          expect(filled(f)).toBeGreaterThan(150);
        }
      }
    }
    expect(sheet.anims['action_down']).toBe(sheet.anims['attack_slash_down']);
  });

  it('오른쪽은 왼쪽의 좌우 반전', () => {
    const l = sheet.anims['walk_left']![0]!;
    const r = sheet.anims['walk_right']![0]!;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) expect(r[y * 32 + x]).toBe(l[y * 32 + 31 - x]);
  });

  it('같은 조합이면 같은 결과, 파츠를 바꾸면 달라진다', () => {
    const a = dollFrame(DEFAULT_RECIPE, 'idle', 'down').px;
    expect(dollFrame(DEFAULT_RECIPE, 'idle', 'down').px).toEqual(a);
    const b = dollFrame({ ...DEFAULT_RECIPE, parts: { ...DEFAULT_RECIPE.parts, hat: 'hat.wizard' } }, 'idle', 'down').px;
    expect(b).not.toEqual(a);
  });

  it('무기에 따라 공격 동작이 바뀐다', () => {
    const bow = buildDoll({ ...DEFAULT_RECIPE, parts: { ...DEFAULT_RECIPE.parts, weapon: 'weapon.bow' } }, ['attack']);
    expect(Object.keys(bow.anims)).toContain('attack_bow_left');
    expect(bow.anims['attack_left']).toBe(bow.anims['attack_bow_left']);
  });

  it('색만 바꾸면 모양은 같다', () => {
    const r2: Recipe = { ...DEFAULT_RECIPE, colors: { ...DEFAULT_RECIPE.colors, slots: { top: { p: '#c8403c' } } } };
    const a = dollFrame(DEFAULT_RECIPE, 'idle', 'down');
    const b = dollFrame(r2, 'idle', 'down');
    expect(b.px.map((v) => (v ? 1 : 0))).toEqual(a.px.map((v) => (v ? 1 : 0)));
    expect(b.palette).not.toEqual(a.palette);
  });

  it('모든 파츠를 입혀도 그려진다', () => {
    for (const p of listParts()) {
      const r: Recipe = { ...DEFAULT_RECIPE, parts: { ...DEFAULT_RECIPE.parts, [p.slot]: p.id } };
      for (const d of ['down', 'left', 'up'] as const) expect(filled(dollFrame(r, 'walk', d, 1).px), p.id).toBeGreaterThan(150);
    }
  });
});

describe('무작위 · 저장', () => {
  it('잠근 자리는 그대로, 같은 seed면 같은 결과', () => {
    const a = randomRecipe(42, { locked: { hat: 'hat.crown', weapon: null } });
    expect(a.parts.hat).toBe('hat.crown');
    expect(a.parts.weapon).toBeNull();
    expect(randomRecipe(42, { locked: { hat: 'hat.crown', weapon: null } })).toEqual(a);
    expect(randomRecipe(43)).not.toEqual(randomRecipe(44));
  });

  it('꼬리표 필터: 맞는 파츠 (또는 기본 파츠)만', () => {
    for (let s = 1; s < 30; s++) {
      const r = randomRecipe(s, { tags: ['판타지'] });
      for (const [slot, id] of Object.entries(r.parts)) {
        if (!id || slot === 'body') continue;
        const p = getPart(id)!;
        expect(p.tags.some((t) => t === '판타지' || t === '기본'), `${id}`).toBe(true);
      }
    }
  });

  it('파츠 JSON 왕복', () => {
    const p = getPart('hat.wizard')!;
    const back = partFromJson(JSON.parse(JSON.stringify(partToJson(p))));
    expect(back.layers.map((l) => Array.from(l.px))).toEqual(p.layers.map((l) => Array.from(l.px)));
    expect(back.colors).toEqual(p.colors);
    expect(() => partFromJson({ id: 'x', name: 'x', slot: 'nope', layers: [] })).toThrow();
  });

  it('조합·세트 JSON', () => {
    expect(recipeFromJson(JSON.parse(JSON.stringify(PRESETS[0]!.recipe)))).toEqual({ ...PRESETS[0]!.recipe, colors: { ...PRESETS[0]!.recipe.colors, slots: PRESETS[0]!.recipe.colors.slots ?? {} } });
    const set = setFromJson({ format: 'playforge-doll-set', version: 1, parts: [partToJson(getPart('hat.crown')!)], presets: [{ id: 'a', name: 'A', tags: [], recipe: DEFAULT_RECIPE }] });
    expect(set.parts[0]!.custom).toBe(true);
    expect(set.presets[0]!.name).toBe('A');
    expect(() => setFromJson({ format: 'other' })).toThrow();
  });
});
