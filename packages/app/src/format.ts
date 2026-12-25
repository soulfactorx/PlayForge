import type { Prim, Simulation } from '@playforge/core';

export function fmt(v: Prim): string {
  if (typeof v === 'number') {
    if (Number.isInteger(v)) return v.toLocaleString('ko-KR');
    return (Math.round(v * 10) / 10).toLocaleString('ko-KR');
  }
  if (typeof v === 'boolean') return v ? '예' : '아니오';
  if (v === null) return '-';
  return v;
}

/** "3일차 10:24" 또는 "3일차 · 214/600틱" */
export function timeText(sim: Simulation): string {
  const clock = sim.pack.time && sim.pack.ui.clock;
  const tpd = sim.pack.time.ticksPerDay;
  const t = sim.tick % tpd;
  if (clock) {
    const m = Math.floor(clock.start + t * clock.minutesPerTick) % 1440;
    return `${sim.day}일차 ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  return tpd > 1 ? `${sim.day}일차 · ${t}/${tpd}` : `${sim.tick}틱`;
}

/** 엔티티 표시 이름: name 속성이 있으면 그것, 없으면 타입 이름 + 번호 */
export function entityName(sim: Simulation, id: number): string {
  const e = sim.getEntity(id);
  if (!e) return `#${id}`;
  const label = sim.pack.types[e.type]?.label ?? e.type;
  return typeof e.props.name === 'string' && e.props.name ? `${e.props.name} (${label})` : `${label} #${id}`;
}

/**
 * 하늘빛을 정할 시각 0~24 (null = 조명 끔).
 * 자동은 게임 시계를 따르되, 하루가 30초도 안 되는 게임은 화면이 번쩍거리므로 늘 낮으로 둔다.
 */
export function skyHour(sim: Simulation, mode: 'auto' | 'day' | 'dusk' | 'night'): number | null {
  if (mode !== 'auto') return { day: null, dusk: 19.2, night: 0 }[mode];
  const clock = sim.pack.ui.clock;
  const tpd = sim.pack.time.ticksPerDay;
  if (!clock || tpd / sim.pack.ui.ticksPerSecond < 30) return null;
  return ((clock.start + (sim.tick % tpd) * clock.minutesPerTick) % 1440) / 60;
}
