import type { Simulation } from '@playforge/core';

/**
 * 헤드리스 검증용 자동 플레이어. 룰팩 데이터는 건드리지 않고
 * 사람처럼 '명령'만 내린다. 매 틱 호출된다.
 */
export type Bot = (sim: Simulation) => void;

/** 카페: 재고를 채우고, 지친 바리스타를 쉬게 하고, 여유가 생기면 고용·교육한다. */
export const cafeBot: Bot = (sim) => {
  if (sim.tick % 30 !== 0) return;
  const g = (k: string) => sim.getGlobal(k) as number;
  const can = (id: string, target?: number) =>
    sim.availableActions(target).some((a) => a.id === id && a.available);

  if (g('beans') < 20 && can('buy_beans')) sim.dispatch({ action: 'buy_beans', params: { packs: 2 } });
  if (g('milk') < 8 && can('buy_milk')) sim.dispatch({ action: 'buy_milk', params: { packs: 1 } });

  const baristas = sim.entities('barista');
  for (const b of baristas) {
    if ((b.props.fatigue as number) > 50 && can('give_break', b.id)) sim.dispatch({ action: 'give_break', target: b.id });
  }
  const queue = sim.entities('customer').filter((c) => c.props.state === 'queue').length;
  if (queue >= 4 && g('money') > 250 && can('hire_barista')) sim.dispatch({ action: 'hire_barista' });
  for (const b of baristas) {
    if (g('money') > 400 && can('train', b.id)) {
      sim.dispatch({ action: 'train', target: b.id });
      break;
    }
  }
};

/** 지나갈 수 없는 타일을 피해 목적지로 가는 첫 걸음 (BFS) */
function nextStep(sim: Simulation, sx: number, sy: number, tx: number, ty: number, blocked: Set<string>): [number, number] | null {
  if (sx === tx && sy === ty) return null;
  const { width, height } = sim.scenario.map;
  const prev = new Map<number, number>();
  const key = (x: number, y: number) => y * width + x;
  const queue: [number, number][] = [[sx, sy]];
  prev.set(key(sx, sy), -1);
  while (queue.length) {
    const [x, y] = queue.shift()!;
    if (x === tx && y === ty) {
      let k = key(x, y);
      let p = prev.get(k)!;
      while (p !== key(sx, sy)) {
        k = p;
        p = prev.get(k)!;
      }
      return [(k % width) - sx, Math.floor(k / width) - sy];
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || prev.has(key(nx, ny))) continue;
      if (blocked.has(sim.tileAt(nx, ny) ?? '')) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

const KINGDOM_BLOCKED = new Set(['water', 'tree', 'mountain']);

/** 국가 운영: 평민 → 기사 → 영주 → 국왕을 노리는 플레이어 (명령만 사용) */
export const kingdomBot: Bot = (sim) => {
  const me = sim.avatar;
  if (!me) return;
  const p = me.props as unknown as {
    x: number; y: number; busy: number; title: string; stamina: number; skill: number; gold: number; house: number;
  };
  if (p.busy > 0 || p.title === '국왕') return;
  const g = (k: string) => sim.getGlobal(k) as number;
  const can = (id: string, target = me.id) => sim.availableActions(target).some((a) => a.id === id && a.available);
  const act = (id: string, params?: Record<string, number>) =>
    sim.dispatch({ action: id, target: me.id, ...(params ? { params } : {}) });
  const goTo = (x: number, y: number) => {
    const d = nextStep(sim, p.x, p.y, x, y, KINGDOM_BLOCKED);
    if (d) act('walk', { dx: d[0], dy: d[1] });
    return d !== null;
  };
  const house = sim.getEntity(p.house)!;
  const prestige = house.props.prestige as number;
  const fiefs = sim.entities('fief');
  const capital = fiefs.find((f) => f.props.kind === 'capital')!;
  const owned = fiefs.filter((f) => f.props.owner === p.house);
  const dist = (f: { props: Record<string, unknown> }) =>
    Math.abs((f.props.x as number) - p.x) + Math.abs((f.props.y as number) - p.y);
  const workHere = () => {
    if (can('work')) return act('work');
    const near = [...fiefs].sort((a, b) => dist(a) - dist(b))[0]!;
    goTo(near.props.x as number, (near.props.y as number) + 1);
  };

  if (p.stamina < 25) {
    if (can('rest')) act('rest');
    return;
  }
  if (can('claim_throne')) return act('claim_throne');

  // 영주: 민심이 위태로운 영지는 축제로 달랜다
  for (const f of owned) {
    if ((f.props.loyalty as number) < 35 && can('festival', f.id)) {
      sim.dispatch({ action: 'festival', target: f.id });
      return;
    }
  }

  if (p.title === '평민') {
    if (p.skill >= g('knight_skill') && p.gold >= g('knight_fee')) {
      if (can('knighthood')) return act('knighthood');
      goTo(capital.props.x as number, (capital.props.y as number) + 1);
      return;
    }
    if (p.skill < g('knight_skill') && can('train')) return act('train');
    return workHere();
  }

  // 기사·영주
  const claimable = fiefs
    .filter((f) => f.props.kind !== 'capital' && f.props.owner !== p.house && (f.props.owner === 0 || (f.props.loyalty as number) < 30))
    .sort((a, b) => dist(a) - dist(b))[0];
  const needPrestige = owned.length >= g('fiefs_for_throne') ? g('throne_prestige') : g('claim_prestige');
  const reserve = claimable ? g('claim_cost') : 0;
  if (prestige < needPrestige && p.gold - reserve >= 40) return act('donate', { amount: Math.floor(p.gold - reserve) });
  if (claimable && p.gold >= g('claim_cost') && prestige >= g('claim_prestige')) {
    if (can('claim_fief', claimable.id)) {
      sim.dispatch({ action: 'claim_fief', target: claimable.id });
      return;
    }
    goTo(claimable.props.x as number, (claimable.props.y as number) + 1);
    return;
  }
  if (owned.length >= g('fiefs_for_throne') && prestige >= g('throne_prestige')) {
    goTo(capital.props.x as number, (capital.props.y as number) + 1);
    return;
  }
  if (p.skill < 8 && p.gold >= p.skill * 10 + reserve && can('train')) return act('train');
  workHere();
};

export const BOTS: Record<string, Bot> = { cafe: cafeBot, kingdom: kingdomBot };

/** 봇과 함께 n틱 진행 */
export function runWithBot(sim: Simulation, ticks: number, bot?: Bot): void {
  for (let i = 0; i < ticks && sim.status === 'running'; i++) {
    bot?.(sim);
    sim.step();
  }
}
