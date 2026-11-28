import type { ZodError } from 'zod';
import type { Expr, Stmt } from './expr/ast.js';
import type { Prim } from './expr/evaluate.js';
import { FUNCTIONS } from './expr/functions.js';
import { ExprSyntaxError, parseExpr, parseStatement } from './expr/parser.js';
import {
  RulepackSchema,
  type Goal,
  type ParamDef,
  type PropDef,
  type Rulepack,
  type StmtSrc,
} from './schema.js';

/** 룰팩·시나리오 검사에서 나온 문제 하나. path는 사람이 읽을 위치 (예: rules[hunger].if) */
export interface Diagnostic {
  path: string;
  message: string;
}

export class CompileError extends Error {
  constructor(readonly diagnostics: Diagnostic[]) {
    super(
      `룰팩 검사 실패 (${diagnostics.length}건)\n` +
        diagnostics.map((d) => `  - ${d.path}: ${d.message}`).join('\n'),
    );
    this.name = 'CompileError';
  }
}

export interface NormProp {
  default: Prim;
  label?: string;
  min?: number;
  max?: number;
  int?: boolean;
  hidden?: boolean;
  random?: [number, number];
  choice?: Prim[];
}

export type CStmt =
  | { k: 'stmt'; stmt: Stmt; src: string }
  | { k: 'if'; test: Expr; src: string; then: CStmt[]; else: CStmt[] };

export interface CRule {
  id: string;
  label: string;
  on: string;
  every?: number;
  offset: number;
  forType?: string;
  test?: Expr;
  do: CStmt[];
  else: CStmt[];
}

export interface CAction {
  id: string;
  label: string;
  avatarOnly?: boolean;
  description?: string;
  forType?: string;
  params: Record<string, ParamDef>;
  test?: Expr;
  do: CStmt[];
}

export interface CGoal {
  id: string;
  label: string;
  result: 'win' | 'lose';
  test: Expr;
}

export interface CEntityType {
  label: string;
  sprite?: string;
  spriteBy?: { prop: string; map: Record<string, string> };
  props: Record<string, NormProp>;
}

export interface CompiledRulepack {
  readonly source: Rulepack;
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly time: { tickLabel: string; ticksPerDay: number };
  readonly globals: Record<string, NormProp>;
  readonly types: Record<string, CEntityType>;
  readonly tickRules: CRule[];
  readonly eventRules: Map<string, CRule[]>;
  readonly actions: Map<string, CAction>;
  readonly goals: CGoal[];
  readonly avatarType?: string;
  readonly ui: Rulepack['ui'];
}

/** 모든 엔티티가 기본으로 가진 속성. id, type은 읽기 전용. */
export const BUILTIN_ENTITY_PROPS = ['id', 'type', 'x', 'y'] as const;
export const TIME_PROPS = ['tick', 'day', 'tick_of_day', 'ticks_per_day'] as const;
const ROOT_NAMES = new Set(['world', 'time', 'self', 'params', 'event', 'it', 'player']);

export function zodToDiagnostics(err: ZodError, prefix = ''): Diagnostic[] {
  return err.issues.map((i) => ({
    path: prefix + (i.path.length ? i.path.join('.') : '(전체)'),
    message: i.message,
  }));
}

function normProp(def: PropDef): NormProp {
  if (def === null || typeof def !== 'object') return { default: def };
  const out: NormProp = { default: def.default ?? def.choice?.[0] ?? def.random?.[0] ?? null };
  if (def.label !== undefined) out.label = def.label;
  if (def.min !== undefined) out.min = def.min;
  if (def.max !== undefined) out.max = def.max;
  if (def.int !== undefined) out.int = def.int;
  if (def.hidden) out.hidden = true;
  if (def.random !== undefined) out.random = def.random;
  if (def.choice !== undefined) out.choice = def.choice;
  return out;
}

// ─── 정적 검사 ────────────────────────────────────────────────────────────

type VarInfo =
  | { kind: 'world' }
  | { kind: 'time' }
  | { kind: 'entity'; type?: string }
  | { kind: 'params'; params: Record<string, ParamDef> }
  | { kind: 'event' }
  | { kind: 'value' };

interface Checker {
  globals: Record<string, NormProp>;
  types: Record<string, CEntityType>;
  avatarType?: string;
  diags: Diagnostic[];
}

type Vars = Map<string, VarInfo>;

function fail(c: Checker, path: string, msg: string): void {
  c.diags.push({ path, message: msg });
}

function entityProps(c: Checker, type: string): string[] {
  return [...BUILTIN_ENTITY_PROPS, ...Object.keys(c.types[type]?.props ?? {})];
}

function checkExpr(c: Checker, e: Expr, vars: Vars, path: string, effects: boolean): VarInfo {
  switch (e.k) {
    case 'num':
    case 'str':
    case 'bool':
    case 'null':
      return { kind: 'value' };
    case 'id': {
      const v = vars.get(e.name);
      if (!v) {
        fail(c, path, `알 수 없는 이름 '${e.name}' (사용 가능: ${[...vars.keys()].join(', ')})`);
        return { kind: 'value' };
      }
      return v;
    }
    case 'member': {
      const o = checkExpr(c, e.obj, vars, path, effects);
      checkMember(c, o, e.prop, path, false);
      return { kind: 'value' };
    }
    case 'unary':
      checkExpr(c, e.arg, vars, path, effects);
      return { kind: 'value' };
    case 'bin':
      checkExpr(c, e.l, vars, path, effects);
      checkExpr(c, e.r, vars, path, effects);
      return { kind: 'value' };
    case 'cond':
      checkExpr(c, e.test, vars, path, effects);
      checkExpr(c, e.then, vars, path, effects);
      checkExpr(c, e.else, vars, path, effects);
      return { kind: 'value' };
    case 'call':
      return checkCall(c, e, vars, path, effects);
  }
}

function checkMember(c: Checker, o: VarInfo, prop: string, path: string, write: boolean): void {
  switch (o.kind) {
    case 'world':
      if (!(prop in c.globals)) fail(c, path, `전역 값 'world.${prop}'이(가) 정의되지 않았습니다`);
      return;
    case 'time':
      if (write) fail(c, path, 'time은 읽기 전용입니다');
      else if (!(TIME_PROPS as readonly string[]).includes(prop)) {
        fail(c, path, `time.${prop}은(는) 없습니다 (사용 가능: ${TIME_PROPS.join(', ')})`);
      }
      return;
    case 'params':
      if (write) fail(c, path, 'params는 읽기 전용입니다');
      else if (!(prop in o.params)) fail(c, path, `명령 매개변수 '${prop}'이(가) 정의되지 않았습니다`);
      return;
    case 'event':
      if (write) fail(c, path, 'event는 읽기 전용입니다');
      else if (prop !== 'name' && prop !== 'value') fail(c, path, `event.${prop}은(는) 없습니다 (name, value)`);
      return;
    case 'entity':
      if (write && (prop === 'id' || prop === 'type')) fail(c, path, `엔티티의 ${prop}은(는) 바꿀 수 없습니다`);
      if (o.type && !entityProps(c, o.type).includes(prop)) {
        fail(c, path, `'${o.type}' 타입에 속성 '${prop}'이(가) 없습니다`);
      }
      return;
    case 'value':
      // 타입을 알 수 없는 값(예: get(id)): 실행 시 검사
      return;
  }
}

function checkCall(c: Checker, e: Expr & { k: 'call' }, vars: Vars, path: string, effects: boolean): VarInfo {
  const spec = FUNCTIONS[e.callee];
  if (!spec) {
    fail(c, path, `알 수 없는 함수 '${e.callee}'`);
    return { kind: 'value' };
  }
  if (e.args.length < spec.min || e.args.length > spec.max) {
    fail(c, path, `${e.callee}의 인자 수가 맞지 않습니다 — ${spec.doc}`);
  }
  if (spec.kind === 'effect' && !effects) {
    fail(c, path, `${e.callee}()는 세계를 바꾸므로 조건식에 쓸 수 없고 do 안에서만 쓸 수 있습니다`);
  }
  let typeName: string | undefined;
  if (spec.typeArg) {
    const a0 = e.args[0];
    if (a0?.k === 'str') {
      typeName = a0.v;
      if (!(typeName in c.types)) fail(c, path, `엔티티 타입 '${typeName}'이(가) 정의되지 않았습니다`);
    }
  }
  e.args.forEach((a, i) => {
    if (spec.itFrom !== undefined && i >= spec.itFrom) {
      const inner = new Map(vars);
      inner.set('it', { kind: 'entity', ...(typeName ? { type: typeName } : {}) });
      checkExpr(c, a, inner, path, false);
    } else {
      checkExpr(c, a, vars, path, effects);
    }
  });
  if (e.callee === 'spawn' || e.callee === 'first' || e.callee === 'nearest') {
    return typeName ? { kind: 'entity', type: typeName } : { kind: 'entity' };
  }
  if (e.callee === 'get') return { kind: 'entity' };
  return { kind: 'value' };
}

function checkStmt(c: Checker, s: Stmt, vars: Vars, path: string): void {
  switch (s.k) {
    case 'let': {
      if (ROOT_NAMES.has(s.name)) fail(c, path, `'${s.name}'은(는) 예약된 이름이라 변수로 쓸 수 없습니다`);
      const info = checkExpr(c, s.value, vars, path, true);
      vars.set(s.name, info.kind === 'entity' ? info : { kind: 'value' });
      return;
    }
    case 'call':
      checkExpr(c, s.call, vars, path, true);
      return;
    case 'assign': {
      checkExpr(c, s.value, vars, path, true);
      if (s.target.k === 'id') {
        if (ROOT_NAMES.has(s.target.name)) fail(c, path, `'${s.target.name}' 자체에는 대입할 수 없습니다`);
        else if (!vars.has(s.target.name)) fail(c, path, `선언되지 않은 변수 '${s.target.name}' (let으로 먼저 선언)`);
      } else if (s.target.k === 'member') {
        const o = checkExpr(c, s.target.obj, vars, path, true);
        checkMember(c, o, s.target.prop, path, true);
      }
      return;
    }
  }
}

function compileExpr(c: Checker, src: string, vars: Vars, path: string): Expr | undefined {
  try {
    const e = parseExpr(src);
    checkExpr(c, e, vars, path, false);
    return e;
  } catch (err) {
    if (err instanceof ExprSyntaxError) {
      fail(c, path, err.message);
      return undefined;
    }
    throw err;
  }
}

function compileBlock(c: Checker, list: StmtSrc[], vars: Vars, path: string): CStmt[] {
  const out: CStmt[] = [];
  const scope = new Map(vars); // let은 블록 안에서만 유효
  list.forEach((item, i) => {
    const p = `${path}[${i}]`;
    if (typeof item === 'string') {
      try {
        const stmt = parseStatement(item);
        checkStmt(c, stmt, scope, p);
        out.push({ k: 'stmt', stmt, src: item });
      } catch (err) {
        if (!(err instanceof ExprSyntaxError)) throw err;
        fail(c, p, err.message);
      }
      return;
    }
    const test = compileExpr(c, item.if, scope, `${p}.if`);
    const then = compileBlock(c, item.do, scope, `${p}.do`);
    const els = compileBlock(c, item.else ?? [], scope, `${p}.else`);
    if (test) out.push({ k: 'if', test, src: item.if, then, else: els });
  });
  return out;
}

function baseVars(c: Checker): Vars {
  const v = new Map<string, VarInfo>([
    ['world', { kind: 'world' }],
    ['time', { kind: 'time' }],
  ]);
  // 아바타 룰팩이면 player는 어디서나 쓸 수 있다 (아바타가 없는 시나리오에서는 null)
  if (c.avatarType) v.set('player', { kind: 'entity', type: c.avatarType });
  return v;
}

function checkDuplicates(c: Checker, items: { id: string }[], what: string): void {
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.id)) fail(c, `${what}[${it.id}]`, `id '${it.id}'가 중복됩니다`);
    seen.add(it.id);
  }
}

export function compileGoals(c: Checker, goals: Goal[], prefix: string): CGoal[] {
  const out: CGoal[] = [];
  for (const g of goals) {
    const test = compileExpr(c, g.if, baseVars(c), `${prefix}[${g.id}].if`);
    if (test) out.push({ id: g.id, label: g.label, result: g.result, test });
  }
  return out;
}

/** 시나리오 목표 컴파일에 쓰는 검사기 */
export function checkerFor(pack: CompiledRulepack): Checker {
  return {
    globals: pack.globals,
    types: pack.types,
    diags: [],
    ...(pack.avatarType ? { avatarType: pack.avatarType } : {}),
  };
}

/**
 * 룰팩 JSON을 검증하고 모든 식을 미리 파싱·검사한다.
 * 문제가 하나라도 있으면 전체 목록을 담은 CompileError를 던진다.
 */
export function compileRulepack(input: unknown): CompiledRulepack {
  const parsed = RulepackSchema.safeParse(input);
  if (!parsed.success) throw new CompileError(zodToDiagnostics(parsed.error));
  const rp = parsed.data;

  const globals: Record<string, NormProp> = {};
  for (const [k, d] of Object.entries(rp.globals)) globals[k] = normProp(d);
  const types: Record<string, CEntityType> = {};
  for (const [k, t] of Object.entries(rp.entityTypes)) {
    const props: Record<string, NormProp> = {};
    for (const [pk, pd] of Object.entries(t.props)) {
      if ((BUILTIN_ENTITY_PROPS as readonly string[]).includes(pk)) continue;
      props[pk] = normProp(pd);
    }
    types[k] = {
      label: t.label ?? k,
      ...(t.sprite ? { sprite: t.sprite } : {}),
      ...(t.spriteBy ? { spriteBy: t.spriteBy } : {}),
      props,
    };
  }

  const c: Checker = { globals, types, diags: [], ...(rp.avatarType ? { avatarType: rp.avatarType } : {}) };
  if (rp.avatarType && !(rp.avatarType in types)) {
    fail(c, 'avatarType', `엔티티 타입 '${rp.avatarType}'이(가) 정의되지 않았습니다`);
  }
  for (const k of rp.ui.hud) if (!(k in globals)) fail(c, 'ui.hud', `전역 값 '${k}'이(가) 없습니다`);
  if (rp.ui.moveAction) {
    const a = rp.actions.find((x) => x.id === rp.ui.moveAction);
    if (!a) fail(c, 'ui.moveAction', `명령 '${rp.ui.moveAction}'이(가) 없습니다`);
    else if (a.for !== rp.avatarType || !a.params.dx || !a.params.dy) {
      fail(c, 'ui.moveAction', '이동 명령은 avatarType 대상이고 매개변수 dx, dy가 있어야 합니다');
    }
  }
  for (const [k, t] of Object.entries(rp.entityTypes)) {
    for (const pk of Object.keys(t.props)) {
      if (pk === 'id' || pk === 'type') fail(c, `entityTypes.${k}.props.${pk}`, `'${pk}'은(는) 예약된 속성입니다`);
    }
  }
  checkDuplicates(c, rp.rules, 'rules');
  checkDuplicates(c, rp.actions, 'actions');
  checkDuplicates(c, rp.goals, 'goals');

  const tickRules: CRule[] = [];
  const eventRules = new Map<string, CRule[]>();
  for (const r of rp.rules) {
    const path = `rules[${r.id}]`;
    const vars = baseVars(c);
    if (r.for) {
      if (!(r.for in types)) fail(c, `${path}.for`, `엔티티 타입 '${r.for}'이(가) 정의되지 않았습니다`);
      vars.set('self', { kind: 'entity', type: r.for });
    }
    if (r.on !== 'tick') {
      vars.set('event', { kind: 'event' });
      if (r.every !== undefined) fail(c, `${path}.every`, 'every는 tick 규칙에만 쓸 수 있습니다');
    }
    const test = r.if !== undefined ? compileExpr(c, r.if, vars, `${path}.if`) : undefined;
    const rule: CRule = {
      id: r.id,
      label: r.label ?? r.id,
      on: r.on,
      offset: r.offset ?? 0,
      do: compileBlock(c, r.do, vars, `${path}.do`),
      else: compileBlock(c, r.else ?? [], vars, `${path}.else`),
      ...(r.every !== undefined ? { every: r.every } : {}),
      ...(r.for ? { forType: r.for } : {}),
      ...(test ? { test } : {}),
    };
    if (r.on === 'tick') tickRules.push(rule);
    else eventRules.set(r.on, [...(eventRules.get(r.on) ?? []), rule]);
  }

  const actions = new Map<string, CAction>();
  for (const a of rp.actions) {
    const path = `actions[${a.id}]`;
    const vars = baseVars(c);
    vars.set('params', { kind: 'params', params: a.params });
    if (a.for) {
      if (!(a.for in types)) fail(c, `${path}.for`, `엔티티 타입 '${a.for}'이(가) 정의되지 않았습니다`);
      vars.set('self', { kind: 'entity', type: a.for });
    }
    if (a.avatarOnly && (!rp.avatarType || a.for !== rp.avatarType)) {
      fail(c, `${path}.avatarOnly`, 'avatarOnly 명령은 for가 avatarType이어야 합니다');
    }
    const test = a.if !== undefined ? compileExpr(c, a.if, vars, `${path}.if`) : undefined;
    actions.set(a.id, {
      ...(a.avatarOnly ? { avatarOnly: true } : {}),
      id: a.id,
      label: a.label,
      params: a.params,
      do: compileBlock(c, a.do, vars, `${path}.do`),
      ...(a.description ? { description: a.description } : {}),
      ...(a.for ? { forType: a.for } : {}),
      ...(test ? { test } : {}),
    });
  }

  const goals = compileGoals(c, rp.goals, 'goals');
  if (c.diags.length) throw new CompileError(c.diags);

  return {
    source: rp,
    id: rp.id,
    name: rp.name,
    version: rp.version,
    time: rp.time,
    globals,
    types,
    tickRules,
    eventRules,
    actions,
    goals,
    ui: rp.ui,
    ...(rp.avatarType ? { avatarType: rp.avatarType } : {}),
  };
}
