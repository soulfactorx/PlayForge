import {
  CLOTH, EMPTY_CHANCE, EYES, HAIRS, PRESETS, SKINS, SLOTS, allTags, dollFrame, gamePalette, getPart, listParts, partToJson,
  randomRecipe, recipeFromJson, setFromJson, type Part, type Preset, type Recipe, type Slot,
} from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ANIM_KEYS, DollAnim, DollThumb, SLOT_LABEL, animLabel, download, dollGif, downloadJson, exportSheet, type AnimKey,
} from './doll-ui';
import { ArtStylePanel } from './ArtStyle';
import { PartEditor } from './PartEditor';
import {
  REPLACE_TARGETS, applyCharacters, characterKey, dollVersion, importParts, loadCharacters, loadMyParts, loadMyPresets, loadOverrides, loadTiles,
  saveCharacters, saveMyPresets, saveOverrides, type SavedCharacter,
} from './store';
import { ThemeToggle } from './theme';

const CURRENT = 'playforge.doll.current';

function loadCurrent(): { recipe: Recipe; name: string } {
  try {
    const raw = JSON.parse(localStorage.getItem(CURRENT) ?? 'null') as { recipe: unknown; name: string } | null;
    if (raw) return { recipe: recipeFromJson(raw.recipe), name: String(raw.name ?? '') };
  } catch {
    // 처음
  }
  return { recipe: PRESETS[0]!.recipe, name: PRESETS[0]!.name };
}

/** 파츠가 쓰는 색 채널 중 자리별로 바꿀 수 있는 것 (p·q·a) */
function partChannels(p: Part | undefined): ('p' | 'q' | 'a')[] {
  if (!p) return [];
  const used = new Set<number>();
  for (const l of p.layers) for (const v of l.px) if (v) used.add(Math.floor((v - 1) / 5));
  return (['p', 'q', 'a'] as const).filter((ch) => used.has(['skin', 'hair', 'eye', 'p', 'q', 'a'].indexOf(ch)));
}

export function Swatches({ value, colors: own, onChange, label }: { value: string; colors: readonly string[]; onChange: (c: string) => void; label: string }) {
  // 게임 팔레트가 있으면 그 색들만 보여 준다
  const colors = gamePalette() ?? own;
  return (
    <div className="swatch-row">
      <span className="small">{label}</span>
      <div className="swatches">
        {colors.map((c) => (
          <button key={c} className={`sw${c === value ? ' on' : ''}`} style={{ background: c }} title={c} aria-label={`${label} ${c}`} onClick={() => onChange(c)} />
        ))}
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label} 직접 고르기`} />
      </div>
    </div>
  );
}

/** 한 프레임에 쓰인 색 수 (외곽선 포함) */
function colorCount(r: Recipe, _v: number): number {
  const f = dollFrame(r, 'idle', 'down', 0);
  return new Set(Array.from(f.px).filter(Boolean)).size;
}

export function DollStudio({ onExit }: { onExit: () => void }) {
  const init = useMemo(loadCurrent, []);
  const [recipe, setRecipe] = useState<Recipe>(init.recipe);
  const [name, setName] = useState(init.name);
  const [slot, setSlot] = useState<Slot>('hair');
  const [locks, setLocks] = useState<Set<Slot>>(new Set(['body']));
  const [keepColors, setKeepColors] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [anim, setAnim] = useState<AnimKey>('walk');
  const [batch, setBatch] = useState<Recipe[] | null>(null);
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const [myPresets, setMyPresets] = useState<Preset[]>(loadMyPresets);
  const [chars, setChars] = useState<SavedCharacter[]>(loadCharacters);
  const [overrides, setOverrides] = useState<Record<string, string>>(loadOverrides);
  const [target, setTarget] = useState('hero');
  const [editing, setEditing] = useState<{ part?: Part; slot: Slot } | null>(null);
  const [version, setVersion] = useState(dollVersion);
  const [gray, setGray] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CURRENT, JSON.stringify({ recipe, name }));
    } catch {
      // 저장 못 하는 환경
    }
  }, [recipe, name]);

  const allTagList = useMemo(() => allTags(), [version]);
  const slotParts = useMemo(() => {
    const q = search.trim();
    return listParts(slot).filter((p) => (!tags.length || p.tags.some((t) => tags.includes(t))) && (!q || p.name.includes(q) || p.tags.some((t) => t.includes(q))));
  }, [slot, tags, search, version]);

  const setPart = (s: Slot, id: string | null) => setRecipe((r) => ({ ...r, parts: { ...r.parts, [s]: id } }));
  const setSlotColor = (s: Slot, ch: 'p' | 'q' | 'a', c: string) =>
    setRecipe((r) => ({ ...r, colors: { ...r.colors, slots: { ...r.colors.slots, [s]: { ...r.colors.slots?.[s], [ch]: c } } } }));

  const toggleLock = (s: Slot) => setLocks((l) => {
    const n = new Set(l);
    if (n.has(s)) n.delete(s);
    else n.add(s);
    return n;
  });

  const randomOpts = () => ({
    tags,
    locked: Object.fromEntries([...locks].map((s) => [s, recipe.parts[s] ?? null])),
    ...(keepColors ? { keepColors: recipe.colors, keepSlotColors: true } : {}),
  });

  const roll = () => {
    const s = seed + 1;
    setSeed(s);
    setRecipe(randomRecipe(s * 7919, randomOpts(), recipe));
    setName('');
  };

  const rollBatch = () => {
    const s = seed + 20;
    setSeed(s);
    setBatch(Array.from({ length: 20 }, (_, i) => randomRecipe((s + i) * 7919, randomOpts(), recipe)));
  };

  const current = getPart(recipe.parts[slot] ?? '');
  const channels = partChannels(current);

  const saveChar = (useAs?: string) => {
    const nm = name.trim() || '이름 없는 캐릭터';
    const key = characterKey(nm, [...chars, ...loadTiles()].map((c) => c.key));
    const next = [...chars, { key, name: nm, recipe }];
    const ov = useAs ? { ...overrides, [useAs]: key } : overrides;
    applyCharacters(next, ov);
    const ok = saveCharacters(next);
    saveOverrides(ov);
    setChars(next);
    setOverrides(ov);
    const label = REPLACE_TARGETS.find(([k]) => k === useAs)?.[1];
    setMsg({ text: (useAs ? `저장하고 '${label}' 대신 쓰도록 했습니다.` : `'${nm}'을 저장했습니다 (스프라이트 이름: ${key}).`) + (ok ? '' : ' 이 브라우저에 저장하지 못해 이번에만 유지됩니다.') });
  };

  const removeChar = (key: string) => {
    const next = chars.filter((c) => c.key !== key);
    const ov = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== key));
    applyCharacters(next, ov);
    saveCharacters(next);
    saveOverrides(ov);
    setChars(next);
    setOverrides(ov);
  };

  const savePreset = () => {
    const nm = name.trim() || `내 프리셋 ${myPresets.length + 1}`;
    const next = [...myPresets, { id: `my-${Date.now().toString(36)}`, name: nm, tags: [], recipe }];
    setMyPresets(next);
    saveMyPresets(next);
    setMsg({ text: `프리셋 '${nm}'을 저장했습니다.` });
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { format?: string };
      if (data.format === 'playforge-doll-set') {
        const set = setFromJson(data);
        importParts(set.parts);
        const next = [...myPresets, ...set.presets];
        setMyPresets(next);
        saveMyPresets(next);
        setVersion(dollVersion());
        setMsg({ text: `세트를 가져왔습니다: 파츠 ${set.parts.length}개, 프리셋 ${set.presets.length}개.` });
      } else {
        setRecipe(recipeFromJson((data as { recipe?: unknown }).recipe ?? data));
        setMsg({ text: '캐릭터 조합을 불러왔습니다.' });
      }
    } catch (e) {
      setMsg({ text: `불러오지 못했습니다: ${e instanceof Error ? e.message : String(e)}`, bad: true });
    }
  };

  const exportSet = () => {
    downloadJson('playforge-set.json', {
      format: 'playforge-doll-set', version: 1, name: '내 캐릭터 세트',
      parts: loadMyParts().map(partToJson), presets: myPresets,
    });
  };

  if (editing) {
    return (
      <PartEditor
        recipe={recipe}
        slot={editing.slot}
        part={editing.part}
        onClose={(saved) => {
          setEditing(null);
          setVersion(dollVersion());
          if (saved) {
            setSlot(saved.slot);
            setPart(saved.slot, saved.id);
            setMsg({ text: `파츠 '${saved.name}'을 저장하고 입혔습니다.` });
          }
        }}
      />
    );
  }

  return (
    <div className="workshop studio">
      <header className="ws-head">
        <div className="head-row">
          <button className="link" onClick={onExit}>
            ← 처음으로
          </button>
          <ThemeToggle />
        </div>
        <h1>캐릭터 공방</h1>
        <p className="muted">
          모든 캐릭터는 같은 기준 몸체(32px, 2.5등신)를 쓰고, 파츠를 조합해 만듭니다. 파츠는 몸의 부위에 붙어 있어 27가지 동작과 4방향이
          자동으로 따라 움직입니다.
        </p>
      </header>

      <div className="ws-grid">
        <section className="ws-card">
          <h2>미리보기</h2>
          <div className={gray ? 'grayscale' : ''}>
            <DollAnim recipe={recipe} anim={anim} scale={3} version={version} />
          </div>
          <div className="row wrap small">
            <label className="check small">
              <input id="ds-gray" type="checkbox" checked={gray} onChange={(e) => setGray(e.target.checked)} />
              <span>흑백으로 보기 (명암만으로 잘 보이는지)</span>
            </label>
            <span className="muted">색 {colorCount(recipe, version)}개</span>
          </div>
          <div className="anim-chips">
            {ANIM_KEYS.map((a) => (
              <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>
                {animLabel(a)}
              </button>
            ))}
          </div>
          <div className="row wrap">
            <button className="primary" onClick={roll}>
              무작위
            </button>
            <button onClick={rollBatch}>여러 명 찍기</button>
            <label className="check small">
              <input id="ds-keepcolors" type="checkbox" checked={keepColors} onChange={(e) => setKeepColors(e.target.checked)} />
              <span>색은 그대로</span>
            </label>
          </div>
          <p className="muted small">무작위는 잠근 자리(🔒)와 고른 꼬리표를 지킵니다.</p>
          <label className="pick">
            <span>이름</span>
            <input id="ds-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="캐릭터 이름" />
          </label>
          <div className="form">
            <button onClick={() => saveChar()}>내 캐릭터에 저장</button>
            <label>
              <span>게임에서 대신할 인물</span>
              <select id="ds-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                {REPLACE_TARGETS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" onClick={() => saveChar(target)}>
              저장하고 게임에서 쓰기
            </button>
          </div>
          {msg && <p className={msg.bad ? 'bad small' : 'good small'}>{msg.text}</p>}
          <h3>내보내기 · 불러오기</h3>
          <div className="row wrap">
            <button
              onClick={() => {
                const { png, meta } = exportSheet(recipe, name || 'character');
                download(`${name || 'character'}-sheet.png`, png);
                downloadJson(`${name || 'character'}-sheet.json`, meta);
              }}
            >
              스프라이트 시트 (PNG+JSON)
            </button>
            <button onClick={() => dollGif(recipe, anim, name || 'character')}>지금 동작 GIF</button>
            <button onClick={() => downloadJson(`${name || 'character'}.json`, { name, recipe })}>조합 (JSON)</button>
            <button onClick={exportSet}>내 파츠·프리셋 세트</button>
            <input ref={fileRef} id="ds-import" type="file" accept=".json,application/json" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
            <button onClick={() => fileRef.current?.click()}>불러오기</button>
          </div>
        </section>

        <section className="ws-card ws-result">
          <h2>파츠</h2>
          <div className="slot-tabs" role="tablist">
            {SLOTS.filter((s) => s !== 'body').map((s) => {
              const p = getPart(recipe.parts[s] ?? '');
              return (
                <div key={s} className={`slot-tab${slot === s ? ' on' : ''}`}>
                  <button role="tab" aria-selected={slot === s} onClick={() => setSlot(s)}>
                    <b>{SLOT_LABEL[s]}</b>
                    <span className="small">{p?.name ?? '없음'}</span>
                  </button>
                  <button
                    className={`lock${locks.has(s) ? ' on' : ''}`}
                    aria-label={`${SLOT_LABEL[s]} 잠그기`}
                    title={locks.has(s) ? '잠김: 무작위에서 바뀌지 않음' : '무작위에서 바뀜'}
                    onClick={() => toggleLock(s)}
                  >
                    {locks.has(s) ? '🔒' : '🔓'}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="filters">
            <input id="ds-search" type="search" placeholder="파츠 이름·꼬리표 찾기" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="tag-chips">
              {allTagList.map((t) => (
                <button key={t} className={tags.includes(t) ? 'on' : ''} onClick={() => setTags((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]))}>
                  {t}
                </button>
              ))}
              {tags.length > 0 && (
                <button className="ghost" onClick={() => setTags([])}>
                  필터 지우기
                </button>
              )}
            </div>
          </div>
          <div className="part-grid">
            {EMPTY_CHANCE[slot] > 0 && (
              <button className={!recipe.parts[slot] ? 'on' : ''} onClick={() => setPart(slot, null)}>
                <span className="none-box">없음</span>
                <span className="small">없음</span>
              </button>
            )}
            {slotParts.map((p) => (
              <button key={p.id} className={recipe.parts[slot] === p.id ? 'on' : ''} onClick={() => setPart(slot, p.id)} title={p.tags.join(', ')}>
                <DollThumb recipe={{ ...recipe, parts: { ...recipe.parts, [slot]: p.id } }} dir={slot === 'back' || slot === 'tail' ? 'up' : 'down'} size={64} version={version} />
                <span className="small">
                  {p.custom ? '★ ' : ''}
                  {p.name}
                </span>
              </button>
            ))}
            {!slotParts.length && <p className="muted small">필터에 맞는 파츠가 없습니다.</p>}
          </div>
          <div className="row wrap">
            <button disabled={!current} onClick={() => current && setEditing({ part: current, slot })}>
              {current?.custom ? '이 파츠 편집' : '이 파츠를 복사해 편집'}
            </button>
            <button onClick={() => setEditing({ slot })}>새 {SLOT_LABEL[slot]} 파츠 만들기</button>
          </div>
        </section>

        <section className="ws-card">
          <h2>그림 스타일</h2>
          <ArtStylePanel onChange={() => setVersion(dollVersion())} />
          <h2>색</h2>
          <Swatches label="피부" value={recipe.colors.skin} colors={SKINS} onChange={(c) => setRecipe((r) => ({ ...r, colors: { ...r.colors, skin: c } }))} />
          <Swatches label="머리색" value={recipe.colors.hair} colors={HAIRS} onChange={(c) => setRecipe((r) => ({ ...r, colors: { ...r.colors, hair: c } }))} />
          <Swatches label="눈동자" value={recipe.colors.eye} colors={EYES} onChange={(c) => setRecipe((r) => ({ ...r, colors: { ...r.colors, eye: c } }))} />
          {current && channels.length > 0 && <h3>{SLOT_LABEL[slot]}: {current.name}</h3>}
          {current &&
            channels.map((ch) => (
              <Swatches
                key={ch}
                label={{ p: '주색', q: '보조색', a: '포인트' }[ch]}
                value={recipe.colors.slots?.[slot]?.[ch] ?? current.colors?.[ch] ?? '#3e6ec8'}
                colors={CLOTH}
                onChange={(c) => setSlotColor(slot, ch, c)}
              />
            ))}

          <h2>프리셋</h2>
          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button key={p.id} onClick={() => { setRecipe(p.recipe); setName(p.name); }} title={p.tags.join(', ')}>
                <DollThumb recipe={p.recipe} size={48} version={version} />
                <span className="small">{p.name}</span>
              </button>
            ))}
          </div>
          <h3>내 프리셋</h3>
          <div className="preset-grid">
            {myPresets.map((p) => (
              <div key={p.id} className="preset-mine">
                <button onClick={() => { setRecipe(p.recipe); setName(p.name); }}>
                  <DollThumb recipe={p.recipe} size={48} version={version} />
                  <span className="small">{p.name}</span>
                </button>
                <button
                  className="ghost x"
                  aria-label={`${p.name} 지우기`}
                  onClick={() => {
                    const next = myPresets.filter((x) => x.id !== p.id);
                    setMyPresets(next);
                    saveMyPresets(next);
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button onClick={savePreset}>지금 조합을 프리셋으로 저장</button>
        </section>
      </div>

      {batch && (
        <section className="ws-card batch">
          <div className="row wrap">
            <h2>여러 명 찍기</h2>
            <button onClick={rollBatch}>다시 찍기</button>
            <button className="ghost" onClick={() => setBatch(null)}>
              닫기
            </button>
          </div>
          <p className="muted small">마음에 드는 캐릭터를 누르면 지금 조합으로 가져옵니다. 잠근 자리와 꼬리표 필터를 지킵니다.</p>
          <div className="batch-grid">
            {batch.map((r, i) => (
              <button key={i} onClick={() => { setRecipe(r); setName(''); }}>
                <DollThumb recipe={r} size={64} version={version} />
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="ws-card library">
        <h2>내 캐릭터 ({chars.length})</h2>
        {chars.length === 0 && <p className="muted small">저장한 캐릭터가 여기에 모입니다. 게임 속 인물을 대신할 수 있습니다.</p>}
        <div className="lib-grid">
          {chars.map((c) => (
            <div key={c.key} className="lib-item">
              <DollThumb recipe={c.recipe} size={64} version={version} />
              <div>
                <b>{c.name}</b>
                <div className="small muted">{c.key}</div>
                {Object.entries(overrides)
                  .filter(([, v]) => v === c.key)
                  .map(([k]) => (
                    <div key={k} className="small good">
                      게임: {REPLACE_TARGETS.find(([t]) => t === k)?.[1] ?? k}
                    </div>
                  ))}
                <div className="row wrap">
                  <button onClick={() => { setRecipe(c.recipe); setName(c.name); }}>불러오기</button>
                  <button className="ghost" onClick={() => removeChar(c.key)}>
                    지우기
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {Object.values(overrides).some((v) => chars.some((c) => c.key === v)) && (
          <button
            className="ghost"
            onClick={() => {
              // 타일·꾸러미 교체는 그대로 두고 인물만
              const mine = new Set(chars.map((c) => c.key));
              const ov = Object.fromEntries(Object.entries(overrides).filter(([, v]) => !mine.has(v)));
              setOverrides(ov);
              saveOverrides(ov);
              applyCharacters(chars, ov);
            }}
          >
            게임 인물 교체 모두 되돌리기
          </button>
        )}
      </section>
    </div>
  );
}
