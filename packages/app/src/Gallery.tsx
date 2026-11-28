import { PALETTE, SPRITES, spriteDataUrl } from '@playforge/render';
import { useMemo } from 'react';

export function Gallery({ onExit }: { onExit: () => void }) {
  const items = useMemo(() => Object.keys(SPRITES).map((k) => ({ key: k, url: spriteDataUrl(k, 4) })), []);
  return (
    <div className="menu">
      <header className="menu-head">
        <button className="link" onClick={onExit}>
          ← 처음으로
        </button>
        <h1>도트 에셋 갤러리</h1>
        <p>16px 기본 스프라이트 {items.length}종. 룰팩의 sprite 이름으로 사용한다.</p>
      </header>
      <div className="palette">
        {PALETTE.slice(1).map((c) => (
          <span key={c} style={{ background: c! }} title={c!} />
        ))}
      </div>
      <div className="gallery">
        {items.map((it) => (
          <figure key={it.key}>
            <img src={it.url} alt={it.key} />
            <figcaption>{it.key}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
