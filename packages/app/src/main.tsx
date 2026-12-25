import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setPvfxBase } from '@playforge/render';
import { App } from './App';
import { initStore } from './store';
import { applyTheme, loadTheme } from './theme';
import './style.css';

// 저장해 둔 내 에셋과 스프라이트 교체 규칙을 렌더러에 등록
initStore();
setPvfxBase('./pvfx/');
// 물건·동물 꾸러미는 첫 화면을 막지 않게 뒤에서 불러온다
void import('@playforge/assets').then((m) => m.registerPack());
applyTheme(loadTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
