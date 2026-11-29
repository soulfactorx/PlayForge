import { describe, expect, it } from 'vitest';
import {
  ANIMS, DIRECTIONS, EARS, HAIR_STYLES, HATS, ITEMS, OUTFITS, TAILS, WINGS, EYES,
  GENDERS, BODIES, BROWS, NOSES, MOUTHS, BEARDS, GLASSES,
  buildCharacter, characterSprite, randomCharacter, type CharacterSpec,
} from '../src/index.js';

const solid = (f: Uint8Array) => f.filter((c) => c !== 0).length;
const width = (f: Uint8Array) => {
  let lo = 32;
  let hi = -1;
  for (let i = 0; i < f.length; i++) if (f[i]) {
    lo = Math.min(lo, i % 32);
    hi = Math.max(hi, i % 32);
  }
  return hi - lo + 1;
};

describe('캐릭터 틀 라이브러리', () => {
  it('4방향 x 대기·걷기·행동 프레임을 만든다', () => {
    const sheet = buildCharacter({});
    for (const a of Object.keys(ANIMS)) {
      for (const d of DIRECTIONS) {
        const fs = sheet.anims[`${a}_${d}`]!;
        expect(fs.length, `${a}_${d}`).toBe(a === 'idle' ? 2 : a === 'walk' ? 4 : 3);
        for (const f of fs) {
          expect(f).toHaveLength(32 * 32);
          expect(solid(f)).toBeGreaterThan(150);
          expect(Math.max(...f)).toBeLessThan(sheet.palette.length);
        }
      }
    }
  });

  it('오른쪽은 왼쪽의 좌우 반전', () => {
    const sheet = buildCharacter({ item: 'sword', tail: 'fox' });
    const l = sheet.anims['walk_left']![1]!;
    const r = sheet.anims['walk_right']![1]!;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) expect(r[y * 32 + x]).toBe(l[y * 32 + 31 - x]);
  });

  it('모든 부위 옵션이 그림을 만들고, 옵션마다 결과가 달라진다', () => {
    const groups: [keyof CharacterSpec, object][] = [
      ['hairStyle', HAIR_STYLES], ['hat', HATS], ['ears', EARS], ['outfit', OUTFITS],
      ['item', ITEMS], ['wings', WINGS], ['tail', TAILS], ['eyeStyle', EYES],
      ['gender', GENDERS], ['body', BODIES], ['brows', BROWS], ['nose', NOSES], ['mouth', MOUTHS],
      ['beard', BEARDS], ['glasses', GLASSES],
    ];
    for (const [k, opts] of groups) {
      const seen = new Set<string>();
      for (const v of Object.keys(opts)) {
        const sheet = buildCharacter({ [k]: v } as Partial<CharacterSpec>);
        const all = Object.values(sheet.anims).flat();
        expect(all.every((f) => solid(f) > 100), `${String(k)}=${v}`).toBe(true);
        seen.add(Object.values(sheet.anims).map((fs) => fs.map((f) => f.join('')).join('|')).join('/'));
      }
      expect(seen.size, `${String(k)} 옵션들이 서로 다른 그림이어야 함`).toBe(Object.keys(opts).length);
    }
  });

  it('날개는 몸보다 넓게, 꼬리는 옆으로 삐져나온다', () => {
    const plain = buildCharacter({}).anims['idle_down']![0]!;
    expect(width(buildCharacter({ wings: 'angel' }).anims['idle_down']![0]!)).toBeGreaterThan(width(plain) + 6);
    expect(width(buildCharacter({ tail: 'cat' }).anims['idle_left']![0]!))
      .toBeGreaterThan(width(buildCharacter({}).anims['idle_left']![0]!));
  });

  it('체형: 어린이는 작고, 건장한 체형은 넓다', () => {
    const f = (body: string) => buildCharacter({ body } as Partial<CharacterSpec>).anims['idle_down']![0]!;
    const top = (x: Uint8Array) => [...Array(32).keys()].find((y) => x.slice(y * 32, y * 32 + 32).some(Boolean))!;
    expect(top(f('child'))).toBeGreaterThan(top(f('normal')));
    expect(width(f('sturdy'))).toBeGreaterThanOrEqual(width(f('normal')));
    expect(solid(f('sturdy'))).toBeGreaterThan(solid(f('slim')));
  });

  it('걷기 프레임은 서로 다르다 (실제로 움직인다)', () => {
    const fs = buildCharacter({}).anims['walk_down']!;
    expect(new Set(fs.map((f) => f.join(''))).size).toBe(4);
    const side = buildCharacter({}).anims['walk_left']!;
    expect(new Set(side.map((f) => f.join(''))).size).toBe(4);
  });

  it('행동: 소지품이 회전한다 (휘두르기 프레임이 다르다)', () => {
    const fs = buildCharacter({ item: 'sword' }).anims['action_down']!;
    expect(new Set(fs.map((f) => f.join(''))).size).toBe(3);
  });

  it('무작위 캐릭터: 같은 seed면 같고, 팔레트는 64색 이하', () => {
    expect(randomCharacter(7)).toEqual(randomCharacter(7));
    for (let i = 1; i <= 40; i++) expect(buildCharacter(randomCharacter(i)).palette.length).toBeLessThanOrEqual(64);
  });

  it('스프라이트: 모든 해상도에서 방향별 애니메이션', () => {
    const def = characterSprite({ wings: 'bat', item: 'staff' });
    for (const n of [8, 16, 24, 32, 64, 256]) {
      const anims = def.buildAnims!(n);
      expect(anims['walk_up']![0]).toHaveLength(n * n);
      expect(Object.keys(anims)).toHaveLength(12);
    }
  });
});
