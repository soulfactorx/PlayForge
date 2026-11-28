import { RESOLUTIONS, type Resolution } from '@playforge/render';

const KEY = 'playforge.resolution';

export const RESOLUTION_LABELS: Record<Resolution, string> = {
  8: '8px 레트로',
  16: '16px 기본',
  24: '24px',
  32: '32px 세밀',
  48: '48px',
  64: '64px 고해상',
  96: '96px',
  128: '128px',
  192: '192px',
  256: '256px 초고해상',
};

/** 저장된 도트 해상도 (없거나 읽을 수 없으면 16) */
export function loadResolution(): Resolution {
  try {
    const v = Number(localStorage.getItem(KEY));
    return (RESOLUTIONS as readonly number[]).includes(v) ? (v as Resolution) : 16;
  } catch {
    return 16;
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
