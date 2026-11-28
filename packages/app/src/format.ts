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
