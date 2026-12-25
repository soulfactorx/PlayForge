import { ThemeToggle } from './theme';
import { PALETTE, SPRITES, customSpriteKeys, gamePalette, spriteDataUrl, spriteOverrides } from '@playforge/render';
import type { AssetInfo } from '@playforge/assets';
import { useEffect, useMemo, useState } from 'react';
import { REPLACE_TARGETS, TILE_TARGETS, applyAssets, loadCharacters, loadOverrides, loadTiles, saveOverrides } from './store';
import { ResolutionPicker, loadResolution, saveResolution } from './settings';
import { PalettePicker } from './ArtStyle';

export function Gallery({ onExit }: { onExit: () => void }) {
  const [res, setRes] = useState(loadResolution);
  const [pv, setPv] = useState(0);
  const items = useMemo(() => Object.keys(SPRITES).map((k) => ({ key: k, url: spriteDataUrl(k, 96, res) })), [res, pv]);
  const mine = useMemo(() => customSpriteKeys().map((k) => ({ key: k, url: spriteDataUrl(k, 96) })), [pv]);
  const [lib, setLib] = useState<{ list: AssetInfo[]; cats: Record<string, string> } | null>(null);
  const [cat, setCat] = useState('pets');
  const [pick, setPick] = useState<string | null>(null);
  const [target, setTarget] = useState('hero');
  useEffect(() => {
    void import('@playforge/assets').then((m) => setLib({ list: m.registerPack(), cats: m.ASSET_CATEGORIES }));
  }, []);
  const shown = useMemo(() => (lib?.list ?? []).filter((a) => a.cat === cat).map((a) => ({ ...a, url: spriteDataUrl(a.key, 96) })), [lib, cat, pv]);
  const picked = lib?.list.find((a) => a.key === pick);
  const replace = (ov: Record<string, string>) => {
    saveOverrides(ov);
    applyAssets(loadCharacters(), loadTiles(), ov);
    setPv((v) => v + 1);
  };
  const ovr = spriteOverrides();
  const libOvr = Object.entries(ovr).filter(([, v]) => /^(pack|pet)\//.test(v));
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
      {lib && (
        <>
          <h2 className="gallery-title">함께 든 에셋 {lib.list.length}종</h2>
          <div className="tag-chips filters gallery-title">
            {Object.entries(lib.cats).map(([k, n]) => (
              <button key={k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>
                {n}
              </button>
            ))}
          </div>
          <div className="gallery">
            {shown.map((it) => (
              <figure key={it.key} className={pick === it.key ? 'picked' : ''}>
                <button className="ghost" onClick={() => setPick(it.key)}>
                  <img src={it.url} alt="" />
                  <span>{it.name}</span>
                </button>
              </figure>
            ))}
          </div>
          {picked && (
            <div className="row wrap gallery-title">
              <span className="small">
                <b>{picked.name}</b> <code>{picked.key}</code>
              </span>
              <label className="small">
                게임에서 대신할 그림{' '}
                <select id="gal-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                  {[...REPLACE_TARGETS, ...TILE_TARGETS].map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary" onClick={() => replace({ ...loadOverrides(), [target]: picked.key })}>
                게임에서 쓰기
              </button>
            </div>
          )}
          {libOvr.map(([k, v]) => (
            <p key={k} className="small gallery-title">
              게임의 <b>{[...REPLACE_TARGETS, ...TILE_TARGETS].find(([x]) => x === k)?.[1] ?? k}</b> → {lib.list.find((a) => a.key === v)?.name ?? v}{' '}
              <button className="ghost" onClick={() => replace(Object.fromEntries(Object.entries(loadOverrides()).filter(([x]) => x !== k)))}>
                되돌리기
              </button>
            </p>
          ))}
          <p className="muted small gallery-title">
            물건·건물·적: <a href="https://github.com/MozeeB/pixel-asset-gen">pixel-asset-gen</a> (MIT) · 동물: <a href="https://github.com/cayden970207/nb3-pixel-character-craft">nb3-pixel-character-craft</a> (CC0)
          </p>
          {mine.length === 0 && <h2 className="gallery-title">기본 스프라이트</h2>}
        </>
      )}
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
