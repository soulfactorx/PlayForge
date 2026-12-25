import { PALETTE_PRESETS, parsePaletteText, rgbToHex } from '@playforge/render';
import { useRef, useState } from 'react';
import { blobToRGBA } from './ImportPanel';
import { applyArtStyle, loadArtStyle, paletteColors, type ArtStyle } from './store';

/** 팔레트 그림(Lospec PNG)에서 색 목록 */
async function colorsFromImage(file: Blob): Promise<string[]> {
  const img = await blobToRGBA(file, 512);
  const seen: string[] = [];
  for (let p = 0; p < img.width * img.height && seen.length < 256; p++) {
    if (img.data[p * 4 + 3]! < 128) continue;
    const c = rgbToHex([img.data[p * 4]!, img.data[p * 4 + 1]!, img.data[p * 4 + 2]!]);
    if (!seen.includes(c)) seen.push(c);
  }
  return seen;
}

/** 게임 팔레트 고르기 (짧은 선택 상자: 게임 화면·갤러리용) */
export function PalettePicker({ onChange }: { onChange?: () => void }) {
  const [st, setSt] = useState<ArtStyle>(loadArtStyle);
  return (
    <label className="res-picker" title="게임 팔레트: 모든 그림의 색을 이 목록 안에서 고른다">
      <span>팔레트</span>
      <select
        id="game-palette"
        value={st.palette}
        onChange={(e) => {
          const next = { ...st, palette: e.target.value };
          setSt(next);
          applyArtStyle(next);
          onChange?.();
        }}
      >
        {PALETTE_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
        {st.custom && <option value="custom">{st.custom.name}</option>}
      </select>
    </label>
  );
}

/** 그림 스타일 패널: 팔레트 · 팔레트 파일 가져오기 · 외곽선 방식 */
export function ArtStylePanel({ onChange }: { onChange: () => void }) {
  const [st, setSt] = useState<ArtStyle>(loadArtStyle);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (next: ArtStyle) => {
    setSt(next);
    applyArtStyle(next);
    onChange();
  };
  const colors = paletteColors(st);
  const preset = PALETTE_PRESETS.find((p) => p.id === st.palette);

  const importPalette = async (file: File | undefined) => {
    if (!file) return;
    try {
      const list = file.type.startsWith('image/') ? await colorsFromImage(file) : parsePaletteText(await file.text());
      if (list.length < 2) throw new Error('색을 2개 이상 찾지 못했습니다');
      set({ ...st, palette: 'custom', custom: { name: file.name.replace(/\.[^.]+$/, '') || '내 팔레트', colors: list } });
      setMsg({ text: `팔레트 '${file.name}'에서 ${list.length}색을 가져왔습니다.` });
    } catch (e) {
      setMsg({ text: `팔레트를 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`, bad: true });
    }
  };

  return (
    <div className="art-style">
      <label className="pick">
        <span>게임 팔레트 (게임 전체가 쓰는 색)</span>
        <select id="ds-palette" value={st.palette} onChange={(e) => set({ ...st, palette: e.target.value })}>
          {PALETTE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.note ? ` · ${p.note}` : ''}
            </option>
          ))}
          {st.custom && <option value="custom">{st.custom.name} (가져온 팔레트)</option>}
        </select>
      </label>
      {colors && (
        <div className="pal-strip" aria-label="팔레트 색">
          {colors.map((c) => (
            <span key={c} style={{ background: c }} title={c} />
          ))}
        </div>
      )}
      <p className="muted small">
        {colors
          ? `${preset?.name ?? st.custom?.name}: ${colors.length}색. 캐릭터·타일·효과의 모든 색을 이 안에서 고르고, 명암은 밝기 순서를 지켜 고릅니다.`
          : '제한 없음: 파츠 색을 그대로 씁니다. 팔레트를 정하면 따로 만든 그림들이 한 세계처럼 보입니다.'}
      </p>
      <div className="row wrap">
        <input ref={fileRef} id="ds-palette-file" type="file" accept=".hex,.txt,.gpl,.pal,.json,image/png" hidden onChange={(e) => void importPalette(e.target.files?.[0])} />
        <button onClick={() => fileRef.current?.click()}>팔레트 파일 가져오기 (.hex · PNG)</button>
      </div>
      <label className="pick">
        <span>외곽선</span>
        <select id="ds-outline" value={st.outline} onChange={(e) => set({ ...st, outline: e.target.value as ArtStyle['outline'] })}>
          <option value="selective">선택적 외곽선 (빛 받는 쪽은 옅게, 그늘 쪽은 짙게)</option>
          <option value="black">검은 외곽선</option>
        </select>
      </label>
      {msg && <p className={msg.bad ? 'bad small' : 'good small'}>{msg.text}</p>}
    </div>
  );
}
