/**
 * 1단계 통과 기준: "룰팩 1개가 헤드리스로 실행"
 * 카페 룰팩을 화면 없이 여러 날 돌리고, 결정성·저장·리플레이를 확인한다.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Simulation, compileRulepack } from '../src/index.js';
import { cafeBot, runWithBot } from '../../../tools/bots.js';

const load = (p: string) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8'));
const rulepack = compileRulepack(load('../../../packs/cafe/rulepack.json'));
const scenario = load('../../../packs/cafe/scenarios/first-cafe.json');
const DAY = 600;

describe('카페 룰팩 (헤드리스)', () => {
  it('3일 동안 오류 없이 운영되고 장사가 된다', () => {
    const sim = Simulation.create(rulepack, scenario);
    runWithBot(sim, 3 * DAY, cafeBot);
    expect(sim.status).not.toBe('lost');
    expect(sim.getGlobal('served')).toBeGreaterThan(150);
    expect(sim.messages.filter((m) => m.text.includes('일차 마감'))).toHaveLength(3);
    expect(sim.entities('barista').length).toBeGreaterThanOrEqual(1);
  });

  it('아무것도 안 하면 재고가 떨어져 손님을 잃는다', () => {
    const sim = Simulation.create(rulepack, scenario);
    runWithBot(sim, 3 * DAY);
    expect(sim.getGlobal('beans')).toBe(0);
    expect(sim.getGlobal('lost') as number).toBeGreaterThan(0);
  });

  it('충분히 운영하면 목표(자금 1,000)를 달성한다', () => {
    const sim = Simulation.create(rulepack, scenario);
    runWithBot(sim, 30 * DAY, cafeBot);
    expect(sim.status).toBe('won');
    expect(sim.outcome?.goal).toBe('rich');
  });

  it('같은 시드 + 같은 명령 = 같은 결과 (결정성)', () => {
    const a = Simulation.create(rulepack, scenario);
    const b = Simulation.create(rulepack, scenario);
    runWithBot(a, 2 * DAY, cafeBot);
    runWithBot(b, 2 * DAY, cafeBot);
    expect(a.stateHash()).toBe(b.stateHash());

    const other = Simulation.create(rulepack, { ...scenario, seed: 1 });
    runWithBot(other, 2 * DAY, cafeBot);
    expect(other.stateHash()).not.toBe(a.stateHash());
  });

  it('저장 → 불러오기 후 이어서 돌려도 결과가 같다', () => {
    const straight = Simulation.create(rulepack, scenario);
    runWithBot(straight, 2 * DAY, cafeBot);

    const first = Simulation.create(rulepack, scenario);
    runWithBot(first, DAY + 123, cafeBot);
    const save = JSON.parse(JSON.stringify(first.save())); // 파일로 썼다 읽은 것처럼
    const resumed = Simulation.load(rulepack, scenario, save);
    runWithBot(resumed, DAY - 123, cafeBot);

    expect(resumed.tick).toBe(straight.tick);
    expect(resumed.stateHash()).toBe(straight.stateHash());
  });

  it('명령 기록만으로 리플레이가 재현된다', () => {
    const sim = Simulation.create(rulepack, scenario);
    runWithBot(sim, 2 * DAY, cafeBot);
    expect(sim.commandLog.length).toBeGreaterThan(0);
    const replayed = Simulation.replay(rulepack, scenario, [...sim.commandLog], sim.tick);
    expect(replayed.stateHash()).toBe(sim.stateHash());
  });

  it('성능: 하루(600틱)를 100ms 안에', () => {
    const sim = Simulation.create(rulepack, scenario);
    const t = performance.now();
    runWithBot(sim, DAY, cafeBot);
    expect(performance.now() - t).toBeLessThan(100);
  });
});
