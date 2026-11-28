import type { AssignOp, Expr, Stmt } from './ast.js';

/** 런타임 오류 (0으로 나누기, 없는 속성 등). 시뮬레이션이 규칙 id를 붙여 다시 던진다. */
export class ExprRuntimeError extends Error {
  constructor(
    message: string,
    readonly pos: number,
  ) {
    super(message);
    this.name = 'ExprRuntimeError';
  }
}

export type Prim = number | string | boolean | null;

/** 식에서 다룰 수 있는 객체: 엔티티나 world/time 같은 레코드. */
export interface Ref {
  readonly kind: 'entity' | 'record';
  /** 엔티티면 id. 동등 비교에 쓴다. */
  readonly id?: number;
  readonly name: string;
  get(prop: string, pos: number): Value;
  set(prop: string, v: Value, pos: number): void;
}

export type Value = Prim | Ref;

export function isRef(v: Value): v is Ref {
  return typeof v === 'object' && v !== null;
}

export function truthy(v: Value): boolean {
  return !(v === false || v === null || v === 0 || v === '');
}

export function describe(v: Value): string {
  if (v === null) return 'null';
  if (isRef(v)) return v.kind === 'entity' ? `${v.name}#${v.id}` : v.name;
  if (typeof v === 'string') return JSON.stringify(v);
  return String(v);
}

export function toNum(v: Value, pos: number, what = '값'): number {
  if (typeof v !== 'number') throw new ExprRuntimeError(`${what}이(가) 숫자가 아닙니다: ${describe(v)}`, pos);
  if (!Number.isFinite(v)) throw new ExprRuntimeError(`${what}이(가) 유한한 숫자가 아닙니다`, pos);
  return v;
}

export function equals(a: Value, b: Value): boolean {
  if (isRef(a) || isRef(b)) {
    if (!isRef(a) || !isRef(b)) return false;
    return a.kind === b.kind && a.name === b.name && a.id === b.id;
  }
  return a === b;
}

export class Scope {
  private readonly vars = new Map<string, Value>();

  constructor(private readonly parent?: Scope) {}

  child(): Scope {
    return new Scope(this);
  }

  define(name: string, v: Value): this {
    this.vars.set(name, v);
    return this;
  }

  lookup(name: string, pos: number): Value {
    if (this.vars.has(name)) return this.vars.get(name)!;
    if (this.parent) return this.parent.lookup(name, pos);
    throw new ExprRuntimeError(`알 수 없는 이름 '${name}'`, pos);
  }

  assign(name: string, v: Value, pos: number): void {
    if (this.vars.has(name)) {
      this.vars.set(name, v);
      return;
    }
    if (this.parent) return this.parent.assign(name, v, pos);
    throw new ExprRuntimeError(`선언되지 않은 변수 '${name}'`, pos);
  }
}

/** 함수 호출을 처리하는 쪽(시뮬레이션). 인자는 지연 평가할 수 있게 식 그대로 넘긴다. */
export interface CallHost {
  call(name: string, args: Expr[], scope: Scope, pos: number): Value;
}

export function evaluate(e: Expr, scope: Scope, host: CallHost): Value {
  switch (e.k) {
    case 'num':
    case 'str':
    case 'bool':
      return e.v;
    case 'null':
      return null;
    case 'id':
      return scope.lookup(e.name, e.pos);
    case 'member': {
      const obj = evaluate(e.obj, scope, host);
      if (!isRef(obj)) throw new ExprRuntimeError(`${describe(obj)}에는 속성 '${e.prop}'이(가) 없습니다`, e.pos);
      return obj.get(e.prop, e.pos);
    }
    case 'call':
      return host.call(e.callee, e.args, scope, e.pos);
    case 'unary': {
      const v = evaluate(e.arg, scope, host);
      return e.op === 'not' ? !truthy(v) : -toNum(v, e.pos);
    }
    case 'cond':
      return truthy(evaluate(e.test, scope, host))
        ? evaluate(e.then, scope, host)
        : evaluate(e.else, scope, host);
    case 'bin':
      return evalBin(e, scope, host);
  }
}

function evalBin(e: Expr & { k: 'bin' }, scope: Scope, host: CallHost): Value {
  if (e.op === 'and') return truthy(evaluate(e.l, scope, host)) && truthy(evaluate(e.r, scope, host));
  if (e.op === 'or') return truthy(evaluate(e.l, scope, host)) || truthy(evaluate(e.r, scope, host));
  const l = evaluate(e.l, scope, host);
  const r = evaluate(e.r, scope, host);
  switch (e.op) {
    case '==':
      return equals(l, r);
    case '!=':
      return !equals(l, r);
    case '+':
      if (typeof l === 'string' || typeof r === 'string') return textOf(l) + textOf(r);
      return toNum(l, e.pos) + toNum(r, e.pos);
    case '-':
      return toNum(l, e.pos) - toNum(r, e.pos);
    case '*':
      return toNum(l, e.pos) * toNum(r, e.pos);
    case '/':
    case '%': {
      const d = toNum(r, e.pos);
      if (d === 0) throw new ExprRuntimeError('0으로 나눌 수 없습니다', e.pos);
      return e.op === '/' ? toNum(l, e.pos) / d : toNum(l, e.pos) % d;
    }
    case '<':
    case '<=':
    case '>':
    case '>=': {
      if (typeof l === 'string' && typeof r === 'string') return compare(e.op, l, r);
      return compare(e.op, toNum(l, e.pos), toNum(r, e.pos));
    }
  }
}

function compare<T extends number | string>(op: '<' | '<=' | '>' | '>=', a: T, b: T): boolean {
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
}

/** 로그용 문자열 변환: 소수는 둘째 자리까지. */
export function textOf(v: Value): string {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  if (typeof v === 'string') return v;
  return describe(v);
}

export function execute(stmt: Stmt, scope: Scope, host: CallHost): void {
  switch (stmt.k) {
    case 'let':
      scope.define(stmt.name, evaluate(stmt.value, scope, host));
      return;
    case 'call':
      evaluate(stmt.call, scope, host);
      return;
    case 'assign': {
      const t = stmt.target;
      const rhs = evaluate(stmt.value, scope, host);
      if (t.k === 'id') {
        const cur = stmt.op === '=' ? null : scope.lookup(t.name, t.pos);
        scope.assign(t.name, combine(stmt.op, cur, rhs, stmt.pos), t.pos);
        return;
      }
      if (t.k !== 'member') throw new ExprRuntimeError('잘못된 대입 대상', stmt.pos);
      const obj = evaluate(t.obj, scope, host);
      if (!isRef(obj)) throw new ExprRuntimeError(`${describe(obj)}에 '${t.prop}'을(를) 쓸 수 없습니다`, t.pos);
      const cur = stmt.op === '=' ? null : obj.get(t.prop, t.pos);
      obj.set(t.prop, combine(stmt.op, cur, rhs, stmt.pos), t.pos);
      return;
    }
  }
}

function combine(op: AssignOp, cur: Value, rhs: Value, pos: number): Value {
  switch (op) {
    case '=':
      return rhs;
    case '+=':
      if (typeof cur === 'string') return cur + textOf(rhs);
      return toNum(cur, pos) + toNum(rhs, pos);
    case '-=':
      return toNum(cur, pos) - toNum(rhs, pos);
    case '*=':
      return toNum(cur, pos) * toNum(rhs, pos);
    case '/=': {
      const d = toNum(rhs, pos);
      if (d === 0) throw new ExprRuntimeError('0으로 나눌 수 없습니다', pos);
      return toNum(cur, pos) / d;
    }
  }
}
