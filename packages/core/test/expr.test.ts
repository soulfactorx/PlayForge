import { describe, expect, it } from 'vitest';
import { ExprSyntaxError, parseExpr, parseStatement } from '../src/index.js';
import { Scope, evaluate, execute, type CallHost } from '../src/expr/evaluate.js';

const host: CallHost = {
  call(name, args, scope) {
    if (name === 'max') return Math.max(...args.map((a) => evaluate(a, scope, host) as number));
    throw new Error(name);
  },
};

const run = (src: string, vars: Record<string, number | string> = {}) => {
  const s = new Scope();
  for (const [k, v] of Object.entries(vars)) s.define(k, v);
  return evaluate(parseExpr(src), s, host);
};

describe('식 파서·평가기', () => {
  it('연산자 우선순위', () => {
    expect(run('1 + 2 * 3')).toBe(7);
    expect(run('(1 + 2) * 3')).toBe(9);
    expect(run('-2 * 3 + 10 % 4')).toBe(-4);
    expect(run('1 < 2 and 3 > 4 or not false')).toBe(true);
    expect(run('a > 1 ? "큼" : "작음"', { a: 5 })).toBe('큼');
  });

  it('문자열 결합과 숫자 표시', () => {
    expect(run('"판매 " + n + "잔"', { n: 3 })).toBe('판매 3잔');
    expect(run('"" + 1 / 3')).toBe('0.33');
  });

  it('and/or는 단락 평가', () => {
    expect(run('false and 1 / 0 > 0')).toBe(false);
    expect(run('true or 1 / 0 > 0')).toBe(true);
  });

  it('함수 호출', () => {
    expect(run('max(1, x, 3)', { x: 9 })).toBe(9);
  });

  it('0으로 나누면 런타임 오류', () => {
    expect(() => run('1 / 0')).toThrow('0으로 나눌 수 없습니다');
  });

  it('구문 오류는 위치를 알려준다', () => {
    expect(() => parseExpr('1 +')).toThrow(ExprSyntaxError);
    expect(() => parseExpr('a < b < c')).toThrow('연결할 수 없습니다');
    expect(() => parseExpr('"닫히지 않음')).toThrow('닫히지 않았습니다');
    expect(() => parseExpr('a.b()')).toThrow('함수 이름에만');
    try {
      parseExpr('1 + # 2');
    } catch (e) {
      expect((e as ExprSyntaxError).pos).toBe(4);
    }
  });

  it('문장: let, 복합 대입, 호출만 허용', () => {
    const s = new Scope();
    execute(parseStatement('let a = 2'), s, host);
    execute(parseStatement('a += 3'), s, host);
    execute(parseStatement('a *= 2'), s, host);
    expect(s.lookup('a', 0)).toBe(10);
    expect(() => parseStatement('1 + 2')).toThrow('대입');
    expect(() => parseStatement('a + 1 = 3')).toThrow('대입은');
  });
});
