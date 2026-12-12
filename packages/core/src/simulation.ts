import {
  CompileError,
  checkerFor,
  compileGoals,
  compileRulepack,
  zodToDiagnostics,
  type CAction,
  type CGoal,
  type CompiledRulepack,
  type CRule,
  type CStmt,
  type Diagnostic,
  type NormProp,
} from './compile.js';
import type { Expr } from './expr/ast.js';
import {
  ExprRuntimeError,
  Scope,
  describe,
  evaluate,
  execute,
  isRef,
  textOf,
  toNum,
  truthy,
  type CallHost,
  type Prim,
  type Ref,
  type Value,
} from './expr/evaluate.js';
import { Rng } from './rng.js';
import { ScenarioSchema, type Scenario } from './schema.js';

export interface Entity {
  readonly id: number;
  readonly type: string;
  /** x, y 포함 */
  props: Record<string, Prim>;
}

export interface Command {
  action: string;
  target?: number;
  params?: Record<string, Prim>;
}

export interface LoggedCommand extends Command {
  /** 이 명령이 적용된 틱 */
  tick: number;
}

export type MessageKind = 'log' | 'warn' | 'system';
export interface Message {
  tick: number;
  kind: MessageKind;
  text: string;
}

/** 화면 효과 요청 (그리기 전용: 상태·저장·해시에 들어가지 않는다) */
export interface VfxRequest {
  tick: number;
  /** 효과 이름 (예: "pickups/coin-spin") */
  id: string;
  /** 타일 좌표. 없으면 화면 가운데 (날씨·전환 등) */
  x?: number;
  y?: number;
  /** 엔티티에 붙은 효과면 그 엔티티 */
  entity?: number;
}

export type Status = 'running' | 'won' | 'lost';
export interface Outcome {
  goal: string;
  label: string;
  result: 'win' | 'lose';
  tick: number;
}

export interface SaveData {
  format: 'playforge-save';
  version: 1;
  rulepack: { id: string; version: string };
  scenario: string;
  tick: number;
  rng: number;
  nextId: number;
  globals: Record<string, Prim>;
  entities: Entity[];
  status: Status;
  outcome: Outcome | null;
  messages: Message[];
  commandLog: LoggedCommand[];
  pending: Command[];
  avatar?: number | null;
}

export interface ActionInfo {
  id: string;
  label: string;
  description?: string;
  forType?: string;
  params: CAction['params'];
  available: boolean;
  avatarOnly?: boolean;
}

/** 규칙 실행 중 발생한 오류. 어느 규칙·몇 틱인지 포함. */
export class SimulationError extends Error {
  constructor(
    message: string,
    readonly where: string,
    readonly tick: number,
  ) {
    super(`[${where} @ 틱 ${tick}] ${message}`);
    this.name = 'SimulationError';
  }
}

const MAX_MESSAGES = 500;
const MAX_EVENTS_PER_TICK = 10_000;

export interface LoadedScenario {
  scenario: Scenario;
  goals: CGoal[];
}

/** 시나리오를 검증하고 룰팩 목표와 시나리오 목표를 합친다. */
export function compileScenario(input: unknown, pack: CompiledRulepack): LoadedScenario {
  const parsed = ScenarioSchema.safeParse(input);
  if (!parsed.success) throw new CompileError(zodToDiagnostics(parsed.error, 'scenario.'));
  const sc = parsed.data;
  const diags: Diagnostic[] = [];
  if (sc.rulepack !== pack.id) {
    diags.push({ path: 'scenario.rulepack', message: `룰팩 '${sc.rulepack}'용 시나리오인데 '${pack.id}'가 주어졌습니다` });
  }
  for (const [k, v] of Object.entries(sc.globals)) {
    const def = pack.globals[k];
    if (!def) diags.push({ path: `scenario.globals.${k}`, message: `룰팩에 전역 값 '${k}'이(가) 없습니다` });
    else if (!sameKind(def, v)) diags.push({ path: `scenario.globals.${k}`, message: `값의 종류가 기본값과 다릅니다` });
  }
  sc.entities.forEach((e, i) => {
    const t = pack.types[e.type];
    const path = `scenario.entities[${i}]`;
    if (!t) {
      diags.push({ path, message: `엔티티 타입 '${e.type}'이(가) 룰팩에 없습니다` });
      return;
    }
    if (e.x < 0 || e.y < 0 || e.x >= sc.map.width || e.y >= sc.map.height) {
      diags.push({ path, message: `위치 (${e.x}, ${e.y})가 맵(${sc.map.width}x${sc.map.height}) 밖입니다` });
    }
    for (const [k, v] of Object.entries(e.props)) {
      const def = t.props[k];
      if (!def) diags.push({ path: `${path}.props.${k}`, message: `'${e.type}' 타입에 속성 '${k}'이(가) 없습니다` });
      else if (!sameKind(def, v)) diags.push({ path: `${path}.props.${k}`, message: '값의 종류가 기본값과 다릅니다' });
    }
  });
  const { tiles, legend, width, height } = sc.map;
  if (tiles) {
    if (tiles.length !== height) diags.push({ path: 'scenario.map.tiles', message: `행이 ${height}개여야 하는데 ${tiles.length}개입니다` });
    tiles.forEach((row, y) => {
      if ([...row].length !== width) diags.push({ path: `scenario.map.tiles[${y}]`, message: `길이가 ${width}여야 합니다` });
      for (const ch of new Set(row)) {
        if (!(ch in legend)) diags.push({ path: `scenario.map.tiles[${y}]`, message: `legend에 '${ch}'가 없습니다` });
      }
    });
  }
  if (sc.avatar !== undefined) {
    const e = sc.entities[sc.avatar];
    if (!pack.avatarType) diags.push({ path: 'scenario.avatar', message: '룰팩에 avatarType이 없습니다' });
    else if (!e || e.type !== pack.avatarType) {
      diags.push({ path: 'scenario.avatar', message: `entities[${sc.avatar}]는 '${pack.avatarType}' 타입이어야 합니다` });
    }
  }
  const checker = checkerFor(pack);
  const extra = compileGoals(checker, sc.goals, 'scenario.goals');
  diags.push(...checker.diags);
  if (diags.length) throw new CompileError(diags);
  const goals = pack.goals.filter((g) => !extra.some((x) => x.id === g.id)).concat(extra);
  return { scenario: sc, goals };
}

function kindOf(v: Prim): string {
  return v === null ? 'null' : typeof v;
}

function sameKind(def: NormProp, v: Prim): boolean {
  return def.default === null || kindOf(def.default) === kindOf(v);
}

/** 속성 정의에 맞춰 값을 검사하고 범위를 적용한다. */
function coerce(def: NormProp, v: Value, label: string, pos: number): Prim {
  if (isRef(v)) {
    throw new ExprRuntimeError(`${label}에 ${describe(v)}를 저장할 수 없습니다. 엔티티는 .id를 저장하세요`, pos);
  }
  if (def.default !== null && v !== null && kindOf(def.default) !== kindOf(v)) {
    throw new ExprRuntimeError(`${label}은(는) ${kindOf(def.default)} 값인데 ${describe(v)}를 넣으려 했습니다`, pos);
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new ExprRuntimeError(`${label}에 유한하지 않은 숫자`, pos);
    let n = v;
    if (def.int) n = Math.round(n);
    if (def.min !== undefined) n = Math.max(def.min, n);
    if (def.max !== undefined) n = Math.min(def.max, n);
    return n;
  }
  return v;
}

class RecordRef implements Ref {
  readonly kind = 'record' as const;
  constructor(
    readonly name: string,
    private readonly read: (prop: string, pos: number) => Value,
    private readonly write?: (prop: string, v: Value, pos: number) => void,
  ) {}

  get(prop: string, pos: number): Value {
    return this.read(prop, pos);
  }

  set(prop: string, v: Value, pos: number): void {
    if (!this.write) throw new ExprRuntimeError(`${this.name}은(는) 읽기 전용입니다`, pos);
    this.write(prop, v, pos);
  }
}

class EntityRef implements Ref {
  readonly kind = 'entity' as const;
  constructor(
    private readonly sim: Simulation,
    readonly id: number,
    readonly name: string,
  ) {}

  private entity(pos: number): Entity {
    const e = this.sim.getEntity(this.id);
    if (!e) throw new ExprRuntimeError(`삭제된 엔티티 ${this.name}#${this.id}에 접근했습니다`, pos);
    return e;
  }

  get(prop: string, pos: number): Value {
    const e = this.entity(pos);
    if (prop === 'id') return e.id;
    if (prop === 'type') return e.type;
    if (!(prop in e.props)) throw new ExprRuntimeError(`'${e.type}'에 속성 '${prop}'이(가) 없습니다`, pos);
    return e.props[prop]!;
  }

  set(prop: string, v: Value, pos: number): void {
    const e = this.entity(pos);
    if (prop === 'id' || prop === 'type') throw new ExprRuntimeError(`엔티티의 ${prop}은(는) 바꿀 수 없습니다`, pos);
    if (prop === 'x' || prop === 'y') {
      const max = (prop === 'x' ? this.sim.scenario.map.width : this.sim.scenario.map.height) - 1;
      e.props[prop] = Math.min(max, Math.max(0, Math.round(toNum(v, pos, `${e.type}.${prop}`))));
      return;
    }
    const def = this.sim.pack.types[e.type]?.props[prop];
    if (!def) throw new ExprRuntimeError(`'${e.type}'에 속성 '${prop}'이(가) 없습니다`, pos);
    e.props[prop] = coerce(def, v, `${e.type}.${prop}`, pos);
  }
}

/**
 * 장르를 모르는 시뮬레이션 코어.
 * 룰팩(규칙 데이터)과 시나리오(초기 상태)를 받아 틱 단위로 진행한다.
 * 같은 시드와 같은 명령이면 항상 같은 결과가 나온다 (결정적).
 */
export class Simulation implements CallHost {
  readonly pack: CompiledRulepack;
  readonly scenario: Scenario;
  readonly goals: CGoal[];

  private globals: Record<string, Prim> = {};
  private readonly entityMap = new Map<number, Entity>();
  private rng: Rng;
  private _tick = 0;
  private nextId = 1;
  private _status: Status = 'running';
  private _outcome: Outcome | null = null;
  private readonly _messages: Message[] = [];
  private _vfx: VfxRequest[] = [];
  private readonly _commandLog: LoggedCommand[] = [];
  private pending: Command[] = [];
  private eventQueue: { name: string; value: Value }[] = [];
  private readonly worldRef: RecordRef;
  private readonly timeRef: RecordRef;
  /** [y][x] 타일 이름. 맵에 타일이 없으면 빈 배열 */
  readonly tiles: string[][];
  /** 아바타 모드에서 플레이어가 조종하는 엔티티 id */
  private _avatarId: number | null = null;

  private constructor(pack: CompiledRulepack, loaded: LoadedScenario) {
    this.pack = pack;
    this.scenario = loaded.scenario;
    this.goals = loaded.goals;
    this.rng = Rng.fromSeed(loaded.scenario.seed);
    const { tiles, legend } = loaded.scenario.map;
    this.tiles = (tiles ?? []).map((row) => [...row].map((ch) => legend[ch]!));
    this.worldRef = new RecordRef(
      'world',
      (p, pos) => {
        if (!(p in this.globals)) throw new ExprRuntimeError(`전역 값 'world.${p}'이(가) 없습니다`, pos);
        return this.globals[p]!;
      },
      (p, v, pos) => {
        const def = this.pack.globals[p];
        if (!def) throw new ExprRuntimeError(`전역 값 'world.${p}'이(가) 없습니다`, pos);
        this.globals[p] = coerce(def, v, `world.${p}`, pos);
      },
    );
    this.timeRef = new RecordRef('time', (p, pos) => {
      const tpd = this.pack.time.ticksPerDay;
      switch (p) {
        case 'tick':
          return this._tick;
        case 'day':
          return Math.floor(this._tick / tpd) + 1;
        case 'tick_of_day':
          return this._tick % tpd;
        case 'ticks_per_day':
          return tpd;
        default:
          throw new ExprRuntimeError(`time.${p}은(는) 없습니다`, pos);
      }
    });
  }

  /** 룰팩(원본 JSON 또는 컴파일 결과)과 시나리오 JSON으로 새 시뮬레이션을 만든다. */
  static create(rulepack: unknown, scenario: unknown): Simulation {
    const pack = isCompiled(rulepack) ? rulepack : compileRulepack(rulepack);
    const sim = new Simulation(pack, compileScenario(scenario, pack));
    sim.init();
    return sim;
  }

  /** 저장 데이터에서 복원한다. */
  static load(rulepack: unknown, scenario: unknown, save: SaveData): Simulation {
    const pack = isCompiled(rulepack) ? rulepack : compileRulepack(rulepack);
    const loaded = compileScenario(scenario, pack);
    if (save.format !== 'playforge-save' || save.version !== 1) throw new Error('지원하지 않는 저장 형식입니다');
    if (save.rulepack.id !== pack.id) throw new Error(`저장 파일은 룰팩 '${save.rulepack.id}'용입니다`);
    if (save.scenario !== loaded.scenario.id) throw new Error(`저장 파일은 시나리오 '${save.scenario}'용입니다`);
    const sim = new Simulation(pack, loaded);
    const copy = structuredClone(save);
    sim._tick = copy.tick;
    sim.rng = new Rng(copy.rng);
    sim.nextId = copy.nextId;
    sim.globals = copy.globals;
    for (const e of copy.entities) sim.entityMap.set(e.id, e);
    sim._status = copy.status;
    sim._outcome = copy.outcome;
    sim._messages.push(...copy.messages);
    sim._commandLog.push(...copy.commandLog);
    sim.pending = copy.pending;
    sim._avatarId = copy.avatar ?? null;
    return sim;
  }

  /** 시드와 명령 기록만으로 같은 상태를 재현한다. */
  static replay(rulepack: unknown, scenario: unknown, log: LoggedCommand[], ticks: number): Simulation {
    const sim = Simulation.create(rulepack, scenario);
    const byTick = new Map<number, LoggedCommand[]>();
    for (const c of log) byTick.set(c.tick, [...(byTick.get(c.tick) ?? []), c]);
    for (let t = 0; t < ticks; t++) {
      for (const { tick: _t, ...cmd } of byTick.get(sim.tick) ?? []) sim.dispatch(cmd);
      sim.step();
    }
    return sim;
  }

  private init(): void {
    for (const [k, def] of Object.entries(this.pack.globals)) {
      this.globals[k] = this.scenario.globals[k] ?? this.initialValue(def);
    }
    this.scenario.entities.forEach((e, i) => {
      const ent = this.spawn(e.type, e.x, e.y, e.props);
      if (i === this.scenario.avatar) this._avatarId = ent.id;
    });
    this.message('system', `시나리오 '${this.scenario.name}' 시작 (룰팩 ${this.pack.name} v${this.pack.version})`);
  }

  private initialValue(def: NormProp): Prim {
    if (def.choice) return def.choice[Math.floor(this.rng.next() * def.choice.length)]!;
    if (def.random) {
      const [a, b] = def.random;
      const v = def.int ? this.rng.int(a, b) : a + this.rng.next() * (b - a);
      return coerce(def, v, '초기값', 0);
    }
    return def.default;
  }

  // ─── 조회 ──────────────────────────────────────────────────────────

  get tick(): number {
    return this._tick;
  }

  get status(): Status {
    return this._status;
  }

  get outcome(): Outcome | null {
    return this._outcome;
  }

  /** 쌓인 화면 효과 요청을 꺼낸다 (렌더러가 매 프레임) */
  drainVfx(): VfxRequest[] {
    const out = this._vfx;
    this._vfx = [];
    return out;
  }

  get messages(): readonly Message[] {
    return this._messages;
  }

  get commandLog(): readonly LoggedCommand[] {
    return this._commandLog;
  }

  get day(): number {
    return Math.floor(this._tick / this.pack.time.ticksPerDay) + 1;
  }

  /** 플레이어 아바타 (없거나 삭제됐으면 null) */
  get avatar(): Entity | null {
    return this._avatarId !== null ? (this.entityMap.get(this._avatarId) ?? null) : null;
  }

  tileAt(x: number, y: number): string | null {
    return this.tiles[y]?.[x] ?? null;
  }

  getGlobal(name: string): Prim {
    if (!(name in this.globals)) throw new Error(`전역 값 '${name}'이(가) 없습니다`);
    return this.globals[name]!;
  }

  get globalValues(): Readonly<Record<string, Prim>> {
    return this.globals;
  }

  getEntity(id: number): Entity | undefined {
    return this.entityMap.get(id);
  }

  /** 생성 순서(id 순)대로 반환 */
  entities(type?: string): Entity[] {
    const all = [...this.entityMap.values()];
    return type ? all.filter((e) => e.type === type) : all;
  }

  // ─── 명령 ──────────────────────────────────────────────────────────

  /**
   * 플레이어 명령을 예약한다. 다음 step() 시작 시 적용된다.
   * 형식 오류(없는 명령·매개변수)는 즉시 예외, 실행 조건 불충족은 적용 시 경고 메시지가 된다.
   */
  dispatch(cmd: Command): void {
    const a = this.pack.actions.get(cmd.action);
    if (!a) throw new Error(`알 수 없는 명령 '${cmd.action}'`);
    if (a.forType && cmd.target === undefined) throw new Error(`명령 '${a.id}'에는 대상(target)이 필요합니다`);
    if (!a.forType && cmd.target !== undefined) throw new Error(`명령 '${a.id}'은(는) 대상을 받지 않습니다`);
    if (a.avatarOnly && cmd.target !== this._avatarId) throw new Error(`명령 '${a.id}'은(는) 플레이어 자신에게만 쓸 수 있습니다`);
    const params: Record<string, Prim> = {};
    for (const [k, def] of Object.entries(a.params)) {
      const v = cmd.params?.[k] ?? def.default;
      if (kindOf(v) !== def.type) throw new Error(`매개변수 '${k}'는 ${def.type}이어야 합니다`);
      let x = v;
      if (typeof x === 'number') {
        if (!Number.isFinite(x)) throw new Error(`매개변수 '${k}'가 유한한 숫자가 아닙니다`);
        if (def.int) x = Math.round(x);
        if (def.min !== undefined) x = Math.max(def.min, x);
        if (def.max !== undefined) x = Math.min(def.max, x);
      }
      params[k] = x;
    }
    for (const k of Object.keys(cmd.params ?? {})) {
      if (!(k in a.params)) throw new Error(`명령 '${a.id}'에 매개변수 '${k}'가 없습니다`);
    }
    this.pending.push({ action: a.id, ...(cmd.target !== undefined ? { target: cmd.target } : {}), params });
  }

  /** 대상(없으면 전역 명령)에 대해 쓸 수 있는 명령 목록. 난수 상태는 바꾸지 않는다. */
  availableActions(target?: number): ActionInfo[] {
    const ent = target !== undefined ? this.entityMap.get(target) : undefined;
    const out: ActionInfo[] = [];
    for (const a of this.pack.actions.values()) {
      if (target === undefined ? a.forType : a.forType !== ent?.type) continue;
      if (a.avatarOnly && (target === undefined || target !== this._avatarId)) continue;
      let available = true;
      if (a.test) {
        const saved = this.rng;
        this.rng = saved.clone();
        try {
          const defaults = Object.fromEntries(Object.entries(a.params).map(([k, d]) => [k, d.default]));
          available = truthy(evaluate(a.test, this.actionScope(a, ent, defaults), this));
        } catch {
          available = false;
        } finally {
          this.rng = saved;
        }
      }
      out.push({
        id: a.id,
        label: a.label,
        params: a.params,
        available,
        ...(a.description ? { description: a.description } : {}),
        ...(a.forType ? { forType: a.forType } : {}),
        ...(a.avatarOnly ? { avatarOnly: true } : {}),
      });
    }
    return out;
  }

  private actionScope(a: CAction, ent: Entity | undefined, params: Record<string, Prim>): Scope {
    const s = this.baseScope().define(
      'params',
      new RecordRef('params', (p, pos) => {
        if (!(p in params)) throw new ExprRuntimeError(`매개변수 '${p}'가 없습니다`, pos);
        return params[p]!;
      }),
    );
    if (ent) s.define('self', this.ref(ent));
    return s;
  }

  private applyCommand(cmd: Command): void {
    const a = this.pack.actions.get(cmd.action)!;
    let ent: Entity | undefined;
    if (a.forType) {
      ent = this.entityMap.get(cmd.target!);
      if (!ent || ent.type !== a.forType) {
        this.message('warn', `'${a.label}': 대상 #${cmd.target}이(가) 없거나 ${a.forType}이(가) 아닙니다`);
        return;
      }
    }
    const scope = this.actionScope(a, ent, cmd.params ?? {});
    this.guard(`actions[${a.id}]`, () => {
      if (a.test && !truthy(evaluate(a.test, scope, this))) {
        this.message('warn', `'${a.label}'을(를) 지금은 할 수 없습니다`);
        return;
      }
      this.run(a.do, scope);
    });
  }

  // ─── 진행 ──────────────────────────────────────────────────────────

  /** n틱 진행. 목표가 달성되면 멈춘다. */
  step(n = 1): void {
    for (let i = 0; i < n && this._status === 'running'; i++) this.stepOnce();
  }

  private stepOnce(): void {
    const cmds = this.pending;
    this.pending = [];
    for (const c of cmds) {
      this._commandLog.push({ tick: this._tick, ...c });
      this.applyCommand(c);
    }
    for (const r of this.pack.tickRules) {
      if (r.every !== undefined && (this._tick - r.offset) % r.every !== 0) continue;
      this.runRule(r, this.baseScope());
    }
    this.drainEvents();
    this.checkGoals();
    this._tick++;
  }

  private drainEvents(): void {
    let n = 0;
    while (this.eventQueue.length) {
      if (++n > MAX_EVENTS_PER_TICK) {
        throw new SimulationError('한 틱에 이벤트가 너무 많습니다 (무한 반복 의심)', 'events', this._tick);
      }
      const ev = this.eventQueue.shift()!;
      const rules = this.pack.eventRules.get(ev.name);
      if (!rules) continue;
      const evRef = new RecordRef('event', (p, pos) => {
        if (p === 'name') return ev.name;
        if (p === 'value') return ev.value;
        throw new ExprRuntimeError(`event.${p}은(는) 없습니다`, pos);
      });
      for (const r of rules) this.runRule(r, this.baseScope().define('event', evRef));
    }
  }

  private checkGoals(): void {
    for (const g of this.goals) {
      const hit = this.guard(`goals[${g.id}]`, () => truthy(evaluate(g.test, this.baseScope(), this)));
      if (hit) {
        this._status = g.result === 'win' ? 'won' : 'lost';
        this._outcome = { goal: g.id, label: g.label, result: g.result, tick: this._tick };
        this.message('system', `${g.result === 'win' ? '승리' : '패배'}: ${g.label}`);
        return;
      }
    }
  }

  private runRule(r: CRule, base: Scope): void {
    const where = `rules[${r.id}]`;
    if (!r.forType) {
      this.guard(where, () => this.runRuleBody(r, base));
      return;
    }
    // 규칙 시작 시점의 엔티티 목록으로 순회. 도중에 생긴 엔티티는 다음 규칙부터 보인다.
    const ids = this.entities(r.forType).map((e) => e.id);
    for (const id of ids) {
      const e = this.entityMap.get(id);
      if (!e) continue;
      this.guard(`${where} ${e.type}#${id}`, () => this.runRuleBody(r, base.child().define('self', this.ref(e))));
    }
  }

  private runRuleBody(r: CRule, scope: Scope): void {
    if (!r.test || truthy(evaluate(r.test, scope, this))) this.run(r.do, scope);
    else this.run(r.else, scope);
  }

  private run(stmts: CStmt[], parent: Scope): void {
    const scope = parent.child();
    for (const s of stmts) {
      if (s.k === 'stmt') execute(s.stmt, scope, this);
      else this.run(truthy(evaluate(s.test, scope, this)) ? s.then : s.else, scope);
    }
  }

  private guard<T>(where: string, fn: () => T): T {
    try {
      return fn();
    } catch (err) {
      if (err instanceof ExprRuntimeError) throw new SimulationError(err.message, where, this._tick);
      throw err;
    }
  }

  private baseScope(): Scope {
    const s = new Scope().define('world', this.worldRef).define('time', this.timeRef);
    if (this.pack.avatarType) {
      const a = this.avatar;
      s.define('player', a ? this.ref(a) : null);
    }
    return s;
  }

  private ref(e: Entity): EntityRef {
    return new EntityRef(this, e.id, e.type);
  }

  private message(kind: MessageKind, text: string): void {
    this._messages.push({ tick: this._tick, kind, text });
    if (this._messages.length > MAX_MESSAGES) this._messages.splice(0, this._messages.length - MAX_MESSAGES);
  }

  private spawn(type: string, x: number, y: number, overrides: Record<string, Prim> = {}): Entity {
    const t = this.pack.types[type];
    if (!t) throw new ExprRuntimeError(`엔티티 타입 '${type}'이(가) 없습니다`, 0);
    const { width, height } = this.scenario.map;
    const props: Record<string, Prim> = {
      x: Math.min(width - 1, Math.max(0, Math.round(x))),
      y: Math.min(height - 1, Math.max(0, Math.round(y))),
    };
    for (const [k, def] of Object.entries(t.props)) {
      props[k] = k in overrides ? coerce(def, overrides[k]!, `${type}.${k}`, 0) : this.initialValue(def);
    }
    const e: Entity = { id: this.nextId++, type, props };
    this.entityMap.set(e.id, e);
    return e;
  }

  // ─── 내장 함수 ──────────────────────────────────────────────────────

  call(name: string, args: Expr[], scope: Scope, pos: number): Value {
    const ev = (i: number, s: Scope = scope): Value => evaluate(args[i]!, s, this);
    const num = (i: number): number => toNum(ev(i), pos, `${name}()의 ${i + 1}번째 인자`);
    const str = (i: number): string => {
      const v = ev(i);
      if (typeof v !== 'string') throw new ExprRuntimeError(`${name}()의 ${i + 1}번째 인자는 문자열이어야 합니다`, pos);
      return v;
    };
    const ent = (i: number): Entity => {
      const v = ev(i);
      const e = isRef(v) && v.kind === 'entity' ? this.entityMap.get(v.id!) : undefined;
      if (!e) throw new ExprRuntimeError(`${name}()에는 존재하는 엔티티가 필요합니다 (받은 값: ${describe(v)})`, pos);
      return e;
    };
    /** 집계 함수: 타입의 엔티티마다 it을 바꿔 조건을 평가 */
    const matching = (predIndex: number): Entity[] => {
      const list = this.entities(str(0));
      if (args[predIndex] === undefined) return list;
      return list.filter((e) => truthy(ev(predIndex, scope.child().define('it', this.ref(e)))));
    };
    const valueOf = (e: Entity, i: number): number =>
      toNum(ev(i, scope.child().define('it', this.ref(e))), pos, `${name}()의 값`);

    switch (name) {
      case 'min':
        return Math.min(...args.map((_, i) => num(i)));
      case 'max':
        return Math.max(...args.map((_, i) => num(i)));
      case 'abs':
        return Math.abs(num(0));
      case 'floor':
        return Math.floor(num(0));
      case 'ceil':
        return Math.ceil(num(0));
      case 'round': {
        const f = 10 ** (args.length > 1 ? num(1) : 0);
        return Math.round(num(0) * f) / f;
      }
      case 'sqrt':
        return Math.sqrt(Math.max(0, num(0)));
      case 'pow':
        return num(0) ** num(1);
      case 'clamp':
        return Math.min(num(2), Math.max(num(1), num(0)));
      case 'distance':
        return Math.abs(num(0) - num(2)) + Math.abs(num(1) - num(3));
      case 'text':
        return textOf(ev(0));
      case 'josa':
        return withJosa(textOf(ev(0)), str(1));
      case 'random':
        return this.rng.next();
      case 'random_int':
        return this.rng.int(num(0), num(1));
      case 'chance':
        return this.rng.next() < num(0);
      case 'pick':
        return ev(Math.floor(this.rng.next() * args.length));
      case 'get': {
        const e = this.entityMap.get(num(0));
        return e ? this.ref(e) : null;
      }
      case 'tile':
        return this.tileAt(Math.round(num(0)), Math.round(num(1)));
      case 'exists':
        return this.entityMap.has(num(0));
      case 'count':
        return matching(1).length;
      case 'any':
        return matching(1).length > 0;
      case 'all':
        return matching(1).length === this.entities(str(0)).length;
      case 'sum':
        return matching(2).reduce((acc, e) => acc + valueOf(e, 1), 0);
      case 'avg': {
        const list = matching(2);
        return list.length ? list.reduce((acc, e) => acc + valueOf(e, 1), 0) / list.length : 0;
      }
      case 'first': {
        const e = matching(1)[0];
        return e ? this.ref(e) : null;
      }
      case 'best': {
        let best: Entity | undefined;
        let bestV = -Infinity;
        for (const e of matching(2)) {
          const v = valueOf(e, 1);
          if (v > bestV) {
            best = e;
            bestV = v;
          }
        }
        return best ? this.ref(best) : null;
      }
      case 'random_entity': {
        const list = matching(1);
        return list.length ? this.ref(list[Math.floor(this.rng.next() * list.length)]!) : null;
      }
      case 'nearest': {
        const x = num(1);
        const y = num(2);
        let best: Entity | undefined;
        let bestD = Infinity;
        for (const e of matching(3)) {
          const d = Math.abs((e.props.x as number) - x) + Math.abs((e.props.y as number) - y);
          if (d < bestD) {
            best = e;
            bestD = d;
          }
        }
        return best ? this.ref(best) : null;
      }
      case 'spawn': {
        const type = str(0);
        if (!(type in this.pack.types)) throw new ExprRuntimeError(`엔티티 타입 '${type}'이(가) 없습니다`, pos);
        return this.ref(this.spawn(type, args.length > 1 ? num(1) : 0, args.length > 2 ? num(2) : 0));
      }
      case 'destroy':
        this.entityMap.delete(ent(0).id);
        return null;
      case 'move_toward': {
        const e = ent(0);
        const tx = Math.round(num(1));
        const ty = Math.round(num(2));
        let steps = args.length > 3 ? Math.max(0, Math.floor(num(3))) : 1;
        let x = e.props.x as number;
        let y = e.props.y as number;
        while (steps-- > 0 && (x !== tx || y !== ty)) {
          // 남은 거리가 더 먼 축으로 한 칸 (같으면 x 먼저)
          if (Math.abs(tx - x) >= Math.abs(ty - y)) x += Math.sign(tx - x);
          else y += Math.sign(ty - y);
        }
        const ref = this.ref(e);
        ref.set('x', x, pos);
        ref.set('y', y, pos);
        return e.props.x === tx && e.props.y === ty;
      }
      case 'emit':
        this.eventQueue.push({ name: str(0), value: args.length > 1 ? ev(1) : null });
        return null;
      case 'log':
        this.message('log', textOf(ev(0)));
        return null;
      case 'vfx': {
        const req: VfxRequest = { tick: this._tick, id: str(0) };
        if (args.length === 2) {
          const e = ent(1);
          req.entity = e.id;
          req.x = e.props.x as number;
          req.y = e.props.y as number;
        } else if (args.length === 3) {
          req.x = num(1);
          req.y = num(2);
        }
        this._vfx.push(req);
        if (this._vfx.length > 64) this._vfx.splice(0, this._vfx.length - 64);
        return null;
      }
      default:
        throw new ExprRuntimeError(`알 수 없는 함수 '${name}'`, pos);
    }
  }

  // ─── 저장 ──────────────────────────────────────────────────────────

  save(): SaveData {
    return structuredClone({
      format: 'playforge-save',
      version: 1,
      rulepack: { id: this.pack.id, version: this.pack.version },
      scenario: this.scenario.id,
      tick: this._tick,
      rng: this.rng.state,
      nextId: this.nextId,
      globals: this.globals,
      entities: this.entities(),
      status: this._status,
      outcome: this._outcome,
      messages: this._messages,
      commandLog: this._commandLog,
      pending: this.pending,
      avatar: this._avatarId,
    });
  }

  /** 시뮬레이션 상태(메시지·명령 기록 제외)의 해시. 결정성 검사용. */
  stateHash(): string {
    const s = JSON.stringify([this._tick, this.rng.state, this.nextId, this.globals, this.entities(), this._status]);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }
}

/** 한국어 조사: 마지막 글자의 받침으로 "이/가" 중 하나를 고른다. 으로/로는 ㄹ받침도 '로'. */
export function withJosa(word: string, pair: string): string {
  const [withBatchim, without] = pair.split('/');
  if (withBatchim === undefined || without === undefined) return word + pair;
  const last = word.charCodeAt(word.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return `${word}${withBatchim}(${without})`;
  const jong = (last - 0xac00) % 28;
  const batchim = pair === '으로/로' ? jong !== 0 && jong !== 8 : jong !== 0;
  return word + (batchim ? withBatchim : without);
}

function isCompiled(x: unknown): x is CompiledRulepack {
  return typeof x === 'object' && x !== null && 'tickRules' in x && 'eventRules' in x;
}
