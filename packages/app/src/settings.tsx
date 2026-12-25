import { RESOLUTIONS, type Resolution } from '@playforge/render';

const KEY = 'playforge.resolution';

export const RESOLUTION_LABELS: Record<Resolution, string> = {
  8: '8px 레트로',
  16: '16px 기본',
  24: '24px',
  32: '32px 캐릭터와 같은 밀도 (추천)',
  48: '48px',
  64: '64px 고해상',
  96: '96px',
  128: '128px',
  192: '192px',
  256: '256px 초고해상',
};

/**
 * 저장된 도트 해상도 (없으면 32). 캐릭터는 32px로 그리므로 32에서 타일과 캐릭터의 도트 크기가 같다.
 * 다른 해상도에서는 캐릭터를 늘이거나 줄여 도트 크기가 섞인다 ('믹셀').
 */
export function loadResolution(): Resolution {
  try {
    const v = Number(localStorage.getItem(KEY));
    return (RESOLUTIONS as readonly number[]).includes(v) ? (v as Resolution) : 32;
  } catch {
    return 32;
  }
}

export function saveResolution(n: Resolution): void {
  try {
    localStorage.setItem(KEY, String(n));
  } catch {
    // 저장소를 쓸 수 없는 환경: 이번 세션에만 적용
  }
}

export function ResolutionPicker({ value, onChange }: { value: Resolution; onChange: (n: Resolution) => void }) {
  return (
    <label className="res-picker" title="도트 해상도: 타일 한 칸을 몇 도트로 그릴지">
      <span>도트</span>
      <select id="dot-resolution" value={value} onChange={(e) => onChange(Number(e.target.value) as Resolution)}>
        {RESOLUTIONS.map((n) => (
          <option key={n} value={n}>
            {RESOLUTION_LABELS[n]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** 하늘빛: 자동(게임 시각) 또는 고정 시각 */
export const LIGHTS = { auto: '자동', day: '낮', dusk: '노을', night: '밤' } as const;
export type LightMode = keyof typeof LIGHTS;
const LIGHT = 'playforge.light';

export function loadLight(): LightMode {
  try {
    const v = localStorage.getItem(LIGHT);
    return v && Object.hasOwn(LIGHTS, v) ? (v as LightMode) : 'auto';
  } catch {
    return 'auto';
  }
}
export function saveLight(m: LightMode): void {
  try {
    localStorage.setItem(LIGHT, m);
  } catch {
    // 저장이 막힌 환경: 이번에만 적용
  }
}
