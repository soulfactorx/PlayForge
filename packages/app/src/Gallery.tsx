import { ThemeToggle } from './theme';
import { PALETTE, SPRITES, customSpriteKeys, gamePalette, spriteDataUrl, spriteOverrides } from '@playforge/render';
import { useMemo, useState } from 'react';
import { ResolutionPicker, loadResolution, saveResolution } from './settings';
import { PalettePicker } from './ArtStyle';

export function Gallery({ onExit }: { onExit: () => void }) {
  const [res, setRes] = useState(loadResolution);
  const [pv, setPv] = useState(0);
  const items = useMemo(() => Object.keys(SPRITES).map((k) => ({ key: k, url: spriteDataUrl(k, 96, res) })), [res, pv]);
  const mine = useMemo(() => customSpriteKeys().map((k) => ({ key: k, url: spriteDataUrl(k, 96) })), [pv]);
  const ovr = spriteOverrides();
  return (
    <div className="menu">
      <header className="menu-head">
        <div className="head-row">
          <button className="link" onClick={onExit}>
            ← 처음으로
          </button>
          <ThemeToggle />
        </div>
        <h1>도트 에셋 갤러리</h1>
        <p>기본 스프라이트 {items.length}종. 룰팩의 sprite 이름으로 사용한다.</p>
        <ResolutionPicker
          value={res}
          onChange={(n) => {
            setRes(n);
            saveResolution(n);
          }}
        />
        <PalettePicker onChange={() => setPv((v) => v + 1)} />
      </header>
      <div className="palette">
        {(gamePalette() ?? (PALETTE.slice(1) as string[])).map((c) => (
          <span key={c} style={{ background: c! }} title={c!} />
        ))}
      </div>
      {mine.length > 0 && (
        <>
          <h2 className="gallery-title">내 에셋</h2>
          <div className="gallery">
            {mine.map((it) => (
              <figure key={it.key}>
                <img src={it.url} alt={it.key} />
                <figcaption>{it.key}</figcaption>
              </figure>
            ))}
          </div>
          <h2 className="gallery-title">기본 스프라이트</h2>
        </>
      )}
      <div className="gallery">
        {items.map((it) => (
          <figure key={it.key}>
            <img src={it.url} alt={it.key} />
            <figcaption>
              {it.key}
              {ovr[it.key] && <small className="good"> → {ovr[it.key]}</small>}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
