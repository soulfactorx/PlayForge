import {
  DEFAULT_OBJECT, DEFAULT_TILE, DETAILS, GEN_SIZE, MATERIALS, OBJECTS, assetRecipeFromJson, generateAsset, snapColor,
  type AssetRecipe, type DetailId, type EdgeId, type Generated, type MaterialId, type ObjectId,
} from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PalettePicker } from './ArtStyle';
import { Swatches } from './DollStudio';
import { download, downloadGif, downloadJson } from './doll-ui';
import { pixelsToCanvas } from './draw';
import {
  TILE_TARGETS, applyAssets, characterKey, loadCharacters, loadOverrides, loadTiles, saveOverrides, saveTiles, type SavedTile,
} from './store';
import { ThemeToggle } from './theme';

const S = GEN_SIZE;
const COLORS = ['#5fa84a', '#2f7a52', '#a0713f', '#e2c37c', '#dfeaf5', '#8d8f9c', '#b0553f', '#3f8fd0', '#e8561c', '#9fd4ee', '#a8324a', '#8a4ab0', '#d8782c', '#3c3a54'];
const EDGES: Record<EdgeId, string> = { none: '없음 (끝없이 이어짐)', soft: '둥근 테두리', cliff: '절벽 (아래에 옆면)' };

/** 이음 타일 보여 주기용 모양 */
const BLOB = ['.####.', '######', '##..##', '.#####', '..###.'];

const canvasOf = (g: Generated, f: Uint8Array) => pixelsToCanvas(f, S, S, g.palette.map((c) => (c ? snapColor(c) : c)));

const thumbs = new Map<string, string>();
function thumb(r: AssetRecipe, v: number): string {
  const k = `${v}|${JSON.stringify(r)}`;
  let u = thumbs.get(k);
  if (!u) {
    const g = generateAsset(r);
    u = canvasOf(g, g.frames[0]!).toDataURL();
    if (thumbs.size > 400) thumbs.clear();
    thumbs.set(k, u);
  }
  return u;
}

const rnd = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!;

export function TileStudio({ onExit }: { onExit: () => void }) {
  const [recipe, setRecipe] = useState<AssetRecipe>(DEFAULT_TILE);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [keepColor, setKeepColor] = useState(false);
  const [batch, setBatch] = useState<AssetRecipe[] | null>(null);
  const [mine, setMine] = useState<SavedTile[]>(loadTiles);
  const [overrides, setOverrides] = useState(loadOverrides);
  const [target, setTarget] = useState('grass');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pv, setPv] = useState(0);
  const ref = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const tags = useMemo(() => [...new Set([...Object.values(MATERIALS), ...Object.values(OBJECTS)].flatMap((k) => k.tags))], []);
  const mats = (Object.keys(MATERIALS) as MaterialId[]).filter((m) => !tag || MATERIALS[m].tags.includes(tag));
  const objs = (Object.keys(OBJECTS) as ObjectId[]).filter((o) => !tag || OBJECTS[o].tags.includes(tag));
  const made = useMemo(() => generateAsset(recipe), [recipe]);

  // 미리보기: 타일은 이어 붙여서, 테두리가 있으면 이음 모양으로, 오브젝트는 풀밭 위에
  useEffect(() => {
    const c = ref.current!;
    const cols = 6;
    const rows = 5;
    c.width = cols * S;
    c.height = rows * S;
    const ctx = c.getContext('2d')!;
    const frames = made.frames.map((f) => canvasOf(made, f));
    const auto = made.auto?.map((f) => canvasOf(made, f));
    const bg = generateAsset({ ...DEFAULT_TILE, material: recipe.kind === 'tile' && recipe.material === 'grass' ? 'dirt' : 'grass', color: recipe.kind === 'tile' && recipe.material === 'grass' ? MATERIALS.dirt.color : MATERIALS.grass.color, detail: 'none' });
    const under = canvasOf(bg, bg.frames[0]!);
    const has = (x: number, y: number) => BLOB[y]?.[x] === '#';
    let i = 0;
    const draw = () => {
      const f = frames[i % frames.length]!;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        if (recipe.kind === 'tile' && !auto) {
          ctx.drawImage(f, x * S, y * S);
          continue;
        }
        ctx.drawImage(under, x * S, y * S);
        if (recipe.kind === 'object') {
          if ((x * 2 + y * 3) % 5 === 1) ctx.drawImage(f, x * S, y * S);
        } else if (has(x, y)) {
          const m = (has(x, y - 1) ? 1 : 0) | (has(x + 1, y) ? 2 : 0) | (has(x, y + 1) ? 4 : 0) | (has(x - 1, y) ? 8 : 0);
          ctx.drawImage(m === 15 ? f : auto![m]!, x * S, y * S);
        }
      }
      i++;
    };
    draw();
    if (frames.length < 2) return;
    const id = window.setInterval(draw, made.frameMs);
    return () => window.clearInterval(id);
  }, [made, recipe, pv]);

  const randomOne = (): AssetRecipe => {
    const seed = Math.floor(Math.random() * 1e6);
    if (recipe.kind === 'object') {
      const o = objs.length ? rnd(objs) : recipe.object;
      return { ...recipe, object: o, color: keepColor ? recipe.color : Math.random() < 0.5 ? OBJECTS[o].color : rnd(COLORS), scale: 0.7 + Math.random() * 0.3, seed };
    }
    const m = mats.length ? rnd(mats) : recipe.material;
    const d = rnd(Object.keys(DETAILS) as DetailId[]);
    return {
      ...recipe, material: m, color: keepColor ? recipe.color : Math.random() < 0.6 ? MATERIALS[m].color : rnd(COLORS), detail: d,
      detailColor: DETAILS[d].color, density: Math.floor(Math.random() * 6), scale: rnd([0.7, 1, 1, 1.4]), seed,
    };
  };

  const label = recipe.kind === 'tile' ? MATERIALS[recipe.material].name : OBJECTS[recipe.object].name;
  const fileName = (name.trim() || label).replace(/\s+/g, '_');

  const persist = (tiles: SavedTile[], ov: Record<string, string>) => {
    const ok = saveTiles(tiles);
    saveOverrides(ov);
    applyAssets(loadCharacters(), tiles, ov);
    setMine(tiles);
    setOverrides(ov);
    return ok;
  };
  const save = (as?: string) => {
    const nm = name.trim() || label;
    const chars = loadCharacters();
    const key = characterKey(nm, [...chars, ...mine].map((c) => c.key)).replace(/^my_char/, 'my_tile');
    const taken = new Set([...chars, ...mine].map((c) => c.key));
    let k = key;
    for (let i = 2; taken.has(k); i++) k = `${key}_${i}`;
    const ok = persist([...mine, { key: k, name: nm, recipe }], as ? { ...overrides, [as]: k } : overrides);
    const t = TILE_TARGETS.find(([x]) => x === as)?.[1];
    setMsg({ text: (as ? `저장하고 게임의 '${t}' 대신 쓰도록 했습니다.` : `'${nm}'을 저장했습니다 (스프라이트 이름: ${k}).`) + (ok ? '' : ' 이 브라우저에 저장하지 못해 이번에만 유지됩니다.') });
  };

  /** 시트: 이음 타일이면 4x4 (번호 = 위1·오른쪽2·아래4·왼쪽8), 아니면 프레임을 한 줄로 */
  const exportPng = () => {
    const fs = made.auto ?? made.frames;
    const cols = made.auto ? 4 : fs.length;
    const c = document.createElement('canvas');
    c.width = cols * S;
    c.height = Math.ceil(fs.length / cols) * S;
    fs.forEach((f, i) => c.getContext('2d')!.drawImage(canvasOf(made, f), (i % cols) * S, Math.floor(i / cols) * S));
    download(`${fileName}.png`, c.toDataURL('image/png'));
  };

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text()) as { recipe?: unknown; name?: string };
      setRecipe(assetRecipeFromJson(raw.recipe ?? raw));
      if (raw.name) setName(String(raw.name));
      setMsg({ text: '조합을 불러왔습니다.' });
    } catch (e) {
      setMsg({ text: `불러오지 못했습니다: ${e instanceof Error ? e.message : String(e)}`, bad: true });
    }
  };

  const range = (id: string, text: string, value: number, min: number, max: number, step: number, on: (v: number) => void) => (
    <label className="pick">
      <span>{text}</span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );

  return (
    <div className="workshop studio">
      <header className="ws-head">
        <div className="head-row">
          <button className="link" onClick={onExit}>
            ← 처음으로
          </button>
          <div className="row wrap">
            <PalettePicker onChange={() => setPv((v) => v + 1)} />
            <ThemeToggle />
          </div>
        </div>
        <h1>타일 공방</h1>
        <p className="muted">바탕 재질·색·장식·테두리를 조합해 이음새 없는 타일을, 모양·색·크기를 조합해 나무·바위·보석을 만듭니다. 도트 밀도는 캐릭터와 같은 32칸입니다.</p>
      </header>
      <div className="ws-grid">
        <section className="ws-card">
          <h2>미리보기</h2>
          <canvas ref={ref} className="tile-preview" aria-label="이어 붙인 모습" />
          <div className="row wrap">
            <button className="primary" onClick={() => { setRecipe(randomOne()); setName(''); }}>
              무작위
            </button>
            <button onClick={() => setBatch(Array.from({ length: 24 }, randomOne))}>여러 개 찍기</button>
            <button onClick={() => setRecipe({ ...recipe, seed: recipe.seed + 1 })}>다른 무늬</button>
            <label className="check small">
              <input id="ts-keep" type="checkbox" checked={keepColor} onChange={(e) => setKeepColor(e.target.checked)} />
              <span>색은 그대로</span>
            </label>
          </div>
          <label className="pick">
            <span>이름</span>
            <input id="ts-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={label} />
          </label>
          <div className="form">
            <button onClick={() => save()}>내 타일에 저장</button>
            <label>
              <span>게임에서 대신할 그림</span>
              <select id="ts-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                {TILE_TARGETS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" onClick={() => save(target)}>
              저장하고 게임에서 쓰기
            </button>
          </div>
          {msg && <p className={msg.bad ? 'bad small' : 'good small'}>{msg.text}</p>}
          <h3>내보내기 · 불러오기</h3>
          <div className="row wrap">
            <button onClick={exportPng}>{made.auto ? '이음 타일 16장 (PNG 4×4)' : 'PNG'}</button>
            {made.frames.length > 1 && <button onClick={() => downloadGif(`${fileName}.gif`, made.frames.map((f) => canvasOf(made, f)), made.frames.map(() => made.frameMs), 6)}>GIF</button>}
            <button onClick={() => downloadJson(`${fileName}.json`, { name: name || label, recipe })}>조합 (JSON)</button>
            <input ref={fileRef} id="ts-import" type="file" accept=".json,application/json" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
            <button onClick={() => fileRef.current?.click()}>불러오기</button>
          </div>
        </section>

        <section className="ws-card ws-result">
          <div className="tools" role="group" aria-label="종류">
            <button className={recipe.kind === 'tile' ? 'on' : ''} onClick={() => setRecipe(DEFAULT_TILE)}>
              타일
            </button>
            <button className={recipe.kind === 'object' ? 'on' : ''} onClick={() => setRecipe(DEFAULT_OBJECT)}>
              오브젝트
            </button>
          </div>
          <div className="tag-chips filters">
            {tags.map((t) => (
              <button key={t} className={tag === t ? 'on' : ''} onClick={() => setTag(tag === t ? '' : t)}>
                {t}
              </button>
            ))}
          </div>
          <div className="part-grid">
            {recipe.kind === 'tile'
              ? mats.map((m) => (
                <button key={m} className={recipe.material === m ? 'on' : ''} onClick={() => setRecipe({ ...recipe, material: m, color: keepColor ? recipe.color : MATERIALS[m].color })}>
                  <img className="doll-thumb" src={thumb({ ...DEFAULT_TILE, material: m, color: MATERIALS[m].color, detail: 'none' }, pv)} width={64} height={64} alt="" />
                  <span className="small">{MATERIALS[m].name}</span>
                </button>
              ))
              : objs.map((o) => (
                <button key={o} className={recipe.object === o ? 'on' : ''} onClick={() => setRecipe({ ...recipe, object: o, color: keepColor ? recipe.color : OBJECTS[o].color })}>
                  <img className="doll-thumb" src={thumb({ ...DEFAULT_OBJECT, object: o, color: OBJECTS[o].color }, pv)} width={64} height={64} alt="" />
                  <span className="small">{OBJECTS[o].name}</span>
                </button>
              ))}
            {(recipe.kind === 'tile' ? mats : objs).length === 0 && <p className="muted small">이 꼬리표에 맞는 것이 없습니다.</p>}
          </div>
          {recipe.kind === 'tile' && (
            <>
              <h3>장식</h3>
              <div className="part-grid">
                {(Object.keys(DETAILS) as DetailId[]).map((d) => (
                  <button key={d} className={recipe.detail === d ? 'on' : ''} onClick={() => setRecipe({ ...recipe, detail: d, detailColor: DETAILS[d].color, density: recipe.density || 3 })}>
                    <img className="doll-thumb" src={thumb({ ...recipe, detail: d, detailColor: DETAILS[d].color, density: 4, edge: 'none' }, pv)} width={64} height={64} alt="" />
                    <span className="small">{DETAILS[d].name}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="ws-card">
          <h2>색과 모양</h2>
          <Swatches label={recipe.kind === 'tile' ? '바탕색' : '색'} value={recipe.color} colors={COLORS} onChange={(c) => setRecipe({ ...recipe, color: c })} />
          {recipe.kind === 'tile' && recipe.detail !== 'none' && (
            <Swatches label="장식 색" value={recipe.detailColor} colors={COLORS} onChange={(c) => setRecipe({ ...recipe, detailColor: c })} />
          )}
          {recipe.kind === 'object' && ['tree', 'oldtree', 'conifer'].includes(recipe.object) && (
            <Swatches label="줄기 색" value={recipe.color2} colors={['#7a4e2c', '#5a4032', '#a8774b', '#d8ccb8', '#4a3a4c']} onChange={(c) => setRecipe({ ...recipe, color2: c })} />
          )}
          {recipe.kind === 'tile' ? (
            <>
              {range('ts-density', `장식 개수 ${recipe.density}`, recipe.density, 0, 8, 1, (v) => setRecipe({ ...recipe, density: v }))}
              {range('ts-scale', `무늬 크기 ${recipe.scale}배`, recipe.scale, 0.5, 2, 0.1, (v) => setRecipe({ ...recipe, scale: v }))}
              <label className="pick">
                <span>테두리 (이웃에 맞춰 모양이 바뀜)</span>
                <select id="ts-edge" value={recipe.edge} onChange={(e) => setRecipe({ ...recipe, edge: e.target.value as EdgeId })}>
                  {(Object.keys(EDGES) as EdgeId[]).map((e) => (
                    <option key={e} value={e}>
                      {EDGES[e]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            range('ts-size', `크기 ${Math.round(recipe.scale * 100)}%`, recipe.scale, 0.6, 1, 0.05, (v) => setRecipe({ ...recipe, scale: v }))
          )}
          <h2>내 타일 ({mine.length})</h2>
          <div className="preset-grid">
            {mine.map((t) => (
              <div key={t.key} className="preset-mine">
                <button onClick={() => { setRecipe(t.recipe); setName(t.name); }} title={t.key}>
                  <img className="doll-thumb" src={thumb(t.recipe, pv)} width={48} height={48} alt="" />
                  <span className="small">{t.name}</span>
                </button>
                <button
                  className="ghost x"
                  aria-label={`${t.name} 지우기`}
                  onClick={() => persist(mine.filter((x) => x.key !== t.key), Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== t.key)))}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          {TILE_TARGETS.filter(([k]) => mine.some((t) => t.key === overrides[k])).map(([k, l]) => (
            <p key={k} className="small">
              게임의 <b>{l}</b> → {mine.find((t) => t.key === overrides[k])?.name}{' '}
              <button className="ghost" onClick={() => persist(mine, Object.fromEntries(Object.entries(overrides).filter(([x]) => x !== k)))}>
                되돌리기
              </button>
            </p>
          ))}
        </section>
      </div>
      {batch && (
        <section className="ws-card batch">
          <div className="row wrap">
            <h2>여러 개 찍기</h2>
            <button onClick={() => setBatch(Array.from({ length: 24 }, randomOne))}>다시 찍기</button>
            <button className="ghost" onClick={() => setBatch(null)}>
              닫기
            </button>
          </div>
          <div className="batch-grid">
            {batch.map((r, i) => (
              <button key={i} onClick={() => { setRecipe(r); setName(''); }}>
                <img className="doll-thumb" src={thumb(r, pv)} width={64} height={64} alt="" />
              </button>
            ))}
          </div>
        </section>
      )}
      <p className="muted small fx-credit">
        나무·바위·점묘·GIF 저장: <a href="https://github.com/mankidev/codixel">codixel</a> (MIT)
      </p>
    </div>
  );
}
