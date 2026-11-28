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

export const BOTS: Record<string, Bot> = { cafe: cafeBot };

/** 봇과 함께 n틱 진행 */
export function runWithBot(sim: Simulation, ticks: number, bot?: Bot): void {
  for (let i = 0; i < ticks && sim.status === 'running'; i++) {
    bot?.(sim);
    sim.step();
  }
}
