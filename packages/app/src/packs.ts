import cafeRulepack from '../../../packs/cafe/rulepack.json';
import cafeFirst from '../../../packs/cafe/scenarios/first-cafe.json';
import kingdomRulepack from '../../../packs/kingdom/rulepack.json';
import crownRoad from '../../../packs/kingdom/scenarios/crown-road.json';

/** 앱에 내장된 룰팩과 시나리오 (원본 JSON 그대로: 룰 편집기에서 수정한다) */
export interface PackEntry {
  rulepack: Record<string, unknown> & { id: string; name: string; description?: string };
  scenarios: (Record<string, unknown> & { id: string; name: string; description?: string })[];
}

export const PACKS: PackEntry[] = [
  { rulepack: cafeRulepack, scenarios: [cafeFirst] },
  { rulepack: kingdomRulepack, scenarios: [crownRoad] },
];
