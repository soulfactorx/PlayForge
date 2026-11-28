import { describe, expect, it } from 'vitest';
import { CompileError, compileRulepack, type RulepackInput } from '../src/index.js';

const base = (over: Partial<RulepackInput> = {}): RulepackInput => ({
  format: 'playforge-rulepack',
  id: 'test',
  name: '테스트',
  version: '0.0.1',
  globals: { food: 10 },
  entityTypes: { citizen: { props: { hunger: 0 } } },
  ...over,
});

function diagnostics(over: Partial<RulepackInput>): string[] {
  try {
    compileRulepack(base(over));
  } catch (e) {
    if (e instanceof CompileError) return e.diagnostics.map((d) => `${d.path}: ${d.message}`);
    throw e;
  }
  return [];
}

describe('룰팩 컴파일·정적 검사', () => {
  it('올바른 룰팩은 통과', () => {
    const pack = compileRulepack(
      base({
        rules: [
          {
            id: 'eat',
            for: 'citizen',
            if: 'self.hunger > 5 and world.food > 0',
            do: ['self.hunger = 0', 'world.food -= 1', { if: 'world.food == 0', do: ['emit("famine")'] }],
          },
          { id: 'famine_log', on: 'famine', do: ['log("기근: " + event.name)'] },
        ],
      }),
    );
    expect(pack.tickRules).toHaveLength(1);
    expect(pack.eventRules.get('famine')).toHaveLength(1);
  });

  it('스키마 오류', () => {
    expect(diagnostics({ id: '잘못된 id' } as never)[0]).toContain('id');
  });

  it('없는 전역 값·속성·타입·함수를 잡는다', () => {
    const d = diagnostics({
      rules: [
        {
          id: 'r',
          for: 'citizen',
          if: 'world.gold > 0 and self.thirst > 1',
          do: ['spawn("dragon")', 'explode()'],
        },
      ],
    });
    expect(d.join('\n')).toMatch(/world\.gold/);
    expect(d.join('\n')).toMatch(/thirst/);
    expect(d.join('\n')).toMatch(/dragon/);
    expect(d.join('\n')).toMatch(/explode/);
  });

  it('조건식에서 세계를 바꾸는 함수는 금지', () => {
    const d = diagnostics({ rules: [{ id: 'r', if: 'spawn("citizen") != null', do: [] }] });
    expect(d[0]).toContain('조건식');
  });

  it('it은 집계 함수 안에서만, self는 for 규칙에서만', () => {
    const d = diagnostics({
      rules: [
        { id: 'a', if: 'count("citizen", it.hunger > 3) > 0', do: [] },
        { id: 'b', if: 'it.hunger > 0', do: [] },
        { id: 'c', do: ['self.hunger = 1'] },
      ],
    });
    expect(d).toHaveLength(2);
    expect(d[0]).toContain('rules[b]');
    expect(d[1]).toContain('rules[c]');
  });

  it('읽기 전용 값과 선언되지 않은 변수에 대입 금지', () => {
    const d = diagnostics({
      rules: [{ id: 'r', for: 'citizen', do: ['self.id = 3', 'time.tick = 0', 'x = 1', 'let world = 1'] }],
    });
    expect(d).toHaveLength(4);
  });

  it('let으로 만든 엔티티 변수의 속성도 검사', () => {
    const d = diagnostics({
      rules: [{ id: 'r', do: ['let c = spawn("citizen")', 'c.hunger = 3', 'c.mood = 1'] }],
    });
    expect(d).toHaveLength(1);
    expect(d[0]).toContain('mood');
  });

  it('중복 id와 구문 오류를 모두 모아서 보고', () => {
    const d = diagnostics({
      rules: [
        { id: 'r', if: '1 +', do: [] },
        { id: 'r', do: ['world.food = = 1'] },
      ],
    });
    expect(d.length).toBeGreaterThanOrEqual(3);
  });
});
