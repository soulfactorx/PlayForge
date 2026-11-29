import {
  KEYPOINT_LABELS, PLAYFORGE_COLORS, Part, encodeFrame, estimateKeypoints, pixelize, rigAnimations, rigFromViews, segmentParts,
  sharedPalette, splitSheet, toSpriteCoords,
  type Keypoints, type PixelAsset, type PixelImage, type RGBAImage,
} from '@playforge/pixelizer';
import { ANIMS, type AnimName } from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AiReadError, imageBase64, requestKeypoints, type ClaudeModel, type NormPoints } from './ai-claude';
import {
  FALLBACK_IMAGE_MODELS, ImageGenError, listImageModels, loadImageModel, loadOpenRouterKey, makeTurnaround, saveImageModel,
  saveOpenRouterKey, urlToImage, type ImageModel,
} from './ai-openrouter';
import { AnimSheet } from './AnimSheet';
import { answerId, deleteWork, getAnswer, imageHash, listWorks, newId, putAnswer, putWork, type SavedWork } from './cache';
import { pixelsToCanvas } from './PixelEditor';
import { formatCost } from './usage';

/** 결과 도트 크기 (게임에서는 고른 해상도에 맞춰 늘리거나 줄여 그린다) */
const SIZES = [24, 32, 48, 64, 96, 128] as const;
type Size = (typeof SIZES)[number];
const PART_TINT: Record<number, string> = {
  [Part.Head]: 'rgba(242,212,92,0.55)', [Part.Torso]: 'rgba(98,168,78,0.5)',
  [Part.ArmL]: 'rgba(62,110,200,0.55)', [Part.ArmR]: 'rgba(138,74,176,0.55)',
  [Part.LegL]: 'rgba(232,144,58,0.55)', [Part.LegR]: 'rgba(200,64,60,0.55)',
};
const BONES: [keyof Keypoints, keyof Keypoints][] = [
  ['head', 'neck'], ['neck', 'hip'], ['shoulderL', 'shoulderR'], ['shoulderL', 'handL'], ['shoulderR', 'handR'],
  ['hip', 'footL'], ['hip', 'footR'],
];

/** 4방향 시트의 순서 (왼쪽부터): 앞, 왼쪽 보기, 뒤, 오른쪽 보기 */
const SHEET_ORDER = ['down', 'left', 'up', 'right'] as const;
type View = 'down' | 'up' | 'left';
const VIEWS: View[] = ['down', 'left', 'up'];
const VIEW_LABEL: Record<View, string> = { down: '앞', left: '옆(왼쪽)', up: '뒤' };

export interface RigSource {
  image: RGBAImage;
  url: string;
  name: string;
}

interface Props {
  source: RigSource;
  apiKey: string;
  model: ClaudeModel;
  name: string;
  onSave: (make: (key: string) => PixelAsset, replace?: string) => void;
  /** 저장된 작업을 열 때 참고 그림도 바꾼다 */
  onLoadSource: (src: RigSource) => void;
  targets: readonly (readonly [string, string])[];
}

interface Sheet {
  url: string;
  views: Record<(typeof SHEET_ORDER)[number], RGBAImage>;
  thumbs: Record<(typeof SHEET_ORDER)[number], string>;
  clean: boolean;
  note: string;
  /** 시트 배경이 밝은 색(흰색 등)이면 '안쪽 빈 곳 지우기'를 끈다 (흰 옷이 사라짐) */
  lightBg: boolean;
  workId?: string;
}

function toUrl(img: RGBAImage): string {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c.toDataURL();
}

/** 가장자리 픽셀 평균 밝기로 배경이 밝은지 본다 */
function lightBorder(img: RGBAImage): boolean {
  let sum = 0;
  let n = 0;
  const at = (x: number, y: number) => {
    const p = (y * img.width + x) * 4;
    sum += (img.data[p]! + img.data[p + 1]! + img.data[p + 2]!) / 3;
    n++;
  };
  for (let x = 0; x < img.width; x += 4) {
    at(x, 0);
    at(x, img.height - 1);
  }
  return n > 0 && sum / n > 200;
}

function cutSheet(image: RGBAImage, url: string, note: string, workId?: string): Sheet {
  const { views, clean } = splitSheet(image, 4);
  const v = { down: views[0]!, left: views[1]!, up: views[2]!, right: views[3]! };
  return {
    url, clean, note, workId, lightBg: lightBorder(image), views: v,
    thumbs: { down: toUrl(v.down), left: toUrl(v.left), up: toUrl(v.up), right: toUrl(v.right) },
  };
}

type NormKps = Record<string, Record<string, [number, number]>>;
const normalize = (kps: Record<View, Keypoints>, size: number): NormKps =>
  Object.fromEntries(VIEWS.map((v) => [v, Object.fromEntries(Object.entries(kps[v]).map(([k, [x, y]]) => [k, [x / size, y / size]]))]));
const denormalize = (n: Record<string, [number, number]> | undefined, size: number, fallback: Keypoints): Keypoints => {
  if (!n) return fallback;
  const out = { ...fallback };
  for (const k of Object.keys(fallback) as (keyof Keypoints)[]) {
    const p = n[k];
    if (p) out[k] = [p[0] * size, p[1] * size];
  }
  return out;
};

const DATE = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** 원본 그대로 움직이기: 도트화 → 관절 → 부위별로 움직이는 프레임 */
export function RigMode({ source, apiKey, model, name, onSave, onLoadSource, targets }: Props) {
  const [size, setSize] = useState<Size>(48);
  const [colors, setColors] = useState<'auto' | 'playforge'>('auto');
  const [anim, setAnim] = useState<AnimName>('walk');
  const [showParts, setShowParts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [kpCached, setKpCached] = useState(false);
  const [target, setTarget] = useState('hero');
  const ctl = useRef<AbortController | null>(null);

  // 4방향 그림 (OpenRouter 이미지 모델 또는 직접 올리기)
  const [orKey, setOrKey] = useState(() => loadOpenRouterKey().key);
  const [orRemember, setOrRemember] = useState(() => loadOpenRouterKey().remember);
  const [imgModel, setImgModel] = useState(loadImageModel);
  const [models, setModels] = useState<ImageModel[]>(FALLBACK_IMAGE_MODELS);
  const [modelsNote, setModelsNote] = useState('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [useViews, setUseViews] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [genMsg, setGenMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const genCtl = useRef<AbortController | null>(null);
  const sheetFile = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>('down');
  const [tolerance, setTolerance] = useState(0.12);
  const [holes, setHoles] = useState(true);

  // 저장된 작업 (AI가 그린 4방향 그림)
  const [works, setWorks] = useState<SavedWork[]>([]);
  const pendingWork = useRef<string | null>(null);
  const sourceHash = useMemo(() => imageHash(source.image), [source]);

  useEffect(() => {
    let live = true;
    listImageModels()
      .then((list) => {
        if (!live || !list.length) return;
        // 추천 모델을 맨 앞에
        const pref = FALLBACK_IMAGE_MODELS.map((m) => m.id);
        list.sort((a, b) => (pref.indexOf(a.id) + 1 || 99) - (pref.indexOf(b.id) + 1 || 99) || a.name.localeCompare(b.name));
        setModels(list);
        setModelsNote(`원본 그림을 참고할 수 있는 모델 ${list.length}개`);
      })
      .catch(() => live && setModelsNote('모델 목록을 받지 못해 기본 후보만 보여 줍니다.'));
    return () => {
      live = false;
    };
  }, []);

  const openWork = async (w: SavedWork, note = '저장된 4방향 그림을 불러왔습니다 (비용 없음).') => {
    try {
      const img = await urlToImage(w.sheetUrl, 1600);
      const s = cutSheet(img, w.sheetUrl, `${w.model}${w.cost ? ` · ${formatCost(w.cost)}` : ''}`, w.id);
      setSheet(s);
      setHoles(!s.lightBg);
      setUseViews(true);
      setView('down');
      setGenMsg({ text: note });
    } catch {
      setGenMsg({ text: '저장된 그림을 열지 못했습니다.', bad: true });
    }
  };

  // 참고 그림이 바뀌면: 이 그림으로 만든 4방향 그림이 저장돼 있으면 불러온다
  useEffect(() => {
    let live = true;
    setSheet(null);
    setUseViews(false);
    setView('down');
    setGenMsg(null);
    void listWorks().then((all) => {
      if (!live) return;
      setWorks(all);
      const want = pendingWork.current;
      pendingWork.current = null;
      const w = all.find((x) => x.id === want) ?? all.find((x) => x.sourceHash === sourceHash);
      if (w) void openWork(w);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceHash]);

  const loadWork = async (w: SavedWork) => {
    if (w.sourceHash === sourceHash) return openWork(w);
    try {
      pendingWork.current = w.id;
      const image = await urlToImage(w.sourceUrl, 512);
      onLoadSource({ image, url: w.sourceUrl, name: w.name });
    } catch {
      pendingWork.current = null;
      setGenMsg({ text: '저장된 참고 그림을 열지 못했습니다.', bad: true });
    }
  };

  const removeWork = async (w: SavedWork) => {
    if (!confirm(`'${w.name}'의 4방향 그림을 지울까요? 다시 만들려면 비용이 듭니다.`)) return;
    await deleteWork(w.id);
    setWorks(await listWorks());
    if (sheet?.workId === w.id) {
      setSheet(null);
      setUseViews(false);
    }
  };

  const active = useViews && sheet !== null;
  const palette = useMemo<string[] | undefined>(() => {
    if (!active) return undefined;
    if (colors === 'playforge') return [...PLAYFORGE_COLORS];
    return sharedPalette([sheet.views.down, sheet.views.left, sheet.views.up], 16, true, tolerance);
  }, [active, sheet, colors, tolerance]);

  const sprites = useMemo<Record<View, PixelImage>>(() => {
    const opts = { kind: 'character' as const, size, palette: colors === 'auto' ? 16 : ('playforge' as const), removeHoles: true };
    if (!active) {
      const one = pixelize(source.image, opts);
      return { down: one, up: one, left: one };
    }
    const px = (img: RGBAImage) => pixelize(img, { ...opts, fixedPalette: palette, tolerance, removeHoles: holes });
    return { down: px(sheet.views.down), up: px(sheet.views.up), left: px(sheet.views.left) };
  }, [source, size, colors, active, sheet, palette, tolerance, holes]);

  // 관절: 손으로 고친 위치는 그림마다 저장해 두고 다시 열 때 쓴다
  const rigId = active ? `rig:work:${sheet.workId ?? 'tmp'}` : `rig:src:${sourceHash}`;
  const [kps, setKps] = useState<Record<View, Keypoints>>(() => {
    const k = estimateKeypoints(sprites.down);
    return { down: k, up: k, left: k };
  });
  const kpsReady = useRef(false);
  useEffect(() => {
    let live = true;
    kpsReady.current = false;
    const est = { down: estimateKeypoints(sprites.down), up: estimateKeypoints(sprites.up), left: estimateKeypoints(sprites.left) };
    setKps(est);
    setMsg(null);
    setKpCached(false);
    void getAnswer<NormKps>(rigId).then((saved) => {
      if (!live) return;
      if (saved) setKps({ down: denormalize(saved.down, size, est.down), up: denormalize(saved.up, size, est.up), left: denormalize(saved.left, size, est.left) });
      kpsReady.current = true;
    });
    return () => {
      live = false;
    };
  }, [sprites, rigId, size]);

  // 관절을 바꾸면 잠시 뒤 저장
  useEffect(() => {
    if (!kpsReady.current) return;
    const t = setTimeout(() => void putAnswer(rigId, normalize(kps, size)), 400);
    return () => clearTimeout(t);
  }, [kps, rigId, size]);

  const cur: View = active ? view : 'down';
  const sprite = sprites[cur];
  const kp = kps[cur];
  const setKp = (k: Keypoints) => {
    kpsReady.current = true;
    setKps((all) => ({ ...all, [cur]: k }));
  };

  const anims = useMemo(
    () => (active ? rigFromViews(sprites, kps) : rigAnimations(sprites.down, kps.down)),
    [active, sprites, kps],
  );
  const labels = useMemo(() => segmentParts(sprite, kp), [sprite, kp]);

  const findWithAi = async (force = false) => {
    const img = active ? sheet.views[cur] : source.image;
    const cacheId = answerId('keypoints', model, img);
    const cached = force ? undefined : await getAnswer<NormPoints>(cacheId);
    if (!cached && !apiKey.trim()) {
      setMsg({ text: '왼쪽에서 Claude API 키를 넣어 주세요.', bad: true });
      return;
    }
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setMsg(null);
    try {
      const pts = cached ?? (await requestKeypoints(apiKey.trim(), await imageBase64(img), c.signal, undefined, model));
      if (!cached) void putAnswer(cacheId, pts);
      const next = {} as Keypoints;
      for (const [k, p] of Object.entries(pts) as [keyof Keypoints, { x: number; y: number }][]) {
        const [x, y] = toSpriteCoords(sprite, p.x * img.width, p.y * img.height);
        next[k] = [Math.min(size, Math.max(0, x)), Math.min(size, Math.max(0, y))];
      }
      setKp(next);
      setKpCached(Boolean(cached));
      const where = active ? ` (${VIEW_LABEL[cur]})` : '';
      setMsg({
        text: cached
          ? `저장된 Claude 답으로 관절을 맞췄습니다${where} (비용 없음).`
          : `Claude가 찾은 관절 위치를 적용했습니다${where}. 어긋난 점은 끌어서 고치세요.`,
      });
    } catch (e) {
      setMsg({ text: e instanceof AiReadError ? e.message : String(e), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    if (!orKey.trim()) {
      setGenMsg({ text: 'OpenRouter API 키를 넣어 주세요.', bad: true });
      return;
    }
    const before = works.find((w) => w.sourceHash === sourceHash && w.model === imgModel);
    if (before && !confirm('이 그림과 모델로 만든 4방향 그림이 이미 저장돼 있습니다. 새로 만들면 비용이 다시 듭니다. 계속할까요?')) return;
    saveOpenRouterKey(orKey.trim(), orRemember);
    const c = new AbortController();
    genCtl.current = c;
    setGenBusy(true);
    setGenMsg(null);
    try {
      const params = models.find((m) => m.id === imgModel)?.params;
      const t = await makeTurnaround(orKey.trim(), imgModel, source.image, c.signal, params);
      const work: SavedWork = {
        id: newId(), created: Date.now(), name: name || source.name || '캐릭터', sourceHash, sourceUrl: source.url,
        sheetUrl: t.url, model: t.model, cost: t.cost,
      };
      const saved = await putWork(work);
      setWorks(await listWorks());
      const s = cutSheet(t.image, t.url, `${t.model} · ${formatCost(t.cost)}`, work.id);
      setSheet(s);
      setHoles(!s.lightBg);
      setUseViews(true);
      setView('down');
      const keep = saved ? ' 이 브라우저에 저장했으니 다음에는 비용 없이 불러옵니다.' : ' (이 브라우저에 저장하지 못했습니다)';
      setGenMsg({
        text: s.clean
          ? `4방향 그림을 받아 방향별로 잘랐습니다 (${formatCost(t.cost)}).${keep}`
          : `그림을 받았지만 네 명이 깔끔하게 떨어져 있지 않아 4등분했습니다 (${formatCost(t.cost)}).${keep}`,
        bad: !s.clean,
      });
    } catch (e) {
      setGenMsg({ text: e instanceof ImageGenError ? e.message : String(e), bad: true });
    } finally {
      setGenBusy(false);
    }
  };

  const uploadSheet = async (file: File | undefined) => {
    if (!file) return;
    try {
      const objUrl = URL.createObjectURL(file);
      const img = await urlToImage(objUrl, 1600);
      URL.revokeObjectURL(objUrl);
      const url = toUrl(img);
      const work: SavedWork = {
        id: newId(), created: Date.now(), name: name || source.name || '캐릭터', sourceHash, sourceUrl: source.url,
        sheetUrl: url, model: '직접 올림', cost: 0,
      };
      await putWork(work);
      setWorks(await listWorks());
      const s = cutSheet(img, url, '직접 올린 그림', work.id);
      setSheet(s);
      setHoles(!s.lightBg);
      setUseViews(true);
      setView('down');
      setGenMsg({ text: s.clean ? '올린 그림을 방향별로 잘랐습니다.' : '네 명이 떨어져 있지 않아 4등분했습니다.', bad: !s.clean });
    } catch {
      setGenMsg({ text: '그림을 열지 못했습니다.', bad: true });
    }
  };

  const save = (replace?: string) => {
    const enc = Object.fromEntries(Object.entries(anims).map(([k, fs]) => [k, fs.map(encodeFrame)]));
    onSave(
      (key) => ({
        format: 'playforge-asset', version: 1, key, name: name || source.name || '움직이는 캐릭터', kind: 'character',
        size, palette: sprites.down.palette, frames: [encodeFrame(anims['idle_down']![0]!)], frameMs: ANIMS.walk.ms, anims: enc,
      }),
      replace,
    );
  };

  const savedForThis = works.filter((w) => w.sourceHash === sourceHash);

  return (
    <>
      <div className="rig-col">
        <section className="ws-card">
          <h2>2. 4방향 그림 (선택)</h2>
          <p className="muted small">
            이미지 생성 AI가 참고 그림을 보고 앞·옆·뒤 모습을 그리면, 뒷모습과 옆모습을 흉내 내지 않고 진짜 그림으로 움직입니다.
            만든 그림은 이 브라우저에 저장되어 다시 돈을 쓰지 않습니다.
          </p>
          <div className="ai-box">
            <input
              id="rig-orkey"
              type="password"
              autoComplete="off"
              placeholder="OpenRouter 키 sk-or-…"
              value={orKey}
              onChange={(e) => setOrKey(e.target.value)}
              aria-label="OpenRouter API 키"
            />
            <label className="pick">
              <span>이미지 모델</span>
              <select
                id="rig-imgmodel"
                value={imgModel}
                onChange={(e) => {
                  setImgModel(e.target.value);
                  saveImageModel(e.target.value);
                }}
              >
                {!models.some((m) => m.id === imgModel) && <option value={imgModel}>{imgModel}</option>}
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            {modelsNote && <p className="muted small">{modelsNote}</p>}
            <label className="check small">
              <input id="rig-orremember" type="checkbox" checked={orRemember} onChange={(e) => setOrRemember(e.target.checked)} />
              <span>이 기기에 키 기억하기</span>
            </label>
            <div className="row wrap">
              <button className="primary" disabled={genBusy} onClick={() => void generate()}>
                {genBusy ? '그리는 중… (수십 초)' : savedForThis.length ? '4방향 그림 새로 만들기' : '4방향 그림 만들기'}
              </button>
              {genBusy && (
                <button className="ghost" onClick={() => genCtl.current?.abort()}>
                  멈추기
                </button>
              )}
              <input id="rig-sheet-file" ref={sheetFile} type="file" accept="image/*" hidden onChange={(e) => void uploadSheet(e.target.files?.[0])} />
              <button onClick={() => sheetFile.current?.click()}>4방향 그림 직접 올리기</button>
            </div>
            <p className="muted small">
              키는 이 브라우저에만 두고 openrouter.ai로만 보냅니다. 실제 비용은 'AI 사용량'에 기록됩니다. 배경은 캐릭터에 없는 색(초록·자홍·파랑)으로
              그리게 해서 흰 옷이 배경과 함께 지워지지 않게 합니다. 직접 올릴 때는 앞·왼쪽 보기·뒤·오른쪽 보기를 왼쪽부터 가로로 놓으세요.
            </p>
          </div>
          {genMsg && <p className={genMsg.bad ? 'bad small' : 'good small'}>{genMsg.text}</p>}
          {sheet && (
            <>
              <img className="sheet-img" src={sheet.url} alt="4방향 그림" />
              <div className="sheet-views">
                {SHEET_ORDER.map((d) => (
                  <figure key={d}>
                    <img src={sheet.thumbs[d]} alt={d} />
                    <figcaption className="small">{d === 'down' ? '앞' : d === 'up' ? '뒤' : d === 'left' ? '왼쪽' : '오른쪽(안 씀)'}</figcaption>
                  </figure>
                ))}
              </div>
              <label className="check small">
                <input id="rig-useviews" type="checkbox" checked={useViews} onChange={(e) => setUseViews(e.target.checked)} />
                <span>이 4방향 그림으로 움직이기 ({sheet.note})</span>
              </label>
              {useViews && (
                <div className="bg-ctl">
                  <label className="pick">
                    <span>배경 지우기 범위 {Math.round(tolerance * 100)}</span>
                    <input id="rig-tol" type="range" min={0.04} max={0.3} step={0.01} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
                  </label>
                  <label className="check small">
                    <input id="rig-holes" type="checkbox" checked={holes} onChange={(e) => setHoles(e.target.checked)} />
                    <span>안쪽 빈 곳(팔과 몸 사이)도 지우기 — 옷이 배경색과 같으면 끄세요</span>
                  </label>
                </div>
              )}
            </>
          )}
          {works.length > 0 && (
            <details className="works" open={works.length <= 4}>
              <summary>저장된 4방향 그림 ({works.length})</summary>
              <ul>
                {works.map((w) => (
                  <li key={w.id} className={sheet?.workId === w.id ? 'on' : ''}>
                    <img src={w.sheetUrl} alt="" />
                    <span className="small">
                      <b>{w.name}</b>
                      <br />
                      {w.model} · {w.cost ? formatCost(w.cost) : '무료'} · {DATE.format(w.created)}
                    </span>
                    <button onClick={() => void loadWork(w)}>열기</button>
                    <button className="ghost" aria-label="지우기" onClick={() => void removeWork(w)}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section className="ws-card ws-result">
          <h2>3. 관절 맞추기</h2>
          {active && (
            <div className="tools" role="group" aria-label="방향">
              {VIEWS.map((v) => (
                <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                  {VIEW_LABEL[v]}
                </button>
              ))}
            </div>
          )}
          <label className="check small">
            <input id="rig-parts" type="checkbox" checked={showParts} onChange={(e) => setShowParts(e.target.checked)} />
            <span>부위 색으로 보기</span>
          </label>
          <KeypointEditor sprite={sprite} kp={kp} onChange={setKp} labels={showParts ? labels : null} />
          <p className="muted small">
            점을 끌어 관절을 맞추면 오른쪽 결과가 바로 바뀌고, 고친 위치는 저장됩니다. 색은 부위(머리·몸통·팔·다리)를 나타냅니다.
            {active && ' 옆모습에서는 L/R이 화면 기준 왼쪽/오른쪽 팔다리입니다.'}
          </p>
          <div className="row wrap">
            <button onClick={() => setKp(estimateKeypoints(sprite))}>자동으로 찾기</button>
            <button className="primary" disabled={busy} onClick={() => void findWithAi()}>
              {busy ? 'Claude가 관절을 찾는 중…' : 'AI로 관절 찾기'}
            </button>
            {kpCached && !busy && (
              <button className="ghost" onClick={() => void findWithAi(true)}>
                AI에 다시 묻기 (새 비용)
              </button>
            )}
            {busy && (
              <button className="ghost" onClick={() => ctl.current?.abort()}>
                멈추기
              </button>
            )}
          </div>
          {msg && <p className={msg.bad ? 'bad small' : 'good small'}>{msg.text}</p>}
        </section>
      </div>

      <section className="ws-card">
        <h2>4. 움직임 확인</h2>
        <div className="tools" role="group" aria-label="동작">
          {(Object.keys(ANIMS) as AnimName[]).map((a) => (
            <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>
              {ANIMS[a].label}
            </button>
          ))}
        </div>
        <AnimSheet anims={anims} palette={sprites.down.palette} size={size} anim={anim} />
        <p className="muted small">
          {active
            ? '앞·뒤·옆을 각자의 그림으로 움직이고, 오른쪽은 왼쪽 그림을 뒤집어 씁니다. 행동은 오른쪽 팔을 휘두릅니다.'
            : '앞모습은 원본 그대로, 뒷모습은 얼굴을 머리색으로 덮고, 옆모습은 몸을 좁혀 흉내 냅니다. 행동은 오른쪽 팔을 휘두릅니다.'}
        </p>
        <label className="pick">
          <span>결과 도트 크기 (클수록 자세함)</span>
          <div className="tools" role="group" aria-label="도트 크기">
            {SIZES.map((n) => (
              <button key={n} className={size === n ? 'on' : ''} onClick={() => setSize(n)}>
                {n}
              </button>
            ))}
          </div>
        </label>
        <p className="muted small">
          게임에서는 화면의 '도트 해상도' 설정에 맞춰 늘리거나 줄여 그립니다. 해상도보다 작게 만들면 뭉개지고, 크게 만들면 줄어들며 디테일이 줄어듭니다.
        </p>
        <label className="pick">
          <span>색</span>
          <select id="rig-colors" value={colors} onChange={(e) => setColors(e.target.value as typeof colors)}>
            <option value="auto">원본 색 (16색 추출)</option>
            <option value="playforge">PlayForge 16색 (게임과 통일)</option>
          </select>
        </label>
        <h2>5. 저장</h2>
        <div className="form">
          <button onClick={() => save()}>내 에셋에 저장</button>
          <label>
            <span>게임에서 대신할 캐릭터</span>
            <select id="rig-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map(([k, l]) => (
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
      </section>
    </>
  );
}

/** 도트 그림 위에 관절 점과 뼈를 그리고, 점을 끌어 옮긴다 */
function KeypointEditor({ sprite, kp, onChange, labels }: {
  sprite: PixelImage; kp: Keypoints; onChange: (k: Keypoints) => void; labels: Uint8Array | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const n = sprite.width;
  const cell = Math.max(4, Math.floor(384 / n));
  const drag = useRef<keyof Keypoints | null>(null);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelsToCanvas(sprite.pixels, n, n, sprite.palette), 0, 0, n * cell, n * cell);
    if (labels) {
      for (let i = 0; i < labels.length; i++) {
        const t = PART_TINT[labels[i]!];
        if (!t) continue;
        ctx.fillStyle = t;
        ctx.fillRect((i % n) * cell, Math.floor(i / n) * cell, cell, cell);
      }
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (const [a, b] of BONES) {
      ctx.beginPath();
      ctx.moveTo(kp[a][0] * cell, kp[a][1] * cell);
      ctx.lineTo(kp[b][0] * cell, kp[b][1] * cell);
      ctx.stroke();
    }
    for (const [k, [x, y]] of Object.entries(kp)) {
      ctx.fillStyle = k.endsWith('R') ? '#c8403c' : k.endsWith('L') ? '#3e6ec8' : '#f2d45c';
      ctx.strokeStyle = '#1b1a24';
      ctx.beginPath();
      ctx.arc(x * cell, y * cell, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [sprite, kp, labels, n, cell]);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * n, ((e.clientY - r.top) / r.height) * n];
  };

  return (
    <canvas
      ref={ref}
      className="pixel-editor rig-editor"
      width={n * cell}
      height={n * cell}
      aria-label="관절 편집: 점을 끌어 옮기기"
      onPointerDown={(e) => {
        const [x, y] = at(e);
        let best: keyof Keypoints | null = null;
        let bd = 2.5;
        for (const [k, p] of Object.entries(kp) as [keyof Keypoints, [number, number]][]) {
          const d = Math.hypot(p[0] - x, p[1] - y);
          if (d < bd) {
            bd = d;
            best = k;
          }
        }
        if (!best) return;
        drag.current = best;
        ref.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const [x, y] = at(e);
        onChange({ ...kp, [drag.current]: [Math.min(n, Math.max(0, x)), Math.min(n, Math.max(0, y))] });
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      title={Object.values(KEYPOINT_LABELS).join(', ')}
    />
  );
}
