/**
 * 장면 공방: 옆에서 본 배경(여러 층)에 캐릭터·동물·물건·효과를 놓고 걸어 다니며 보는 무대.
 * 층마다 보이기·순서·위치를 바꾸고 PNG·GIF로 내보낸다.
 * (gorest-2d-animation-spritesheet-generator의 층 편집 + 걷기 시험 구성을 참고해 새로 만들었다)
 */
import {
  PRESETS, THEMES, buildBackdrop, clearFrame, composite, createFrame, createFx, customSpriteKeys, dollSprite, getSprite,
  loadPvfxSheet, loadVfx, snapColor, snapRgba, type FxModule, type SpriteDef,
} from '@playforge/render';
import type { AssetInfo } from '@playforge/assets';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PalettePicker } from './ArtStyle';
import { ANIM_KEYS, animLabel, download, downloadGif, downloadJson } from './doll-ui';
import { pixelsToCanvas } from './draw';
import { loadScenes, saveScenes, type SceneData, type SceneItem } from './store';
import { ThemeToggle } from './theme';

const W = 240;
const H = 135;
/** 걷는 빠르기 (도트/초) */
const SPEED = 46;

const FX = [
  ['pvfx/fire/campfire', '모닥불'], ['pvfx/ambient/fireflies', '반딧불이'], ['pvfx/ambient/falling-leaves', '낙엽'], ['pvfx/ambient/snowfall', '눈'],
  ['pvfx/ambient/rain', '비'], ['pvfx/ambient/portal-idle', '포털'], ['fire/torch', '횃불'], ['critters/butterfly', '나비'],
] as const;

const DEFAULT: SceneData = {
  theme: 'meadow', seed: 1, hidden: [],
  items: [
    { id: 1, key: 'preset:hero', x: 60, y: 0, anim: 'idle', flip: false, hidden: false },
    { id: 2, key: 'pet/dog_shiba', x: 28, y: 0, anim: 'idle', flip: false, hidden: false },
  ],
  hero: 1,
};

type Frames = { canvases: HTMLCanvasElement[]; ms: number[]; size: number; foot: number };

/** 스프라이트의 동작 프레임들 (캔버스) */
class Sprites {
  private cache = new Map<string, Frames>();
  private defs = new Map<string, SpriteDef>();
  clear() {
    this.cache.clear();
  }
  def(key: string): SpriteDef {
    if (!key.startsWith('preset:')) return getSprite(key);
    let d = this.defs.get(key);
    if (!d) {
      d = dollSprite(PRESETS.find((p) => `preset:${p.id}` === key)?.recipe ?? PRESETS[0]!.recipe);
      this.defs.set(key, d);
    }
    return d;
  }
  get(key: string, anim: string, dir: 'left' | 'right'): Frames {
    const ck = `${key}|${anim}|${dir}`;
    const hit = this.cache.get(ck);
    if (hit) return hit;
    const def = this.def(key);
    const n = def.size ?? 32;
    const all = def.buildAnims?.(n as never);
    const name = all?.[`${anim}_${dir}`] ? anim : 'idle';
    const raw = all?.[`${name}_${dir}`] ?? def.build(n as never);
    const pal = (def.palette ?? []).map((c) => (c ? snapColor(c) : c));
    const size = Math.round(Math.sqrt(raw[0]!.length));
    let foot = size - 1;
    while (foot > 0 && !raw[0]!.subarray(foot * size, foot * size + size).some(Boolean)) foot--;
    const ms = def.animDurations?.[name] ?? raw.map(() => def.animMs?.[name] ?? def.frameMs);
    const f = { canvases: raw.map((r) => pixelsToCanvas(r, size, size, pal)), ms: raw.map((_, i) => ms[i % ms.length]!), size, foot: foot + 1 };
    this.cache.set(ck, f);
    return f;
  }
}

function frameOf(f: Frames, now: number): HTMLCanvasElement {
  let t = now % f.ms.reduce((a, b) => a + b, 0);
  let i = 0;
  while (t >= f.ms[i]! && i < f.canvases.length - 1) t -= f.ms[i++]!;
  return f.canvases[i]!;
}

export function SceneStudio({ onExit }: { onExit: () => void }) {
  const [scene, setScene] = useState<SceneData>(DEFAULT);
  const [sel, setSel] = useState<number | null>(1);
  const [saved, setSaved] = useState(loadScenes);
  const [name, setName] = useState('');
  const [assets, setAssets] = useState<AssetInfo[]>([]);
  const [fxLib, setFxLib] = useState<Record<string, FxModule> | null>(null);
  const [pv, setPv] = useState(0);
  const [pick, setPick] = useState('preset:mage');
  const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const sprites = useRef(new Sprites());
  const walk = useRef(0);
  const live = useRef({ cam: 0, heroX: null as number | null, face: 1, now: 0 });
  const fxFrames = useRef(new Map<number, { id: string; fx: ReturnType<typeof createFx>; canvas: HTMLCanvasElement; last: number }>());

  useEffect(() => {
    void import('@playforge/assets').then((m) => {
      const l = m.registerPack();
      sprites.current.clear();
      setAssets(l);
    });
    void loadVfx().then(setFxLib);
  }, []);

  const back = useMemo(() => {
    const b = buildBackdrop(scene.theme, W, H, scene.seed);
    return {
      groundY: b.groundY,
      layers: b.layers.map((l) => {
        const c = document.createElement('canvas');
        c.width = l.w;
        c.height = l.h;
        const img = new ImageData(new Uint8ClampedArray(l.data), l.w, l.h);
        snapRgba(img.data);
        c.getContext('2d')!.putImageData(img, 0, 0);
        return { ...l, canvas: c };
      }),
    };
  }, [scene.theme, scene.seed, pv]);

  /** 한 장면 그리기. t: 밀리초 */
  const draw = (ctx: CanvasRenderingContext2D, t: number, cam: number, heroX: number | null, walking: number, face: number, marks: boolean) => {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    const drawLayer = (l: (typeof back.layers)[number]) => {
      if (scene.hidden.includes(l.id)) return;
      const drift = l.id === 'cloud' ? t * 0.003 : 0;
      const off = -((((Math.floor(cam * l.speed + drift)) % l.w) + l.w) % l.w);
      for (let x = off; x < W; x += l.w) ctx.drawImage(l.canvas, x, 0);
    };
    for (const l of back.layers) if (l.id !== 'front') drawLayer(l);
    for (const it of scene.items) {
      if (it.hidden) continue;
      const hero = it.id === scene.hero;
      const wx = hero && heroX !== null ? heroX : it.x;
      const sx = Math.round(wx - cam);
      const sy = back.groundY + 6 + it.y;
      if (it.key.startsWith('fx:')) {
        const id = it.key.slice(3);
        const mod = fxLib?.[id];
        if (!mod) continue;
        const [fw, fh] = mod.meta.size ?? [96, 96];
        const [ox, oy] = mod.meta.origin ?? [fw / 2, fh * 0.8];
        let e = fxFrames.current.get(it.id);
        if (!e || e.id !== id || t < e.last || (!mod.meta.loop && e.fx.t > (mod.meta.duration ?? 1) + 0.5)) {
          const canvas = document.createElement('canvas');
          canvas.width = fw;
          canvas.height = fh;
          e = { id, fx: createFx(mod, { x: ox, y: oy, seed: it.id, flip: it.flip }), canvas, last: t };
          fxFrames.current.set(it.id, e);
        }
        e.fx.update(Math.min(0.1, (t - e.last) / 1000));
        e.last = t;
        const f = createFrame(fw, fh);
        clearFrame(f);
        e.fx.draw(f, 'back');
        e.fx.draw(f, 'front');
        const img = new ImageData(fw, fh);
        composite(f, img.data, null);
        snapRgba(img.data);
        e.canvas.getContext('2d')!.putImageData(img, 0, 0);
        ctx.drawImage(e.canvas, sx - Math.round(ox), sy - Math.round(oy));
      } else {
        const moving = hero && walking !== 0;
        const dir = (hero ? face < 0 : it.flip) ? 'left' : 'right';
        const f = sprites.current.get(it.key, moving ? 'walk' : it.anim, dir);
        if (sprites.current.def(it.key).shadow || it.key.startsWith('preset:')) {
          ctx.fillStyle = 'rgba(20, 16, 32, 0.28)';
          ctx.fillRect(sx - 7, sy - 1, 14, 2);
          ctx.fillRect(sx - 5, sy - 2, 10, 4);
        }
        ctx.drawImage(frameOf(f, t), sx - f.size / 2, sy - f.foot);
      }
      if (marks && it.id === sel) {
        ctx.fillStyle = '#ffd24a';
        ctx.fillRect(sx - 2, sy + 3, 5, 1);
        ctx.fillRect(sx - 1, sy + 2, 3, 1);
      }
    }
    for (const l of back.layers) if (l.id === 'front') drawLayer(l);
  };

  // 재생
  useEffect(() => {
    const c = ref.current!;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = live.current;
      s.now += dt * 1000;
      const hero = scene.items.find((i) => i.id === scene.hero);
      if (hero && walk.current) {
        s.heroX = (s.heroX ?? hero.x) + walk.current * SPEED * dt;
        s.face = walk.current;
      }
      if (hero) {
        // 주인공이 가운데 구역을 벗어나면 카메라가 따라간다
        const x = (s.heroX ?? hero.x) - s.cam;
        if (x > W * 0.6) s.cam += x - W * 0.6;
        if (x < W * 0.25) s.cam += x - W * 0.25;
      }
      draw(ctx, s.now, Math.round(s.cam), s.heroX, walk.current, s.face, true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  useEffect(() => {
    const on = (e: KeyboardEvent, down: boolean) => {
      if ((e.target as HTMLElement).closest('textarea, input, select')) return;
      const d = e.key === 'ArrowLeft' || e.key === 'a' ? -1 : e.key === 'ArrowRight' || e.key === 'd' ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      if (down) walk.current = d;
      else if (walk.current === d) walk.current = 0;
    };
    const kd = (e: KeyboardEvent) => on(e, true);
    const ku = (e: KeyboardEvent) => on(e, false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, []);

  const names = useMemo(() => {
    const m = new Map<string, string>(PRESETS.map((p) => [`preset:${p.id}`, p.name]));
    for (const a of assets) m.set(a.key, a.name);
    for (const [id, n] of FX) m.set(`fx:${id}`, n);
    return m;
  }, [assets]);
  const label = (k: string) => names.get(k) ?? k;
  const set = (id: number, p: Partial<SceneItem>) => setScene((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));

  const add = () => {
    const id = Math.max(0, ...scene.items.map((i) => i.id)) + 1;
    if (pick.startsWith('fx:pvfx/')) void loadPvfxSheet(pick.split('/')[1]!);
    setScene((s) => ({ ...s, items: [...s.items, { id, key: pick, x: Math.round(live.current.cam + W / 2 + ((id * 37) % 90) - 45), y: 0, anim: 'idle', flip: false, hidden: false }] }));
    setSel(id);
  };
  const move = (i: number, d: 1 | -1) =>
    setScene((s) => {
      const items = [...s.items];
      const j = i + d;
      if (j < 0 || j >= items.length) return s;
      [items[i], items[j]] = [items[j]!, items[i]!];
      return { ...s, items };
    });
  const open = (s: SceneData) => {
    live.current = { ...live.current, cam: 0, heroX: null, face: 1 };
    fxFrames.current.clear();
    for (const i of s.items) if (i.key.startsWith('fx:pvfx/')) void loadPvfxSheet(i.key.split('/')[1]!);
    setScene(s);
    setSel(s.items[0]?.id ?? null);
  };

  /** 지금 화면을 그대로 여러 장 그린다 (주인공이 오른쪽으로 걷는 3초) */
  const shoot = (n: number, fps: number, walking: boolean) => {
    const s = live.current;
    const hero = scene.items.find((i) => i.id === scene.hero);
    const keep = new Map(fxFrames.current);
    fxFrames.current = new Map();
    const out = Array.from({ length: n }, (_, k) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const go = walking ? Math.round((k / fps) * SPEED) : 0;
      const x0 = s.heroX ?? hero?.x ?? null;
      draw(c.getContext('2d')!, s.now + (k * 1000) / fps, Math.round(s.cam) + go, x0 === null ? null : x0 + go, walking ? 1 : 0, walking ? 1 : s.face, false);
      return c;
    });
    fxFrames.current = keep;
    return out;
  };

  const persist = (list: { name: string; scene: SceneData }[]) => {
    setSaved(list);
    return saveScenes(list);
  };
  const cur = scene.items.find((i) => i.id === sel);
  const hasAnims = cur && !cur.key.startsWith('fx:') && !!sprites.current.def(cur.key).buildAnims;
  const isPet = cur?.key.startsWith('pet/');

  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W + live.current.cam, ((e.clientY - r.top) / r.height) * H] as const;
  };
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  const hold = (d: -1 | 1) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      walk.current = d;
    },
    onPointerUp: () => (walk.current = 0),
    onPointerCancel: () => (walk.current = 0),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <div className="workshop studio">
      <header className="ws-head">
        <div className="head-row">
          <button className="link" onClick={onExit}>
            ← 처음으로
          </button>
          <div className="row wrap">
            <PalettePicker onChange={() => { sprites.current.clear(); setPv((v) => v + 1); }} />
            <ThemeToggle />
          </div>
        </div>
        <h1>장면 공방</h1>
        <p className="muted">배경 앞에 캐릭터·동물·물건·효과를 놓고 직접 걸어 다녀 봅니다. 그림을 눌러 끌면 옮겨지고, 방향키나 아래 버튼으로 주인공이 걷습니다.</p>
      </header>
      <section className="ws-card">
        <canvas
          ref={ref}
          className="scene-stage"
          aria-label="장면"
          onPointerDown={(e) => {
            const [x, y] = at(e);
            const s = live.current;
            const pos = (i: SceneItem) => (i.id === scene.hero && s.heroX !== null ? s.heroX : i.x);
            const hit = [...scene.items].reverse().find((i) => !i.hidden && Math.abs(pos(i) - x) < 14 && y < back.groundY + 10 + i.y && y > back.groundY - 30 + i.y);
            if (!hit) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setSel(hit.id);
            drag.current = { id: hit.id, dx: x - pos(hit), dy: y - hit.y };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const [x, y] = at(e);
            if (d.id === scene.hero) live.current.heroX = null;
            set(d.id, { x: Math.round(x - d.dx), y: Math.max(-90, Math.min(18, Math.round(y - d.dy))) });
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <div className="scene-walk">
          <button {...hold(-1)} aria-label="왼쪽으로 걷기">
            ◀ 걷기
          </button>
          <button {...hold(1)} aria-label="오른쪽으로 걷기">
            걷기 ▶
          </button>
        </div>
      </section>
      <div className="ws-grid">
        <section className="ws-card">
          <h2>배경</h2>
          <label className="pick">
            <span>분위기</span>
            <select id="sc-theme" value={scene.theme} onChange={(e) => setScene({ ...scene, theme: e.target.value })}>
              {Object.entries(THEMES).map(([k, t]) => (
                <option key={k} value={k}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => setScene({ ...scene, seed: scene.seed + 1 })}>다른 지형</button>
          <h3>배경 층</h3>
          {back.layers.map((l) => (
            <label key={l.id} className="check small">
              <input
                type="checkbox"
                checked={!scene.hidden.includes(l.id)}
                onChange={(e) => setScene({ ...scene, hidden: e.target.checked ? scene.hidden.filter((h) => h !== l.id) : [...scene.hidden, l.id] })}
              />
              <span>{l.name}</span>
            </label>
          ))}
        </section>

        <section className="ws-card">
          <h2>놓은 것</h2>
          <div className="row wrap">
            <select id="sc-add" value={pick} onChange={(e) => setPick(e.target.value)}>
              {customSpriteKeys().length > 0 && (
                <optgroup label="내 에셋">
                  {customSpriteKeys().map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="캐릭터">
                {PRESETS.map((p) => (
                  <option key={p.id} value={`preset:${p.id}`}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
              {([['동물', ['pets']], ['적·마을 사람', ['enemies', 'npcs']], ['건물·물건', ['buildings', 'items', 'objects', 'weapons']]] as [string, string[]][]).map(([g, cs]) => (
                <optgroup key={g} label={g}>
                  {assets.filter((a) => cs.includes(a.cat)).map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
              ))}
              <optgroup label="효과">
                {FX.filter(([id]) => fxLib?.[id]).map(([id, n]) => (
                  <option key={id} value={`fx:${id}`}>
                    {n}
                  </option>
                ))}
              </optgroup>
            </select>
            <button className="primary" onClick={add}>
              놓기
            </button>
          </div>
          <p className="muted small">아래로 갈수록 앞에 그려집니다.</p>
          <ul className="layer-list">
            {scene.items.map((it, i) => (
              <li key={it.id} className={it.id === sel ? 'on' : ''}>
                <button className="ghost name" onClick={() => setSel(it.id)}>
                  {label(it.key)}
                  {it.id === scene.hero && <small> 주인공</small>}
                </button>
                <button className="ghost" aria-label="뒤로" onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button className="ghost" aria-label="앞으로" onClick={() => move(i, 1)}>
                  ↓
                </button>
                <button className="ghost" onClick={() => set(it.id, { hidden: !it.hidden })}>
                  {it.hidden ? '보이기' : '숨기기'}
                </button>
                <button className="ghost" aria-label={`${label(it.key)} 빼기`} onClick={() => setScene({ ...scene, items: scene.items.filter((x) => x.id !== it.id) })}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
          {cur && (
            <>
              <h3>{label(cur.key)}</h3>
              {hasAnims && (
                <label className="pick">
                  <span>동작</span>
                  <select id="sc-anim" value={cur.anim} onChange={(e) => set(cur.id, { anim: e.target.value })}>
                    {isPet
                      ? [['idle', '대기'], ['walk', '걷기'], ['run', '달리기']].map(([k, n]) => (
                        <option key={k} value={k}>
                          {n}
                        </option>
                      ))
                      : ANIM_KEYS.filter((k) => k !== 'attack').map((k) => (
                        <option key={k} value={k}>
                          {animLabel(k)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="row wrap">
                {cur.id !== scene.hero && <button onClick={() => set(cur.id, { flip: !cur.flip })}>좌우 뒤집기</button>}
                {hasAnims && cur.id !== scene.hero && (
                  <button
                    onClick={() => {
                      live.current.heroX = null;
                      setScene({ ...scene, hero: cur.id });
                    }}
                  >
                    주인공으로
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        <section className="ws-card">
          <h2>저장 · 내보내기</h2>
          <label className="pick">
            <span>장면 이름</span>
            <input id="sc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="장면" />
          </label>
          <div className="row wrap">
            <button
              className="primary"
              onClick={() => {
                const nm = name.trim() || `장면 ${saved.length + 1}`;
                const ok = persist([...saved.filter((s) => s.name !== nm), { name: nm, scene }]);
                setMsg(ok ? `'${nm}'을 저장했습니다.` : '이 브라우저에 저장하지 못해 이번에만 유지됩니다.');
              }}
            >
              저장
            </button>
            <button onClick={() => download('scene.png', shoot(1, 10, false)[0]!.toDataURL('image/png'))}>PNG</button>
            <button onClick={() => downloadGif('scene.gif', shoot(24, 10, false), [100], 2)}>GIF (제자리)</button>
            <button onClick={() => downloadGif('scene-walk.gif', shoot(30, 10, true), [100], 2)}>GIF (걷기)</button>
            <button onClick={() => downloadJson('scene.json', scene)}>JSON</button>
          </div>
          {msg && <p className="good small">{msg}</p>}
          {saved.map((s) => (
            <div key={s.name} className="row">
              <button onClick={() => { open(s.scene); setName(s.name); }}>{s.name}</button>
              <button className="ghost" aria-label={`${s.name} 지우기`} onClick={() => persist(saved.filter((x) => x !== s))}>
                ✕
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
