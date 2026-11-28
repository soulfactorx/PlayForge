import { describe, expect, it } from 'vitest';
import { Simulation, SimulationError, type RulepackInput, type ScenarioInput } from '../src/index.js';

const pack: RulepackInput = {
  format: 'playforge-rulepack',
  id: 'mini',
  name: '미니',
  version: '1',
  time: { ticksPerDay: 10 },
  globals: { food: { default: 5, min: 0 }, born: 0, note: '' },
  entityTypes: {
    rabbit: { props: { age: 0, energy: { random: [3, 6], int: true } } },
    carrot: { props: {} },
  },
  rules: [
    { id: 'age', for: 'rabbit', do: ['self.age += 1'] },
    {
      id: 'breed',
      every: 5,
      if: 'count("rabbit") < 4',
      do: ['let r = spawn("rabbit", 1, 1)', 'world.born += 1', 'emit("born", r)'],
    },
    { id: 'on_born', on: 'born', do: ['world.note = "태어남 #" + event.value.id'] },
    { id: 'walk', for: 'rabbit', do: ['move_toward(self, 9, 9)'] },
  ],
  actions: [
    { id: 'feed', label: '먹이 주기', params: { n: { type: 'number', default: 1, min: 1, max: 3, int: true } }, do: ['world.food += params.n'] },
    { id: 'release', label: '방생', for: 'rabbit', if: 'self.age > 2', do: ['destroy(self)'] },
  ],
  goals: [{ id: 'many', label: '토끼 4마리', result: 'win', if: 'count("rabbit") >= 4' }],
};

const scenario: ScenarioInput = {
  format: 'playforge-scenario',
  id: 'meadow',
  name: '들판',
  rulepack: 'mini',
  seed: 7,
  map: { width: 5, height: 5 },
  entities: [{ type: 'rabbit', x: 0, y: 0 }],
};

describe('Simulation', () => {
  it('규칙, 이벤트, 이동(맵 경계), 목표', () => {
    const sim = Simulation.create(pack, scenario);
    sim.step(4);
    const r = sim.entities('rabbit')[0]!;
    expect(r.props.age).toBe(4);
    expect([r.props.x, r.props.y]).toEqual([2, 2]); // 대각선은 축을 번갈아 한 칸씩
    expect(sim.getGlobal('born')).toBe(1); // tick 0에 번식
    expect(sim.getGlobal('note')).toBe('태어남 #2');
    sim.step(100);
    expect(sim.status).toBe('won'); // tick 0, 5, 10에 번식 → 4마리
    expect(sim.outcome).toMatchObject({ goal: 'many', tick: 10 });
    expect([r.props.x, r.props.y]).toEqual([4, 4]); // (9,9)로 가려 하지만 맵은 0~4
    const t = sim.tick;
    sim.step(10);
    expect(sim.tick).toBe(t); // 끝나면 멈춤
  });

  it('명령: 매개변수 범위 적용, 실행 조건, 잘못된 명령', () => {
    const sim = Simulation.create(pack, scenario);
    sim.dispatch({ action: 'feed', params: { n: 99 } });
    sim.step();
    expect(sim.getGlobal('food')).toBe(8); // 최대 3

    const id = sim.entities('rabbit')[0]!.id;
    expect(sim.availableActions(id).find((a) => a.id === 'release')?.available).toBe(false);
    sim.dispatch({ action: 'release', target: id });
    sim.step();
    expect(sim.getEntity(id)).toBeDefined();
    expect(sim.messages.at(-1)?.kind).toBe('warn');

    expect(() => sim.dispatch({ action: 'nope' })).toThrow('알 수 없는 명령');
    expect(() => sim.dispatch({ action: 'release' })).toThrow('대상');
    expect(() => sim.dispatch({ action: 'feed', params: { n: 'x' } })).toThrow('number');
  });

  it('잘못된 시나리오는 모든 문제를 알려준다', () => {
    expect(() =>
      Simulation.create(pack, {
        ...scenario,
        globals: { gold: 1 },
        entities: [{ type: 'fox', x: 0, y: 0 }, { type: 'rabbit', x: 9, y: 0, props: { age: 'old' } }],
      }),
    ).toThrow(/gold[\s\S]*fox[\s\S]*맵[\s\S]*age/);
  });

  it('런타임 오류는 규칙과 틱을 알려준다', () => {
    const bad: RulepackInput = { ...pack, rules: [{ id: 'oops', every: 3, offset: 2, do: ['world.food = world.food / 0'] }] };
    const sim = Simulation.create(bad, scenario);
    sim.step(2);
    expect(() => sim.step()).toThrow(SimulationError);
    expect(() => Simulation.create(bad, scenario).step(3)).toThrow(/rules\[oops\] @ 틱 2/);
  });

  it('속성 종류가 다르면 오류, 엔티티를 속성에 직접 저장 불가', () => {
    const p1: RulepackInput = { ...pack, rules: [{ id: 'x', do: ['world.food = "많이"'] }] };
    expect(() => Simulation.create(p1, scenario).step()).toThrow('number');
    const p2: RulepackInput = { ...pack, rules: [{ id: 'x', do: ['world.born = first("rabbit")'] }] };
    expect(() => Simulation.create(p2, scenario).step()).toThrow('.id');
  });

  it('availableActions는 난수 상태를 바꾸지 않는다', () => {
    const p: RulepackInput = {
      ...pack,
      actions: [{ id: 'gamble', label: '도박', if: 'chance(0.5)', do: [] }],
    };
    const a = Simulation.create(p, scenario);
    const b = Simulation.create(p, scenario);
    for (let i = 0; i < 20; i++) a.availableActions();
    a.step(30);
    b.step(30);
    expect(a.stateHash()).toBe(b.stateHash());
  });
});
