/**
 * 헤드리스 실행기: 화면 없이 시나리오를 돌리고 결과를 출력한다.
 *
 *   pnpm sim packs/cafe/scenarios/first-cafe.json --days 3 --bot cafe
 *   pnpm sim <시나리오> --ticks 1200 --save out.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CompileError, Simulation } from '@playforge/core';
import { BOTS, runWithBot } from './bots.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const scenarioPath = process.argv[2];
if (!scenarioPath || scenarioPath.startsWith('--')) {
  console.error('사용법: pnpm sim <시나리오.json> [--ticks N | --days N] [--bot 이름] [--save 파일]');
  process.exit(1);
}

const scenario = JSON.parse(readFileSync(scenarioPath, 'utf8'));
// 시나리오는 packs/<룰팩>/scenarios/ 아래에 있다고 가정
const rulepackPath = arg('rulepack') ?? join(dirname(scenarioPath), '..', 'rulepack.json');
const rulepack = JSON.parse(readFileSync(rulepackPath, 'utf8'));

let sim: Simulation;
try {
  sim = Simulation.create(rulepack, scenario);
} catch (err) {
  if (err instanceof CompileError) {
    console.error(err.message);
    process.exit(2);
  }
  throw err;
}

const tpd = sim.pack.time.ticksPerDay;
const ticks = arg('ticks') ? Number(arg('ticks')) : Number(arg('days') ?? 1) * tpd;
const botName = arg('bot');
const bot = botName ? BOTS[botName] : undefined;
if (botName && !bot) {
  console.error(`알 수 없는 봇 '${botName}' (사용 가능: ${Object.keys(BOTS).join(', ')})`);
  process.exit(1);
}

const started = performance.now();
runWithBot(sim, ticks, bot);
const ms = performance.now() - started;

console.log(`\n■ ${sim.scenario.name} — ${sim.pack.name} v${sim.pack.version}`);
for (const m of sim.messages) {
  if (m.kind !== 'warn') console.log(`  [${String(m.tick).padStart(5)}] ${m.text}`);
}
console.log(`\n상태: ${sim.status}${sim.outcome ? ` (${sim.outcome.label}, 틱 ${sim.outcome.tick})` : ''}`);
console.log(`진행: ${sim.tick}틱 (${sim.day}일차), ${ms.toFixed(0)}ms, 틱당 ${(ms / Math.max(1, sim.tick)).toFixed(3)}ms`);
console.log('\n전역 값:');
for (const [k, v] of Object.entries(sim.globalValues)) {
  const label = sim.pack.globals[k]?.label ?? k;
  console.log(`  ${label.padEnd(16)} ${typeof v === 'number' ? Math.round(v * 100) / 100 : v}`);
}
const counts = new Map<string, number>();
for (const e of sim.entities()) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
console.log('\n엔티티:', [...counts].map(([t, n]) => `${sim.pack.types[t]?.label ?? t} ${n}`).join(', ') || '없음');
console.log(`명령 ${sim.commandLog.length}건, 상태 해시 ${sim.stateHash()}`);

const savePath = arg('save');
if (savePath) {
  writeFileSync(savePath, JSON.stringify(sim.save(), null, 2));
  console.log(`저장: ${savePath}`);
}
