import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initAssets } from './assets';
import './style.css';

// 저장해 둔 내 에셋과 스프라이트 교체 규칙을 렌더러에 등록
initAssets();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
