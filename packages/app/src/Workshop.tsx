import { ThemeToggle } from './theme';
import {
  DEFAULT_OPTIONS, assetKey, encodeFrame, framesFor, pixelize, toTiles,
  type AssetKind, type PixelAsset, type PixelImage, type PixelizeOptions, type RGBAImage, type TileSet,
} from '@playforge/pixelizer';
import { RESOLUTIONS, SPRITES, spriteDataUrl } from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { applyAssets, loadLibrary, loadOverrides, saveLibrary, saveOverrides } from './assets';
import { AnimPreview, PixelEditor, drawPixels, pixelsToCanvas, type Tool } from './PixelEditor';
import { SAMPLES, fileToImage, sampleImage } from './samples';

const KIND_LABEL: Record<AssetKind, string> = { character: '캐릭터', item: '아이템·오브젝트', tile: '배경 타일' };

/** 기본 스프라이트 중 교체 후보 (종류별) */
const REPLACEABLE: Record<AssetKind, { key: string; label: string }[]> = {
  character: [
    { key: 'hero', label: '주인공 (국가 운영)' },
    { key: 'barista', label: '바리스타' },
    { key: 'customer', label: '손님 (커피)' },
    { key: 'customer_b', label: '손님 (라테)' },
    { key: 'peasant', label: '농부' },
    { key: 'merchant', label: '상인' },
    { key: 'knight', label: '기사' },
    { key: 'scholar', label: '학자' },
    { key: 'lord', label: '영주' },
    { key: 'king', label: '국왕' },
  ],
  item: [
    { key: 'castle', label: '성 (왕도)' },
    { key: 'village', label: '마을' },
    { key: 'table', label: '탁자' },
    { key: 'plant', label: '화분' },
  ],
  tile: ['grass', 'grass2', 'road', 'dirt', 'water', 'field', 'tree', 'mountain', 'floor', 'wall', 'counter', 'stone'].map(
    (k) => ({ key: k, label: k }),
  ),
};

interface Source {
  image: RGBAImage;
  url: string;
  name: string;
}

export function Workshop({ onExit }: { onExit: () => void }) {
  const [source, setSource] = useState<Source>(() => ({ ...sampleImage('mage'), name: '마법사' }));
  const [opts, setOpts] = useState<PixelizeOptions>({ ...DEFAULT_OPTIONS, kind: 'character', size: 32 });
  const [edited, setEdited] = useState<Uint8Array | null>(null);
  const [undo, setUndo] = useState<Uint8Array[]>([]);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState(1);
  const [name, setName] = useState('마법사');
  const [library, setLibrary] = useState<PixelAsset[]>(loadLibrary);
  const [overrides, setOverrides] = useState<Record<string, string>>(loadOverrides);
  const [message, setMessage] = useState<string | null>(null);
  const [mapJson, setMapJson] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof PixelizeOptions>(k: K, v: PixelizeOptions[K]) => setOpts((o) => ({ ...o, [k]: v }));

  /** 변환 (옵션·원본이 바뀔 때마다) */
  const result = useMemo<{ sprite?: PixelImage; tiles?: TileSet }>(() => {
    if (opts.kind === 'tile') return { tiles: toTiles(source.image, { ...opts, size: opts.size, tilesX: opts.tilesX ?? 8 }) };
    return { sprite: pixelize(source.image, opts) };
  }, [source, opts]);

  // 새 변환 결과가 나오면 편집 내용은 초기화
  useEffect(() => {
    setEdited(null);
    setUndo([]);
    setMapJson(null);
  }, [result]);

  useEffect(() => {
    applyAssets(library, overrides);
  }, [library, overrides]);

  const sprite = result.sprite;
  const pixels = edited ?? sprite?.pixels;
  const frames = useMemo(
    () => (sprite && pixels ? framesFor(opts.kind, { ...sprite, pixels }) : []),
    [sprite, pixels, opts.kind],
  );

  const flash = (m: string) => {
    setMessage(m);
    window.setTimeout(() => setMessage((x) => (x === m ? null : x)), 3000);
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('이미지 파일(PNG, JPG, WebP 등)을 올려 주세요');
      return;
    }
    try {
      const s = await fileToImage(file);
      const base = file.name.replace(/\.[^.]+$/, '');
      setSource({ ...s, name: base });
      setName(base);
      setError(null);
    } catch {
      setError('이미지를 읽지 못했습니다. 다른 파일로 시도해 주세요');
    }
  };

  // 붙여넣기로 이미지 올리기
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (f) void loadFile(f);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const persist = (next: PixelAsset[], nextOverrides = overrides) => {
    // 썸네일이 바로 보이도록 렌더러에 먼저 등록
    applyAssets(next, nextOverrides);
    if (!saveLibrary(next)) flash('이 브라우저에는 저장할 수 없어 이번 세션에만 유지됩니다');
    setLibrary(next);
    saveOverrides(nextOverrides);
    setOverrides(nextOverrides);
  };

  const save = (replace?: string) => {
    const taken = library.map((a) => a.key);
    if (sprite && pixels) {
      const asset: PixelAsset = {
        format: 'playforge-asset', version: 1, key: assetKey(name, taken, opts.kind), name: name || '이름 없음',
        kind: opts.kind, size: opts.size, palette: sprite.palette, frames: frames.map(encodeFrame), frameMs: 260,
      };
      const nextOv = replace ? { ...overrides, [replace]: asset.key } : overrides;
      persist([...library, asset], nextOv);
      flash(replace ? `저장하고 '${replace}' 대신 쓰도록 했습니다` : `'${asset.name}'을 저장했습니다 (스프라이트 이름: ${asset.key})`);
      return;
    }
    if (result.tiles) {
      const t = result.tiles;
      const base = assetKey(name, taken, 'tileset');
      const assets = t.tiles.map<PixelAsset>((px, i) => ({
        format: 'playforge-asset', version: 1, key: `${base}_t${i}`, name: `${name || '타일셋'} 타일 ${i + 1}`,
        kind: 'tile', size: t.size, palette: t.palette, frames: [encodeFrame(px)], frameMs: 600,
        group: name || base,
      }));
      persist([...library, ...assets]);
      const legend = Object.fromEntries(Object.entries(t.legend).map(([ch, i]) => [ch, `${base}_t${i}`]));
      setMapJson(JSON.stringify({ width: t.map[0]!.length, height: t.map.length, tiles: t.map, legend }, null, 2));
      flash(`타일 ${assets.length}종을 저장했습니다. 아래 맵 JSON을 시나리오의 map에 붙여 넣으면 됩니다`);
    }
  };

  const remove = (keys: string[]) => {
    const nextOv = Object.fromEntries(Object.entries(overrides).filter(([, v]) => !keys.includes(v)));
    persist(library.filter((a) => !keys.includes(a.key)), nextOv);
  };

  /** 타일셋은 한 장의 카드로 묶어서 보여준다 */
  const singles = library.filter((a) => !a.group);
  const groups = [...new Set(library.filter((a) => a.group).map((a) => a.group!))].map((g) => ({
    name: g,
    items: library.filter((a) => a.group === g),
  }));

  const setReplace = (assetKeyName: string, target: string) => {
    const next = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== assetKeyName));
    if (target) next[target] = assetKeyName;
    persist(library, next);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash('복사했습니다');
    } catch {
      flash('복사하지 못했습니다. 텍스트를 직접 선택해 복사해 주세요');
    }
  };

  return (
    <div className="workshop">
      <header className="ws-head">
        <div className="head-row">
          <button className="link" onClick={onExit}>
            ← 처음으로
          </button>
          <ThemeToggle />
        </div>
        <h1>도트 공방</h1>
        <p className="muted">일러스트 한 장을 게임용 도트로 바꿉니다. 결과는 직접 고칠 수 있고, 저장하면 게임에서 바로 쓸 수 있습니다.</p>
      </header>

      <div className="ws-grid">
        {/* 1. 원본 */}
        <section className="ws-card">
          <h2>1. 원본 그림</h2>
          <div
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void loadFile(e.dataTransfer.files[0]);
            }}
          >
            <img src={source.url} alt="원본" />
          </div>
          <input
            ref={fileRef}
            id="ws-file"
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => void loadFile(e.target.files?.[0])}
          />
          <button onClick={() => fileRef.current?.click()}>내 그림 올리기</button>
          <p className="muted small">끌어다 놓거나 붙여넣기(Ctrl+V)도 됩니다. 배경이 단색이면 자동으로 지워집니다.</p>
          {error && <p className="bad">{error}</p>}
          <div className="samples">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                className="ghost"
                onClick={() => {
                  setSource({ ...sampleImage(s.id), name: s.label.replace('예시: ', '') });
                  setName(s.label.replace('예시: ', ''));
                  setOpts((o) => ({ ...o, kind: s.kind }));
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>

        {/* 2. 결과·편집 */}
        <section className="ws-card ws-result">
          <h2>2. 도트 결과</h2>
          {sprite && pixels && (
            <>
              <div className="editor-row">
                <PixelEditor
                  pixels={pixels}
                  size={opts.size}
                  palette={sprite.palette}
                  tool={tool}
                  color={color}
                  onStroke={() => setUndo((u) => [...u.slice(-29), pixels])}
                  onChange={setEdited}
                  onPick={(c) => {
                    setColor(c);
                    setTool(c === 0 ? 'eraser' : 'pen');
                  }}
                />
                <div className="preview-col">
                  <small className="muted">{opts.kind === 'character' ? '걷기 미리보기' : '미리보기'}</small>
                  <AnimPreview frames={frames} size={opts.size} palette={sprite.palette} />
                </div>
              </div>
              <div className="tools" role="group" aria-label="편집 도구">
                {(
                  [
                    ['pen', '펜'],
                    ['eraser', '지우개'],
                    ['fill', '채우기'],
                    ['picker', '스포이드'],
                  ] as const
                ).map(([k, l]) => (
                  <button key={k} className={tool === k ? 'on' : ''} onClick={() => setTool(k)}>
                    {l}
                  </button>
                ))}
                <button
                  disabled={!undo.length}
                  onClick={() => {
                    setEdited(undo[undo.length - 1]!);
                    setUndo((u) => u.slice(0, -1));
                  }}
                >
                  되돌리기
                </button>
                <button disabled={!edited} className="ghost" onClick={() => setEdited(null)}>
                  편집 초기화
                </button>
              </div>
              <div className="swatches" role="group" aria-label="색">
                {sprite.palette.map((c, i) =>
                  i === 0 ? null : (
                    <button
                      key={i}
                      className={`swatch ${color === i && tool !== 'eraser' ? 'on' : ''}`}
                      style={{ background: c ?? undefined }}
                      title={c ?? ''}
                      aria-label={`색 ${c}`}
                      onClick={() => {
                        setColor(i);
                        if (tool === 'eraser' || tool === 'picker') setTool('pen');
                      }}
                    />
                  ),
                )}
              </div>
              {edited && <p className="muted small">옵션을 바꾸면 편집한 내용은 사라집니다.</p>}
            </>
          )}
          {result.tiles && <TilesView tiles={result.tiles} />}
        </section>

        {/* 3. 옵션·저장 */}
        <section className="ws-card">
          <h2>3. 옵션</h2>
          <div className="form">
            <label>
              <span>종류</span>
              <select id="ws-kind" value={opts.kind} onChange={(e) => set('kind', e.target.value as AssetKind)}>
                {(Object.keys(KIND_LABEL) as AssetKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{opts.kind === 'tile' ? '타일 한 칸 크기' : '크기'}</span>
              <select id="ws-size" value={opts.size} onChange={(e) => set('size', Number(e.target.value))}>
                {RESOLUTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} x {n}
                  </option>
                ))}
              </select>
            </label>
            {opts.kind === 'tile' && (
              <label>
                <span>가로 타일 수 ({opts.tilesX})</span>
                <input id="ws-tilesx" type="range" min={2} max={24} value={opts.tilesX ?? 8} onChange={(e) => set('tilesX', Number(e.target.value))} />
              </label>
            )}
            <label>
              <span>팔레트</span>
              <select
                id="ws-palette"
                value={opts.palette === 'playforge' ? 'playforge' : 'auto'}
                onChange={(e) => set('palette', e.target.value === 'playforge' ? 'playforge' : 12)}
              >
                <option value="playforge">PlayForge 16색 (게임과 통일)</option>
                <option value="auto">그림에서 뽑기</option>
              </select>
            </label>
            {opts.palette !== 'playforge' && (
              <label>
                <span>색 수 ({opts.palette})</span>
                <input id="ws-colors" type="range" min={2} max={32} value={opts.palette} onChange={(e) => set('palette', Number(e.target.value))} />
              </label>
            )}
            <label>
              <span>표현</span>
              <select id="ws-method" value={opts.method} onChange={(e) => set('method', e.target.value as 'sharp' | 'smooth')}>
                <option value="sharp">선명하게 (칸마다 가장 많은 색)</option>
                <option value="smooth">부드럽게 (평균 색)</option>
              </select>
            </label>
            {opts.method === 'smooth' && (
              <label className="check">
                <input id="ws-dither" type="checkbox" checked={opts.dither} onChange={(e) => set('dither', e.target.checked)} />
                <span>디더링 (점 무늬로 중간색 표현)</span>
              </label>
            )}
            {opts.kind !== 'tile' && (
              <>
                <label className="check">
                  <input id="ws-bg" type="checkbox" checked={opts.removeBackground} onChange={(e) => set('removeBackground', e.target.checked)} />
                  <span>배경 자동 제거</span>
                </label>
                {opts.removeBackground && (
                  <>
                    <label>
                      <span>배경으로 볼 색 범위 ({Math.round(opts.tolerance * 100)})</span>
                      <input id="ws-tol" type="range" min={2} max={40} value={Math.round(opts.tolerance * 100)} onChange={(e) => set('tolerance', Number(e.target.value) / 100)} />
                    </label>
                    <label className="check">
                      <input id="ws-holes" type="checkbox" checked={opts.removeHoles} onChange={(e) => set('removeHoles', e.target.checked)} />
                      <span>선으로 둘러싸인 배경도 지우기</span>
                    </label>
                  </>
                )}
                <label className="check">
                  <input id="ws-outline" type="checkbox" checked={opts.outline} onChange={(e) => set('outline', e.target.checked)} />
                  <span>외곽선 1px</span>
                </label>
              </>
            )}
          </div>

          <h2>4. 저장</h2>
          <div className="form">
            <label>
              <span>이름</span>
              <input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button onClick={() => save()}>{opts.kind === 'tile' ? '타일셋 저장' : '내 에셋에 저장'}</button>
            {opts.kind === 'character' && (
              <button className="primary" onClick={() => save('hero')}>
                저장하고 국가 운영 주인공으로 쓰기
              </button>
            )}
          </div>
          {message && <p className="good">{message}</p>}
          {mapJson && (
            <div className="map-json">
              <small className="muted">시나리오 map에 붙여 넣을 내용</small>
              <textarea id="ws-mapjson" readOnly value={mapJson} />
              <button onClick={() => void copy(mapJson)}>복사</button>
            </div>
          )}
        </section>
      </div>

      <section className="ws-card library">
        <h2>내 에셋 ({singles.length + groups.length})</h2>
        {!library.length && <p className="muted">아직 저장한 에셋이 없습니다. 위에서 변환한 뒤 저장해 보세요.</p>}
        <div className="lib-grid">
          {groups.map((g) => (
            <figure key={g.name} className="group">
              <div className="strip">
                {g.items.slice(0, 8).map((a) => (
                  <img key={a.key} src={spriteDataUrl(a.key, 32)} alt="" />
                ))}
              </div>
              <figcaption>
                <strong>{g.name}</strong>
                <span className="muted small">타일셋 · {g.items.length}종</span>
                <code>
                  {g.items[0]!.key} … {g.items[g.items.length - 1]!.key}
                </code>
                <div className="row">
                  <button className="ghost danger" onClick={() => remove(g.items.map((a) => a.key))}>
                    삭제
                  </button>
                </div>
              </figcaption>
            </figure>
          ))}
          {singles.map((a) => {
            const target = Object.entries(overrides).find(([, v]) => v === a.key)?.[0] ?? '';
            return (
              <figure key={a.key}>
                <img src={spriteDataUrl(a.key, 64)} alt={a.name} />
                <figcaption>
                  <strong>{a.name}</strong>
                  <code>{a.key}</code>
                  <label>
                    <span className="muted small">게임에서 대신할 그림</span>
                    <select id={`ovr-${a.key}`} value={target} onChange={(e) => setReplace(a.key, e.target.value)}>
                      <option value="">쓰지 않음 (sprite 이름으로만)</option>
                      {REPLACEABLE[a.kind].map((r) => (
                        <option key={r.key} value={r.key} disabled={!(r.key in SPRITES)}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="row">
                    <button className="ghost" onClick={() => void copy(JSON.stringify(a))}>
                      JSON 복사
                    </button>
                    <button className="ghost danger" onClick={() => remove([a.key])}>
                      삭제
                    </button>
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function TilesView({ tiles }: { tiles: TileSet }) {
  const mapRef = useRef<HTMLCanvasElement>(null);
  const w = tiles.map[0]!.length;
  const h = tiles.map.length;
  const n = tiles.size;
  // 미리보기 캔버스는 가로 최대 1024px (256px 타일 24칸이면 6144px라 줄여서 그린다)
  const scale = Math.min(Math.max(1, Math.floor(420 / (w * n))), 1024 / (w * n)) || 1;
  const cw = Math.max(1, Math.round(w * n * scale));
  const ch = Math.max(1, Math.round(h * n * scale));
  useEffect(() => {
    const ctx = mapRef.current!.getContext('2d')!;
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.imageSmoothingQuality = 'high';
    const canvases = tiles.tiles.map((t) => pixelsToCanvas(t, n, n, tiles.palette));
    tiles.map.forEach((row, y) =>
      [...row].forEach((c, x) => {
        const x0 = Math.round(x * n * scale);
        const y0 = Math.round(y * n * scale);
        ctx.drawImage(canvases[tiles.legend[c]!]!, x0, y0, Math.round((x + 1) * n * scale) - x0, Math.round((y + 1) * n * scale) - y0);
      }),
    );
  }, [tiles, scale, n]);
  return (
    <div className="tiles-view">
      <canvas ref={mapRef} width={cw} height={ch} className="tile-map" />
      <p className="muted small">
        {w} x {h} 칸 맵, 서로 다른 타일 {tiles.tiles.length}종 (비슷한 타일은 하나로 합쳤습니다)
      </p>
      <div className="tile-set">
        {tiles.tiles.map((t, i) => (
          <TileThumb key={i} px={t} size={n} palette={tiles.palette} />
        ))}
      </div>
    </div>
  );
}

function TileThumb({ px, size, palette }: { px: Uint8Array; size: number; palette: readonly (string | null)[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cell = Math.max(1, Math.floor(40 / size));
  useEffect(() => drawPixels(ref.current!.getContext('2d')!, px, size, size, palette, cell), [px, size, palette, cell]);
  return <canvas ref={ref} width={size * cell} height={size * cell} className="tile-thumb" />;
}
