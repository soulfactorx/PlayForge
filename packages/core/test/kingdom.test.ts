/**
 * 2단계: 국가 운영 룰팩. 아바타 모드(player), 타일 판정, 신분 상승을 헤드리스로 검증한다.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Simulation, compileRulepack, withJosa } from '../src/index.js';
import { kingdomBot, runWithBot } from '../../../tools/bots.js';

const load = (p: string) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8'));
const rulepack = compileRulepack(load('../../../packs/kingdom/rulepack.json'));
const scenario = load('../../../packs/kingdom/scenarios/crown-road.json');
const DAY = 24;

describe('국가 운영 룰팩 (헤드리스)', () => {
  it('플레이어 아바타와 타일맵이 연결된다', () => {
    const sim = Simulation.create(rulepack, scenario);
    expect(sim.avatar?.props.name).toBe('아린');
    expect(sim.tileAt(1, 12)).toBe('water');
    expect(sim.tiles).toHaveLength(16);
  });

  it('걷기: 길은 지나가고 물·숲은 막힌다', () => {
    const sim = Simulation.create(rulepack, scenario);
    const me = sim.avatar!;
    sim.dispatch({ action: 'walk', target: me.id, params: { dx: 0, dy: 1 } });
    sim.step();
    expect([me.props.x, me.props.y]).toEqual([12, 4]);

    const s2 = Simulation.create(rulepack, { ...scenario, entities: scenario.entities.map((e: { props: { name?: string } }) =>
      e.props.name === '아린' ? { ...e, x: 5, y: 12 } : e) });
    const me2 = s2.avatar!;
    s2.dispatch({ action: 'walk', target: me2.id, params: { dx: -1, dy: 0 } }); // (4,12)는 물
    s2.step();
    expect([me2.props.x, me2.props.y]).toEqual([5, 12]);
  });

  it('avatarOnly 명령은 다른 인물에게 쓸 수 없다', () => {
    const sim = Simulation.create(rulepack, scenario);
    const npc = sim.entities('person').find((e) => e.id !== sim.avatar!.id)!;
    expect(() => sim.dispatch({ action: 'work', target: npc.id })).toThrow('플레이어 자신');
    expect(sim.availableActions(npc.id).some((a) => a.id === 'work')).toBe(false);
    expect(sim.availableActions(sim.avatar!.id).some((a) => a.id === 'work')).toBe(true);
  });

  it('아무것도 안 하면 주인 없는 영지를 경쟁 가문이 차지한다', () => {
    const sim = Simulation.create(rulepack, scenario);
    runWithBot(sim, 40 * DAY);
    const north = sim.entities('fief').find((f) => f.props.name === '서리골')!;
    expect(north.props.owner).not.toBe(0);
    expect(sim.messages.some((m) => m.text.includes('서리골을 차지했습니다'))).toBe(true);
  });

  it('평민 → 기사 → 영주 → 국왕: 300일 안에 왕좌에 오를 수 있다', () => {
    const sim = Simulation.create(rulepack, scenario);
    runWithBot(sim, 300 * DAY, kingdomBot);
    const titles = sim.messages.map((m) => m.text);
    expect(titles.some((t) => t.includes('기사로 서임'))).toBe(true);
    expect(titles.some((t) => t.includes('영주가 되었습니다'))).toBe(true);
    expect(sim.status).toBe('won');
    expect(sim.outcome?.goal).toBe('crowned');
    expect(sim.avatar?.props.title).toBe('국왕');
  });

  it('결정성: 저장 후 이어서 진행해도 같다', () => {
    const a = Simulation.create(rulepack, scenario);
    runWithBot(a, 20 * DAY, kingdomBot);
    const b = Simulation.create(rulepack, scenario);
    runWithBot(b, 10 * DAY, kingdomBot);
    const c = Simulation.load(rulepack, scenario, JSON.parse(JSON.stringify(b.save())));
    expect(c.avatar?.id).toBe(a.avatar?.id);
    runWithBot(c, 10 * DAY, kingdomBot);
    expect(c.stateHash()).toBe(a.stateHash());
  });
});

describe('josa', () => {
  it('받침에 맞는 조사', () => {
    expect(withJosa('아르덴가', '이/가')).toBe('아르덴가가');
    expect(withJosa('서리골', '을/를')).toBe('서리골을');
    expect(withJosa('하젤 마을', '은/는')).toBe('하젤 마을은');
    expect(withJosa('서울', '으로/로')).toBe('서울로');
    expect(withJosa('왕도', '으로/로')).toBe('왕도로');
    expect(withJosa('ABC', '이/가')).toBe('ABC이(가)');
  });
});
