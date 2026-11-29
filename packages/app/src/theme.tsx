import { useEffect, useState } from 'react';

export type ThemePref = 'auto' | 'light' | 'dark';
const KEY = 'playforge.theme';
/** 우리가 직접 넣은 data-theme 값 (뷰어가 넣은 값은 건드리지 않기 위해) */
let ours: string | null = null;

export function loadTheme(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyTheme(pref: ThemePref): void {
  const root = document.documentElement;
  if (pref === 'auto') {
    if (ours !== null && root.getAttribute('data-theme') === ours) root.removeAttribute('data-theme');
    ours = null;
  } else {
    root.setAttribute('data-theme', pref);
    ours = pref;
  }
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    // 저장 못 하는 환경: 이번에만 적용
  }
}

/** 화면 테마 선택 (자동 = 기기 설정을 따름) */
export function ThemeToggle() {
  const [pref, setPref] = useState<ThemePref>(loadTheme);
  useEffect(() => applyTheme(pref), [pref]);
  return (
    <label className="theme-toggle">
      <span>테마</span>
      <select id="theme-pref" value={pref} onChange={(e) => setPref(e.target.value as ThemePref)}>
        <option value="auto">기기 설정</option>
        <option value="light">밝게</option>
        <option value="dark">어둡게</option>
      </select>
    </label>
  );
}
