import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Simulation, compileRulepack } from '../src/index.js';
import { cafeBot, runWithBot } from '../../../tools/bots.js';

const load = (p: string) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8'));

describe('화면 효과 vfx()', () => {
  it('판매하면 손님 위치에 동전 효과를 요청하고, 꺼내면 비워진다', () => {
    const sim = Simulation.create(compileRulepack(load('../../../packs/cafe/rulepack.json')), load('../../../packs/cafe/scenarios/first-cafe.json'));
    runWithBot(sim, 300, cafeBot);
    const got = sim.drainVfx();
    const coins = got.filter((v) => v.id === 'ui/coin-collect');
    expect(coins.length).toBeGreaterThan(0);
    expect(coins.length).toBeLessThanOrEqual(64);
    expect(typeof coins[0]!.x).toBe('number');
    expect(coins[0]!.entity).toBeGreaterThan(0);
    expect(sim.drainVfx()).toHaveLength(0);
  });

  it('효과는 게임 상태를 바꾸지 않는다 (같은 해시)', () => {
    const pack = load('../../../packs/cafe/rulepack.json');
    const scenario = load('../../../packs/cafe/scenarios/first-cafe.json');
    const withFx = Simulation.create(compileRulepack(pack), scenario);
    // vfx 문장만 뺀 룰팩
    const strip = (v: unknown): unknown =>
      Array.isArray(v) ? v.filter((x) => !(typeof x === 'string' && x.startsWith('vfx('))).map(strip)
        : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v;
    const noFx = Simulation.create(compileRulepack(strip(pack) as typeof pack), scenario);
    runWithBot(withFx, 600, cafeBot);
    runWithBot(noFx, 600, cafeBot);
    expect(withFx.stateHash()).toBe(noFx.stateHash());
  });

  it('잘못된 인자는 규칙 검사에서 걸린다', () => {
    expect(() => compileRulepack({ ...load('../../../packs/cafe/rulepack.json'), rules: [{ id: 'x', every: 1, do: ['vfx()'] }] })).toThrow();
  });
});
