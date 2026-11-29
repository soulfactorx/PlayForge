import { ThemeToggle } from './theme';
import { assetKey, extractCharacter, type PixelAsset } from '@playforge/pixelizer';
import {
  ANIMS, BEARDS, BODIES, BROWS, DEFAULT_CHARACTER, DIRECTIONS, EARS, EYES, GENDERS, GLASSES, HAIR_STYLES, HATS, ITEMS,
  MOUTHS, NOSES, OUTFITS, PALETTE, RESOLUTIONS, TAILS, WINGS,
  characterSprite, randomCharacter, spriteDataUrl, type AnimName, type CharacterSpec, type Resolution,
} from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AiReadError, CLAUDE_MODELS, loadClaudeKey, loadClaudeModel, readWithClaude, saveClaudeKey, saveClaudeModel, type ClaudeModel,
} from './ai-claude';
import { readWithAi, type AiResult } from './ai-features';
import { applyAssets, loadLibrary, loadOverrides, saveLibrary, saveOverrides } from './assets';
import { getSample, sampleErrorText, type SampleFn } from './claude-runtime';
import { pixelsToCanvas } from './PixelEditor';
import { RigMode } from './RigMode';
import { answerId, getAnswer, putAnswer } from './cache';
import { UsageBadge } from './UsageBadge';
import { SAMPLES, fileToImage, sampleImage } from './samples';
import { RESOLUTION_LABELS } from './settings';

/** 바로 써 볼 수 있는 틀 조합 */
const PRESETS: { name: string; spec: Partial<CharacterSpec> }[] = [
  { name: '기사', spec: { outfit: 'armor', outfitColor: '#9a98a6', hat: 'helmet', hatColor: '#9a98a6', accent: '#c8403c', item: 'sword', cape: true, capeColor: '#c8403c', boots: true } },
  { name: '마법사', spec: { hair: '#e8e0f0', hairStyle: 'long', outfit: 'robe', outfitColor: '#6b3fa8', accent: '#f2d45c', hat: 'wizard', hatColor: '#6b3fa8', item: 'staff', itemColor: '#46b4e8' } },
  { name: '고양이 도적', spec: { hair: '#2a2233', hairStyle: 'short', ears: 'cat', earColor: '#2a2233', tail: 'cat', tailColor: '#2a2233', outfit: 'coat', outfitColor: '#2f6b3a', accent: '#f2d45c', item: 'sword', eyes: '#62a84e', boots: true } },
  { name: '천사', spec: { hair: '#f2d45c', hairStyle: 'long', ears: 'halo', outfit: 'dress', outfitColor: '#86bce8', accent: '#f4f0e8', wings: 'angel', wingColor: '#f4f0e8', eyes: '#3e6ec8' } },
  { name: '악마', spec: { skin: '#f0c8c8', hair: '#8a1f3c', hairStyle: 'bob', ears: 'horns', earColor: '#2a2233', wings: 'bat', wingColor: '#3a2440', tail: 'devil', tailColor: '#3a2440', outfit: 'dress', outfitColor: '#2a2233', accent: '#c8403c', eyes: '#c8403c', item: 'wand', itemColor: '#c8403c' } },
  { name: '용기사', spec: { hair: '#c8403c', hairStyle: 'spiky', outfit: 'armor', outfitColor: '#3e6e5a', accent: '#f2d45c', wings: 'dragon', wingColor: '#2f6b3a', tail: 'lizard', tailColor: '#2f6b3a', item: 'spear', boots: true } },
  { name: '여우 무녀', spec: { hair: '#f4f0e8', hairStyle: 'ponytail', ears: 'cat', earColor: '#e8903a', tail: 'fox', tailColor: '#e8903a', outfit: 'robe', outfitColor: '#f4f0e8', accent: '#c8403c', eyeStyle: 'happy', item: 'lantern' } },
  { name: '엘프 궁수', spec: { hair: '#f2d45c', hairStyle: 'long', ears: 'elf', earColor: '#f2c79a', outfit: 'tunic', outfitColor: '#2f6b3a', accent: '#a8774b', item: 'bow', hat: 'none', boots: true } },
  { name: '해적', spec: { hair: '#2a2233', hat: 'bandana', hatColor: '#c8403c', outfit: 'coat', outfitColor: '#3e3a5c', accent: '#f4f0e8', item: 'sword', boots: true, eyeStyle: 'dot' } },
  { name: '토끼 상인', spec: { hair: '#f4f0e8', hairStyle: 'twintails', ears: 'bunny', earColor: '#f4f0e8', tail: 'bunny', tailColor: '#f4f0e8', outfit: 'apron', outfitColor: '#f08ca0', accent: '#f4f0e8', item: 'book', itemColor: '#e8903a' } },
];

const REPLACE_TARGETS = [
  ['hero', '주인공 (국가 운영)'], ['barista', '바리스타'], ['customer', '손님 (커피)'], ['customer_b', '손님 (라테)'],
  ['peasant', '농부'], ['merchant', '상인'], ['knight', '기사'], ['scholar', '학자'], ['lord', '영주'], ['king', '국왕'],
] as const;

const SWATCHES = PALETTE.slice(1) as string[];

type Opt<K extends keyof CharacterSpec> = { key: K; label: string; options?: Record<string, string> };

/** 부위 편집기 구성: [묶음 이름, 종류 선택들, 색들, 켜고 끄기] */
type K = keyof CharacterSpec;
const GROUPS: { title: string; picks?: Opt<K>[]; colors: Opt<K>[]; toggles?: Opt<K>[] }[] = [
  { title: '몸', picks: [{ key: 'gender', label: '성별', options: GENDERS }, { key: 'body', label: '체형', options: BODIES }], colors: [{ key: 'skin', label: '피부' }] },
  { title: '머리', picks: [{ key: 'hairStyle', label: '모양', options: HAIR_STYLES }], colors: [{ key: 'hair', label: '머리색' }] },
  {
    title: '얼굴',
    picks: [
      { key: 'eyeStyle', label: '눈', options: EYES }, { key: 'brows', label: '눈썹', options: BROWS },
      { key: 'nose', label: '코', options: NOSES }, { key: 'mouth', label: '입', options: MOUTHS },
      { key: 'beard', label: '수염', options: BEARDS }, { key: 'glasses', label: '안경', options: GLASSES },
    ],
    colors: [{ key: 'eyes', label: '눈동자' }],
    toggles: [{ key: 'blush', label: '볼터치' }],
  },
  { title: '모자', picks: [{ key: 'hat', label: '종류', options: HATS }], colors: [{ key: 'hatColor', label: '색' }] },
  { title: '귀·뿔', picks: [{ key: 'ears', label: '종류', options: EARS }], colors: [{ key: 'earColor', label: '색' }] },
  { title: '옷', picks: [{ key: 'outfit', label: '종류', options: OUTFITS }], colors: [{ key: 'outfitColor', label: '옷' }, { key: 'accent', label: '장식' }, { key: 'pants', label: '바지' }, { key: 'shoes', label: '신발' }], toggles: [{ key: 'boots', label: '부츠' }] },
  { title: '망토', colors: [{ key: 'capeColor', label: '색' }], toggles: [{ key: 'cape', label: '망토 두르기' }] },
  { title: '소지품', picks: [{ key: 'item', label: '종류', options: ITEMS }], colors: [{ key: 'itemColor', label: '보석·문양' }] },
  { title: '날개', picks: [{ key: 'wings', label: '종류', options: WINGS }], colors: [{ key: 'wingColor', label: '색' }] },
  { title: '꼬리', picks: [{ key: 'tail', label: '종류', options: TAILS }], colors: [{ key: 'tailColor', label: '색' }] },
];

const DIR_LABEL = { down: '앞', left: '왼쪽', right: '오른쪽', up: '뒤' } as const;

export function CharacterStudio({ onExit }: { onExit: () => void }) {
  const [source, setSource] = useState(() => ({ ...sampleImage('mage'), name: '마법사' }));
  const [spec, setSpec] = useState<CharacterSpec>(DEFAULT_CHARACTER);
  const [notes, setNotes] = useState<string[]>([]);
  const [unsure, setUnsure] = useState<string[]>([]);
  const [anim, setAnim] = useState<AnimName>('walk');
  const [res, setRes] = useState<Resolution>(32);
  const [name, setName] = useState('마법사');
  const [seed, setSeed] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [library, setLibrary] = useState<PixelAsset[]>(loadLibrary);
  const [overrides, setOverrides] = useState<Record<string, string>>(loadOverrides);
  const [target, setTarget] = useState('hero');
  const fileRef = useRef<HTMLInputElement>(null);
  const [sample, setSample] = useState<SampleFn | null | undefined>(undefined);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [method, setMethod] = useState<'rule' | 'ai'>('rule');
  const [provider, setProvider] = useState<'claude-key' | 'claude-ai'>('claude-key');
  const [apiKey, setApiKey] = useState(() => loadClaudeKey().key);
  const [rememberKey, setRememberKey] = useState(() => loadClaudeKey().remember);
  const [model, setModel] = useState<ClaudeModel>(loadClaudeModel);
  const [mode, setMode] = useState<'template' | 'rig'>('template');
  /** 저장된 AI 답을 썼을 때 (다시 묻기 버튼) */
  const [fromCache, setFromCache] = useState(false);
  const aiCtl = useRef<AbortController | null>(null);

  useEffect(() => {
    let alive = true;
    void getSample().then((s) => alive && setSample(s));
    return () => {
      alive = false;
    };
  }, []);

  /** 그림이 바뀌면 먼저 규칙 기반으로 빠르게 읽는다 (AI는 버튼으로) */
  useEffect(() => {
    aiCtl.current?.abort();
    const f = extractCharacter(source.image);
    setSpec({ ...DEFAULT_CHARACTER, ...f.spec });
    setNotes(f.notes);
    setUnsure(f.unsure);
    setMethod('rule');
    setAiError(null);
    setFromCache(false);
  }, [source]);

  const readAi = async (force = false) => {
    if (provider === 'claude-ai' && !sample) return;
    if (provider === 'claude-key' && !apiKey.trim()) {
      setAiError('Claude API 키를 넣어 주세요.');
      return;
    }
    const ctl = new AbortController();
    aiCtl.current = ctl;
    setAiBusy(true);
    setAiError(null);
    try {
      if (provider === 'claude-key') saveClaudeKey(apiKey.trim(), rememberKey);
      // 같은 그림·같은 모델로 읽은 적이 있으면 저장된 답을 쓴다 (비용 없음)
      const cacheId = answerId('features', provider === 'claude-key' ? model : 'claude-ai', source.image);
      const cached = force ? undefined : await getAnswer<AiResult>(cacheId);
      const r = cached
        ?? (provider === 'claude-key'
          ? await readWithClaude(apiKey.trim(), source.image, ctl.signal, model)
          : await readWithAi(sample!, source.image, ctl.signal));
      if (!cached) void putAnswer(cacheId, r);
      setFromCache(Boolean(cached));
      setSpec({ ...DEFAULT_CHARACTER, ...r.spec });
      setNotes([...(cached ? ['저장된 AI 답을 썼습니다 (비용 없음)'] : []), ...(r.notes.length ? r.notes : ['AI가 특징을 읽었습니다'])]);
      setUnsure([]);
      setMethod('ai');
    } catch (e) {
      if (e instanceof AiReadError) setAiError(e.message);
      else {
        setAiError(sampleErrorText(e));
        if ((e as { code?: string })?.code === 'not_granted') setSample(null);
      }
    } finally {
      setAiBusy(false);
    }
  };

  const set = <K extends keyof CharacterSpec>(k: K, v: CharacterSpec[K]) => setSpec((s) => ({ ...s, [k]: v }));

  const loadFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const s = await fileToImage(file);
      const base = file.name.replace(/\.[^.]+$/, '');
      setSource({ ...s, name: base });
      setName(base);
    } catch {
      setMessage('이미지를 읽지 못했습니다. 다른 파일로 시도해 주세요');
    }
  };

  const save = (replace?: string) =>
    saveAsset(
      (key) => ({
        format: 'playforge-asset', version: 1, key,
        name: name || '이름 없는 캐릭터', kind: 'character', size: 32, palette: [], frames: [], frameMs: ANIMS.walk.ms, spec,
      }),
      replace,
    );

  /** 에셋을 보관함에 넣고 (선택 시) 기본 캐릭터 대신 쓰게 한다 */
  const saveAsset = (make: (key: string) => PixelAsset, replace?: string) => {
    if (provider === 'claude-key' && apiKey.trim()) saveClaudeKey(apiKey.trim(), rememberKey);
    const asset = make(assetKey(name, library.map((a) => a.key), 'hero'));
    const nextLib = [...library, asset];
    const nextOv = replace ? { ...overrides, [replace]: asset.key } : overrides;
    applyAssets(nextLib, nextOv);
    const ok = saveLibrary(nextLib);
    saveOverrides(nextOv);
    setLibrary(nextLib);
    setOverrides(nextOv);
    const label = REPLACE_TARGETS.find(([k]) => k === replace)?.[1];
    setMessage(
      (replace ? `저장하고 '${label}' 대신 쓰도록 했습니다` : `'${asset.name}'을 저장했습니다 (스프라이트 이름: ${asset.key})`) +
        (ok ? '' : ' · 이 브라우저에는 저장되지 않아 이번 세션에만 유지됩니다'),
    );
  };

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
        <div className="tools mode-switch" role="group" aria-label="만드는 방식">
          <button className={mode === 'template' ? 'on' : ''} onClick={() => setMode('template')}>
            틀로 그리기
          </button>
          <button className={mode === 'rig' ? 'on' : ''} onClick={() => setMode('rig')}>
            원본 그대로 움직이기
          </button>
        </div>
        <p className="muted">
          일러스트의 특징(머리색, 모자, 옷, 소지품, 날개·꼬리)을 읽어 정해진 틀로 다시 그립니다. 모든 캐릭터가 같은 그림체와
          4방향 동작을 갖습니다.
        </p>
      </header>

      <div className="ws-grid">
        <section className="ws-card">
          <h2>1. 참고 그림</h2>
          <div
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void loadFile(e.dataTransfer.files[0]);
            }}
          >
            <img src={source.url} alt="참고 그림" />
          </div>
          {mode === 'rig' && (
            <label className="pick">
              <span>이름</span>
              <input id="cs-rig-name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          {mode === 'rig' && message && <p className="good small">{message}</p>}
          <input ref={fileRef} id="cs-file" type="file" accept="image/*" hidden onChange={(e) => void loadFile(e.target.files?.[0])} />
          <button onClick={() => fileRef.current?.click()}>내 그림 올리기</button>
          <div className="samples">
            {SAMPLES.filter((s) => s.kind === 'character').map((s) => (
              <button
                key={s.id}
                className="ghost"
                onClick={() => {
                  setSource({ ...sampleImage(s.id), name: s.label.replace('예시: ', '') });
                  setName(s.label.replace('예시: ', ''));
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="ai-box">
            <label className="pick">
              <span>AI 연결</span>
              <select id="cs-provider" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
                <option value="claude-key">Claude API 키</option>
                <option value="claude-ai">claude.ai 계정 (키 없이)</option>
              </select>
            </label>
            {provider === 'claude-key' && (
              <>
                <input
                  id="cs-apikey"
                  type="password"
                  autoComplete="off"
                  placeholder="sk-ant-…"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  aria-label="Claude API 키"
                />
                <label className="pick">
                  <span>모델 (가격: 100만 토큰당 입력 / 출력)</span>
                  <select
                    id="cs-model"
                    value={model}
                    onChange={(e) => {
                      setModel(e.target.value as ClaudeModel);
                      saveClaudeModel(e.target.value as ClaudeModel);
                    }}
                  >
                    {CLAUDE_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} · {m.price}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="check small">
                  <input id="cs-remember" type="checkbox" checked={rememberKey} onChange={(e) => setRememberKey(e.target.checked)} />
                  <span>이 기기에 키 기억하기</span>
                </label>
                <p className="muted small">
                  키는 이 브라우저에만 보관되고 Claude API(api.anthropic.com)로만 보냅니다. 그림 한 장에 대략 몇 센트가 듭니다.
                  claude.ai에 올린 페이지에서는 외부 호출이 막혀 동작하지 않습니다.
                </p>
              </>
            )}
            {mode === 'template' ? (
              <>
              <button
                className="primary"
                disabled={aiBusy || (provider === 'claude-ai' && !sample)}
                onClick={() => void readAi()}
              >
                {aiBusy ? 'Claude가 그림을 보는 중…' : 'AI로 특징 읽기'}
              </button>
              {fromCache && !aiBusy && (
                <button className="ghost" onClick={() => void readAi(true)}>
                  AI에 다시 묻기 (새 비용)
                </button>
              )}
              </>
            ) : (
              <p className="muted small">이 키와 모델로 가운데의 'AI로 관절 찾기'를 씁니다.</p>
            )}
            {aiBusy && (
              <button className="ghost" onClick={() => aiCtl.current?.abort()}>
                멈추기
              </button>
            )}
            {provider === 'claude-ai' && sample === null && (
              <p className="muted small">claude.ai 계정 연결은 claude.ai에 올린 페이지에서, AI 사용을 허용했을 때 쓸 수 있습니다.</p>
            )}
            {provider === 'claude-ai' && sample && !aiBusy && method === 'rule' && (
              <p className="muted small">성별·얼굴·체형까지 더 정확하게 읽습니다. 처음 누르면 허용 여부를 묻고, 본인 Claude 사용량을 씁니다.</p>
            )}
            {aiError && <p className="bad small">{aiError}</p>}
            <UsageBadge />
          </div>
          <div className="notes">
            <h3>읽어낸 특징 · {method === 'ai' ? 'AI' : '규칙 기반'}</h3>
            <ul>
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            {unsure.map((u) => (
              <p key={u} className="bad small">
                {u}
              </p>
            ))}
            <p className="muted small">
              전신이 정면으로 서 있는 그림에서 가장 잘 맞습니다. 틀린 부분은 오른쪽에서 고치세요. 흰 배경 위의 흰 부분은 배경으로
              지워질 수 있습니다.
            </p>
          </div>
        </section>

        {mode === 'rig' ? (
          <RigMode
            source={source}
            apiKey={provider === 'claude-key' ? apiKey : ''}
            model={model}
            name={name}
            onSave={saveAsset}
            onLoadSource={(src) => {
              setSource(src);
              setName(src.name);
            }}
            targets={REPLACE_TARGETS}
          />
        ) : (
          <>
        <section className="ws-card ws-result">
          <h2>2. 틀로 그린 결과</h2>
          <div className="row wrap">
            <div className="tools" role="group" aria-label="동작">
              {(Object.keys(ANIMS) as AnimName[]).map((a) => (
                <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>
                  {ANIMS[a].label}
                </button>
              ))}
            </div>
            <label className="res-picker">
              <span>도트</span>
              <select id="cs-res" value={res} onChange={(e) => setRes(Number(e.target.value) as Resolution)}>
                {RESOLUTIONS.map((n) => (
                  <option key={n} value={n}>
                    {RESOLUTION_LABELS[n]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <CharacterPreview spec={spec} anim={anim} res={res} />
          <h3 className="sub">틀 예시</h3>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p.name} className="ghost" onClick={() => setSpec({ ...DEFAULT_CHARACTER, ...p.spec })}>
                {p.name}
              </button>
            ))}
            <button
              onClick={() => {
                setSpec(randomCharacter(seed));
                setSeed((s) => s + 1);
              }}
            >
              무작위
            </button>
          </div>
        </section>

        <section className="ws-card parts">
          <h2>3. 부위 고르기</h2>
          {GROUPS.map((g) => (
            <fieldset key={g.title}>
              <legend>{g.title}</legend>
              <div className={g.picks && g.picks.length > 1 ? 'pick-grid' : ''}>
                {g.picks?.map((pk) => (
                  <label key={pk.key} className="pick">
                    {g.picks!.length > 1 && <span>{pk.label}</span>}
                    <select
                      id={`cs-${pk.key}`}
                      aria-label={`${g.title} ${pk.label}`}
                      value={String(spec[pk.key])}
                      onChange={(e) => set(pk.key, e.target.value as never)}
                    >
                      {Object.entries(pk.options!).map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="colors">
                {g.colors.map((c) => (
                  <ColorField key={c.key} id={`cs-${c.key}`} label={c.label} value={String(spec[c.key])} onChange={(v) => set(c.key, v as never)} />
                ))}
              </div>
              {g.toggles?.map((t) => (
                <label key={t.key} className="check">
                  <input id={`cs-${t.key}`} type="checkbox" checked={Boolean(spec[t.key])} onChange={(e) => set(t.key, e.target.checked as never)} />
                  <span>{t.label}</span>
                </label>
              ))}
            </fieldset>
          ))}
          <h2>4. 저장</h2>
          <div className="form">
            <label>
              <span>이름</span>
              <input id="cs-name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button onClick={() => save()}>내 에셋에 저장</button>
            <label>
              <span>게임에서 대신할 캐릭터</span>
              <select id="cs-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                {REPLACE_TARGETS.map(([k, l]) => (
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
          {message && <p className="good">{message}</p>}
        </section>
          </>
        )}
      </div>

      <section className="ws-card library">
        <h2>내 캐릭터 ({library.filter((a) => a.spec).length})</h2>
        <div className="lib-chars">
          {library
            .filter((a) => a.spec)
            .map((a) => (
              <button key={a.key} className="ghost char-card" onClick={() => setSpec({ ...DEFAULT_CHARACTER, ...a.spec })} title="불러와서 고치기">
                <img src={spriteDataUrl(a.key, 64, 32)} alt="" />
                <span>{a.name}</span>
                {Object.entries(overrides).filter(([, v]) => v === a.key).map(([k]) => (
                  <small key={k} className="good">
                    {REPLACE_TARGETS.find(([t]) => t === k)?.[1] ?? k}
                  </small>
                ))}
              </button>
            ))}
        </div>
      </section>
    </div>
  );
}

function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="color-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <div className="mini-swatches">
        {SWATCHES.map((c) => (
          <button key={c} style={{ background: c }} aria-label={`${label} ${c}`} onClick={() => onChange(c)} />
        ))}
      </div>
    </div>
  );
}

/** 4방향을 같은 동작으로 동시에 움직여 보여준다 */
function CharacterPreview({ spec, anim, res }: { spec: CharacterSpec; anim: AnimName; res: Resolution }) {
  const sheet = useMemo(() => {
    const def = characterSprite(spec);
    const anims = def.buildAnims!(res);
    return { anims, palette: def.palette! };
  }, [spec, res]);
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    let i = 0;
    const frames = DIRECTIONS.map((d) => sheet.anims[`${anim}_${d}`]!.map((f) => pixelsToCanvas(f, res, res, sheet.palette)));
    const draw = () => {
      DIRECTIONS.forEach((_, di) => {
        const c = refs.current[di];
        if (!c) return;
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        const fs = frames[di]!;
        ctx.drawImage(fs[i % fs.length]!, 0, 0);
      });
      i++;
    };
    draw();
    const id = window.setInterval(draw, ANIMS[anim].ms);
    return () => window.clearInterval(id);
  }, [sheet, anim, res]);
  return (
    <div className="char-preview">
      {DIRECTIONS.map((d, i) => (
        <figure key={d}>
          <canvas
            ref={(el) => {
              refs.current[i] = el;
            }}
            width={res}
            height={res}
            style={{ imageRendering: res > 128 ? 'auto' : 'pixelated' }}
          />
          <figcaption>{DIR_LABEL[d]}</figcaption>
        </figure>
      ))}
    </div>
  );
}
