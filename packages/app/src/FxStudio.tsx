import {
  SPRITES, VFX_CATEGORY_KO, VFX_NAME_KO, actorFromSprite, clearFrame, composite, createFrame, createFx, customSpriteKeys,
  gamePalette, loadPvfxSheet, loadVfx, pvfxReady, snapRamp, snapRgba, type FxActor, type FxFrame, type FxModule,
} from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PalettePicker } from './ArtStyle';
import { download, downloadGif, downloadJson } from './doll-ui';
import { ThemeToggle } from './theme';

/** 효과 색 바꾸기 (어두운 → 밝은 순서의 색 목록) */
const RAMPS: { id: string; name: string; colors: string[] | null }[] = [
  { id: 'default', name: '원래 색', colors: null },
  { id: 'fire', name: '불꽃', colors: ['#1a0a06', '#4a1408', '#8c2a0c', '#d4500e', '#f58a1c', '#ffc23c', '#fff1a8', '#ffffff'] },
  { id: 'ice', name: '얼음', colors: ['#0a1426', '#14305a', '#1f5a94', '#3a8ccc', '#6ec0ec', '#a8e4fa', '#e0f8ff', '#ffffff'] },
  { id: 'poison', name: '독', colors: ['#0a1408', '#16300e', '#2a5a14', '#48901c', '#78c42c', '#b0ec54', '#e4ffa8', '#ffffff'] },
  { id: 'holy', name: '신성', colors: ['#2a1a06', '#5c3c0c', '#a07018', '#e0a82c', '#f8d45c', '#fff09c', '#fffbe0', '#ffffff'] },
  { id: 'shadow', name: '어둠', colors: ['#06040c', '#140a24', '#2c1446', '#4a2470', '#7440a4', '#a874d4', '#dcb8f4', '#ffffff'] },
  { id: 'blood', name: '피', colors: ['#0e0204', '#2c0408', '#58080e', '#8c1018', '#c41c24', '#ec4448', '#ff9494', '#ffe4e4'] },
  { id: 'pink', name: '분홍', colors: ['#1c0614', '#44102e', '#7c1c52', '#bc2c7c', '#ec54a8', '#ff8cc8', '#ffc8e4', '#ffffff'] },
];

const BGS = { dark: ['어두운 바탕', '#14131b'], grass: ['풀밭', '#62a84e'], light: ['밝은 바탕', '#e8e6f0'], none: ['투명', ''] } as const;
type Bg = keyof typeof BGS;

/** 분류: 'fire', PVFX는 'pvfx/fire' */
const catOf = (id: string) => id.split('/').slice(0, -1).join('/');
const catName = (c: string) => VFX_CATEGORY_KO[c.replace('pvfx/', '')] ?? c;
const ko = (id: string, mod?: FxModule) => VFX_NAME_KO[id] ?? mod?.meta.name ?? id;

/** 배우(캐릭터)를 프레임에 그린다: 발 = (x, y) */
function drawActor(frame: FxFrame, actor: FxActor, x: number, y: number): void {
  for (let j = 0; j < actor.h; j++) for (let i = 0; i < actor.w; i++) {
    const c = actor.pixels[j * actor.w + i];
    if (!c) continue;
    const fx = x + actor.x + i;
    const fy = y + actor.y + j;
    if (fx < 0 || fy < 0 || fx >= frame.w || fy >= frame.h) continue;
    frame.color[fy * frame.w + fx] = c;
  }
}

interface Opts {
  flip: boolean;
  seed: number;
  ramp: string[] | null;
  actor: FxActor | null;
  showActor: boolean;
}

/** 효과 하나를 시간 t까지 진행시킨 인스턴스 */
function instance(mod: FxModule, o: Opts) {
  const pal = o.ramp ?? mod.meta.options?.palette;
  return createFx(mod, {
    seed: o.seed, flip: o.flip,
    ...(pal ? { palette: snapRamp(pal) } : {}),
    ...(o.actor && mod.meta.actor ? { actor: o.actor } : {}),
  });
}

function size(mod: FxModule): [number, number, number, number] {
  const [w, h] = mod.meta.size ?? [96, 96];
  const [ox, oy] = mod.meta.origin ?? [w / 2, h * 0.8];
  return [w, h, ox, oy];
}

/** 프레임 → RGBA (게임 팔레트 맞춤 포함) */
function toImage(frame: FxFrame, bg: Bg): ImageData {
  const img = new ImageData(frame.w, frame.h);
  const col = BGS[bg][1];
  const bgNum = col ? (255 << 24) | (parseInt(col.slice(5, 7), 16) << 16) | (parseInt(col.slice(3, 5), 16) << 8) | parseInt(col.slice(1, 3), 16) : null;
  composite(frame, img.data, bgNum);
  snapRgba(img.data);
  return img;
}

function drawFrame(mod: FxModule, fx: ReturnType<typeof instance>, frame: FxFrame, o: Opts): void {
  const [, , ox, oy] = size(mod);
  clearFrame(frame);
  fx.options.x = ox;
  fx.options.y = oy;
  fx.draw(frame, 'back');
  // 캐릭터를 입히는 효과: 그 캐릭터를 효과 앞뒤 사이에 그린다
  if (mod.meta.actor && o.showActor) drawActor(frame, (fx.options.actor as FxActor) ?? o.actor, ox, oy);
  fx.draw(frame, 'front');
}

/** 정지 썸네일 (길이의 40% 지점) */
const thumbCache = new Map<string, string>();
function thumb(id: string, mod: FxModule, key: string): string {
  const ck = `${id}|${key}`;
  const hit = thumbCache.get(ck);
  if (hit) return hit;
  const [w, h] = size(mod);
  const o: Opts = { flip: false, seed: 1, ramp: null, actor: null, showActor: true };
  const fx = instance(mod, o);
  const D = mod.meta.duration ?? 1;
  for (let t = 0; t < D * 0.4; t += 1 / 30) fx.update(1 / 30);
  const frame = createFrame(w, h);
  drawFrame(mod, fx, frame, { ...o, actor: fx.options.actor as FxActor });
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(toImage(frame, 'dark'), 0, 0);
  const url = c.toDataURL();
  thumbCache.set(ck, url);
  return url;
}

export function FxStudio({ onExit }: { onExit: () => void }) {
  const [lib, setLib] = useState<Record<string, FxModule> | null>(null);
  const [cat, setCat] = useState('fire');
  const [q, setQ] = useState('');
  const [id, setId] = useState('fire/torch');
  const [flip, setFlip] = useState(false);
  const [seed, setSeed] = useState(1);
  const [rampId, setRampId] = useState('default');
  const [bg, setBg] = useState<Bg>('dark');
  const [zoom, setZoom] = useState(3);
  const [who, setWho] = useState('hero');
  const [playing, setPlaying] = useState(true);
  const [pv, setPv] = useState(0);
  const ref = useRef<HTMLCanvasElement>(null);
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    void loadVfx().then(setLib);
  }, []);

  const ids = useMemo(() => (lib ? Object.keys(lib) : []), [lib]);
  const cats = useMemo(() => [...new Set(ids.map(catOf))], [ids]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!lib) return [];
    if (s) return ids.filter((i) => ko(i, lib[i]).includes(s) || i.includes(s) || lib[i]!.meta.name.toLowerCase().includes(s) || (lib[i]!.meta.tags ?? []).some((t) => t.includes(s)));
    return ids.filter((i) => catOf(i) === cat);
  }, [lib, ids, cat, q]);

  // PVFX는 그림 시트라서 보이는 분류의 시트를 받은 뒤 다시 그린다
  const sheetCats = [...new Set([...list, id].filter((i) => i.startsWith('pvfx/')).map((i) => i.split('/')[1]!))].join();
  useEffect(() => {
    const need = sheetCats.split(',').filter((c) => c && !pvfxReady(c));
    if (need.length) void Promise.all(need.map(loadPvfxSheet)).then(() => setPv((v) => v + 1));
  }, [sheetCats]);
  const ready = (i: string) => !i.startsWith('pvfx/') || pvfxReady(i.split('/')[1]!);

  const mod = lib?.[id];
  const ramp = RAMPS.find((r) => r.id === rampId)?.colors ?? null;
  const actorKeys = useMemo(() => [...customSpriteKeys(), ...Object.keys(SPRITES).filter((k) => SPRITES[k]!.buildAnims)], []);
  const actor = useMemo(() => (who === 'dummy' ? null : actorFromSprite(who) ?? null), [who, pv]);

  // 재생
  useEffect(() => {
    if (!mod || !ref.current) return;
    const [w, h] = size(mod);
    const c = ref.current;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const o: Opts = { flip, seed, ramp, actor, showActor: true };
    let fx = instance(mod, o);
    const frame = createFrame(w, h);
    const D = mod.meta.duration ?? 1;
    let last = performance.now();
    let pause = 0;
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing) {
        if (!mod.meta.loop && fx.t >= D) {
          pause += dt;
          if (pause > 0.6) {
            fx = instance(mod, o);
            pause = 0;
          }
        } else fx.update(dt);
      }
      drawFrame(mod, fx, frame, o);
      ctx.putImageData(toImage(frame, bg), 0, 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mod, flip, seed, ramp, actor, bg, playing, pv]);

  /** 스프라이트 시트 PNG + Aseprite 형식 JSON */
  const exportSheet = () => {
    if (!mod) return;
    const [w, h, ox, oy] = size(mod);
    const fps = mod.meta.fps ?? 30;
    const n = Math.min(120, Math.max(1, Math.round((mod.meta.duration ?? 1) * fps)));
    const cols = Math.min(n, 8);
    const rows = Math.ceil(n / cols);
    const sheet = document.createElement('canvas');
    sheet.width = cols * w;
    sheet.height = rows * h;
    const sctx = sheet.getContext('2d')!;
    const o: Opts = { flip, seed, ramp, actor, showActor: false };
    const fx = instance(mod, o);
    const frame = createFrame(w, h);
    const frames: Record<string, unknown> = {};
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const name = id.replaceAll('/', '-');
    for (let i = 0; i < n; i++) {
      drawFrame(mod, fx, frame, o);
      tmp.getContext('2d')!.putImageData(toImage(frame, 'none'), 0, 0);
      const x = (i % cols) * w;
      const y = Math.floor(i / cols) * h;
      sctx.drawImage(tmp, x, y);
      frames[`${name} ${i}.png`] = {
        frame: { x, y, w, h }, rotated: false, trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h }, duration: Math.round(1000 / fps),
      };
      fx.update(1 / fps);
    }
    download(`${name}.png`, sheet.toDataURL('image/png'));
    downloadJson(`${name}.json`, {
      frames,
      meta: {
        app: id.startsWith('pvfx/') ? 'PlayForge (PVFX Foundry, CC0)' : 'PlayForge (pixelfx, MIT)', version: '1', image: `${name}.png`, format: 'RGBA8888', size: { w: sheet.width, h: sheet.height },
        scale: '1', frameTags: [{ name, from: 0, to: n - 1, direction: 'forward' }],
        pixelfx: { id, fps, loop: !!mod.meta.loop, columns: cols, pivot: { x: ox, y: oy } },
      },
    });
  };

  /** 움직이는 GIF (3배 확대, 초당 최대 20장) */
  const exportGif = () => {
    if (!mod) return;
    const [w, h] = size(mod);
    const fps = Math.min(20, mod.meta.fps ?? 20);
    const n = Math.min(80, Math.max(1, Math.round((mod.meta.duration ?? 1) * fps)));
    const o: Opts = { flip, seed, ramp, actor, showActor: true };
    const fx = instance(mod, o);
    const frame = createFrame(w, h);
    const out = Array.from({ length: n }, () => {
      drawFrame(mod, fx, frame, o);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d')!.putImageData(toImage(frame, bg), 0, 0);
      fx.update(1 / fps);
      return c;
    });
    downloadGif(`${id.replaceAll('/', '-')}.gif`, out, out.map(() => 1000 / fps), 3);
  };

  const thumbKey = `${pv}|${gamePalette()?.join('') ?? ''}`;

  return (
    <div className="workshop fx-studio">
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
        <h1>이펙트 공방</h1>
        <p className="muted">
          픽셀 아트 효과 {ids.length || 497}종. 색을 바꾸고 캐릭터에 입혀 보고, 스프라이트 시트로 내보내거나 룰팩에서{' '}
          <code>vfx("이름", 엔티티)</code>로 게임에 띄웁니다. 효과의 도트 크기는 캐릭터와 같습니다.
        </p>
      </header>
      {!lib && <p className="muted">효과를 불러오는 중…</p>}
      {lib && (
        <div className="ws-grid">
          <section className="ws-card">
            <input id="fx-search" type="search" placeholder="효과 찾기 (이름·꼬리표)" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="fx-cats">
              {[false, true].map((sheet) => {
                const group = cats.filter((c) => c.startsWith('pvfx/') === sheet);
                return group.length > 0 && (
                  <div key={String(sheet)} className="fx-cats">
                    <h3>{sheet ? '그림 효과 (PVFX)' : '코드 효과 (pixelfx)'}</h3>
                    {group.map((c) => (
                      <button key={c} className={!q && cat === c ? 'on' : ''} onClick={() => { setCat(c); setQ(''); resultRef.current?.scrollIntoView({ block: 'start' }); }}>
                        {catName(c)} <span className="muted small">{ids.filter((i) => catOf(i) === c).length}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="ws-card ws-result" ref={resultRef}>
            <div className="fx-grid">
              {list.map((i) => (
                <button key={i} className={id === i ? 'on' : ''} onClick={() => setId(i)} title={lib[i]!.meta.desc}>
                  {ready(i) ? <img src={thumb(i, lib[i]!, thumbKey)} alt="" /> : <span className="fx-wait" aria-hidden="true" />}
                  <span className="small">{ko(i, lib[i])}</span>
                </button>
              ))}
              {!list.length && <p className="muted small">찾는 효과가 없습니다.</p>}
            </div>
          </section>

          <section className="ws-card">
            {mod && (
              <>
                <h2>{ko(id, mod)}</h2>
                <p className="muted small">
                  {id} · {mod.meta.size?.join('×')}px · {mod.meta.duration ?? 1}초 {mod.meta.loop ? '반복' : '한 번'}
                  {mod.meta.actor ? ' · 캐릭터에 입히는 효과' : ''}
                </p>
                <div className="fx-player" style={{ width: (mod.meta.size?.[0] ?? 96) * zoom }}>
                  <canvas ref={ref} style={{ width: (mod.meta.size?.[0] ?? 96) * zoom, height: (mod.meta.size?.[1] ?? 96) * zoom }} />
                </div>
                <div className="row wrap">
                  <button onClick={() => setPlaying((p) => !p)}>{playing ? '멈춤' : '재생'}</button>
                  <button onClick={() => setPv((v) => v + 1)}>처음부터</button>
                  <button onClick={() => setSeed((s) => s + 1)}>다른 모양</button>
                  <label className="check small">
                    <input id="fx-flip" type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} />
                    <span>좌우 뒤집기</span>
                  </label>
                </div>
                <label className="pick">
                  <span>색</span>
                  <select id="fx-ramp" value={rampId} onChange={(e) => setRampId(e.target.value)}>
                    {RAMPS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
                {gamePalette() && <p className="muted small">게임 팔레트가 정해져 있어 모든 색을 팔레트 색으로 맞춥니다.</p>}
                {mod.meta.actor ? (
                  <label className="pick">
                    <span>입힐 캐릭터</span>
                    <select id="fx-actor" value={who} onChange={(e) => setWho(e.target.value)}>
                      <option value="dummy">기본 마네킹</option>
                      {actorKeys.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="row wrap">
                  <label className="pick inline">
                    <span>바탕</span>
                    <select id="fx-bg" value={bg} onChange={(e) => setBg(e.target.value as Bg)}>
                      {(Object.keys(BGS) as Bg[]).map((b) => (
                        <option key={b} value={b}>
                          {BGS[b][0]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="pick inline">
                    <span>확대</span>
                    <select id="fx-zoom" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
                      {[1, 2, 3, 4].map((z) => (
                        <option key={z} value={z}>
                          {z}배
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <h3>쓰기</h3>
                <div className="row wrap">
                  <button onClick={exportSheet}>스프라이트 시트 (PNG + Aseprite JSON)</button>
                  <button onClick={exportGif}>GIF</button>
                </div>
                <p className="small">
                  룰팩에서: <code>vfx("{id}", self)</code>
                  <button className="ghost" onClick={() => void navigator.clipboard?.writeText(`vfx("${id}", self)`)}>
                    복사
                  </button>
                </p>
                {mod.meta.desc && <p className="muted small">{mod.meta.desc}</p>}
              </>
            )}
          </section>
        </div>
      )}
      <p className="muted small fx-credit">
        효과: <a href="https://github.com/patch-gg/pixelfx">pixelfx</a> (Patch, MIT) · 일부는 Hugo Duprez의 Sprite Fusion 효과(MIT)를 바탕으로 함. 그림 효과: PVFX Foundry (CC0), <a href="https://github.com/Sunghwan0112/spritecast">spritecast</a>에서 가져옴.
      </p>
    </div>
  );
}
