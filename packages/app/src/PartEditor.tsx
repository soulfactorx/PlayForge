import {
  CHANNELS, DEFAULT_PQA, FIXED, SEGS, canvasOf, code, decode, dollFrame, mix, partToJson, partsVersion,
  paletteRamp, registerParts, unregisterPart, type Channel, type Layer, type Part, type Recipe, type Seg, type Slot, type Tone,
  type View, type WeaponKind,
} from '@playforge/render';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHANNEL_LABEL, DollAnim, SEG_LABEL, SLOT_LABEL, downloadJson, type AnimKey } from './doll-ui';
import { pixelsToCanvas } from './draw';
import { deleteMyPart, saveMyPart } from './store';
import { ImportPanel, type Overlay } from './ImportPanel';
import type { Placement } from './image-import';
import { ellipsePoints, linePoints, pixelPerfect, rectPoints, shadeCode, type P2 } from './pixel-tools';
import { ThemeToggle } from './theme';

/** 자리별로 주로 쓰는 부위 (앞쪽이 기본) */
const SLOT_SEGS: Record<Slot, Seg[]> = {
  body: ['torso', 'head', 'armMain', 'armOff', 'legMain', 'legOff'],
  hair: ['head', 'headBack'], eyes: ['head'], brows: ['head'], nose: ['head'], mouth: ['head'], cheek: ['head'],
  beard: ['head'], face: ['head'], ears: ['head'], hat: ['head', 'headBack'],
  top: ['torso', 'armMain', 'armOff', 'torsoBack'], bottom: ['legMain', 'legOff', 'torso'], shoes: ['legMain', 'legOff'],
  hands: ['armMain', 'armOff'], neck: ['torso', 'torsoBack'], back: ['torsoBack', 'torso'], tail: ['tail'],
  weapon: ['weapon'], offhand: ['offhand'],
};
const VIEW_LABEL: Record<View, string> = { down: '앞', side: '옆 (왼쪽을 봄)', up: '뒤' };
const VIEW_DIR = { down: 'down', side: 'left', up: 'up' } as const;
const TONES: [Tone, string][] = [[0, '자동'], [1, '어둡게'], [2, '그늘'], [3, '기본'], [4, '밝게']];
type Tool = 'pen' | 'eraser' | 'line' | 'rect' | 'ellipse' | 'fill' | 'replace' | 'lighten' | 'darken' | 'picker' | 'move';
const SHAPES: Tool[] = ['line', 'rect', 'ellipse'];
const STROKES: Tool[] = ['pen', 'eraser', 'lighten', 'darken'];
const TOOL_LABEL: Record<Tool, string> = {
  pen: '펜', eraser: '지우개', line: '선', rect: '사각형', ellipse: '원', fill: '채우기', replace: '색 바꾸기', lighten: '밝게', darken: '어둡게',
  picker: '스포이트', move: '그림 옮기기',
};

/** 가져온 그림을 처음 놓을 자리 (칸 좌표)와 긴 변 칸 수 */
const ANCHOR: Record<Seg, { at: [number, number]; span: number }> = {
  head: { at: [16, 10.5], span: 16 }, headBack: { at: [16, 14], span: 18 }, torso: { at: [16, 21.5], span: 12 },
  torsoBack: { at: [16, 20], span: 22 }, armMain: { at: [21.5, 21.5], span: 8 }, armOff: { at: [10, 21.5], span: 8 },
  legMain: { at: [18.5, 27.5], span: 7 }, legOff: { at: [13.5, 27.5], span: 7 }, tail: { at: [23, 21], span: 12 },
  weapon: { at: [20.5, 14], span: 22 }, offhand: { at: [20.5, 22], span: 10 },
};
const PREVIEW_ID = '__edit_preview__';

interface Grid {
  view: View;
  seg: Seg;
  dz: number;
  px: Uint8Array;
}
const gkey = (v: View, s: Seg, dz: number) => `${v}|${s}|${dz}`;

function gridsFromPart(p: Part | undefined): Map<string, Grid> {
  const m = new Map<string, Grid>();
  for (const l of p?.layers ?? []) {
    const cv = canvasOf(l.seg);
    const k = gkey(l.view, l.seg, l.dz);
    const g = m.get(k) ?? { view: l.view, seg: l.seg, dz: l.dz, px: new Uint8Array(cv.w * cv.h) };
    for (let y = 0; y < l.h; y++) {
      for (let x = 0; x < l.w; x++) {
        const v = l.px[y * l.w + x]!;
        const gx = l.x + x + cv.ox;
        const gy = l.y + y + cv.oy;
        if (v && gx >= 0 && gy >= 0 && gx < cv.w && gy < cv.h) g.px[gy * cv.w + gx] = v;
      }
    }
    m.set(k, g);
  }
  return m;
}

function layersFromGrids(grids: Map<string, Grid>): Layer[] {
  const out: Layer[] = [];
  for (const g of grids.values()) {
    const cv = canvasOf(g.seg);
    let x0 = cv.w, y0 = cv.h, x1 = -1, y1 = -1;
    for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) if (g.px[y * cv.w + x]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    if (x1 < 0) continue;
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const px = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) px.set(g.px.subarray((y0 + y) * cv.w + x0, (y0 + y) * cv.w + x0 + w), y * w);
    out.push({ view: g.view, seg: g.seg, dz: g.dz, x: x0 - cv.ox, y: y0 - cv.oy, w, h, px });
  }
  return out;
}

export function PartEditor({ recipe, slot: slot0, part, onClose }: {
  recipe: Recipe; slot: Slot; part?: Part; onClose: (saved?: Part) => void;
}) {
  const [slot, setSlot] = useState<Slot>(part?.slot ?? slot0);
  const [name, setName] = useState(part ? (part.custom ? part.name : `${part.name} (내 것)`) : `새 ${SLOT_LABEL[slot0]}`);
  const [tags, setTags] = useState((part?.tags ?? []).join(', '));
  const [colors, setColors] = useState({ ...DEFAULT_PQA, ...part?.colors });
  const [weapon, setWeapon] = useState<WeaponKind>(part?.weapon ?? (slot0 === 'weapon' ? 'slash' : 'none'));
  const [long, setLong] = useState(Boolean(part?.long));
  const [grids, setGrids] = useState(() => gridsFromPart(part));
  const [view, setView] = useState<View>('down');
  const [seg, setSeg] = useState<Seg>(SLOT_SEGS[part?.slot ?? slot0][0]!);
  const [dz, setDz] = useState(0);
  const [tool, setTool] = useState<Tool>('pen');
  const [ch, setCh] = useState<Channel>('p');
  const [tone, setTone] = useState<Tone>(0);
  const [mirror, setMirror] = useState(false);
  const [showLone, setShowLone] = useState(true);
  const [anim, setAnim] = useState<AnimKey>('walk');
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const moving = useRef<[number, number] | null>(null);
  const cvW = canvasOf(seg).w;
  // 손 기준 칸(40칸)과 몸 칸(32칸)을 오가면 가져온 그림 위치를 새로 잡는다
  useEffect(() => {
    setPlacement(null);
    setTool((t) => (t === 'move' ? 'pen' : t));
  }, [cvW]);
  const undo = useRef<Map<string, Grid>[]>([]);
  const redo = useRef<Map<string, Grid>[]>([]);
  const [perfect, setPerfect] = useState(true);
  const [filled, setFilled] = useState(true);
  /** 선·도형을 끄는 중인 양 끝 */
  const [shape, setShape] = useState<[P2, P2] | null>(null);
  /** 붓 한 번: 시작할 때의 그림과 지나온 칸 */
  const stroke = useRef<{ base: Uint8Array; path: P2[] } | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const painting = useRef(false);

  const cv = canvasOf(seg);
  const cell = Math.floor(448 / cv.w);
  const key = gkey(view, seg, dz);
  const grid = grids.get(key)?.px ?? new Uint8Array(cv.w * cv.h);

  // 편집 중인 파츠를 미리보기용으로 등록
  const preview = useMemo<Part>(() => ({
    id: PREVIEW_ID, name, slot, tags: [], layers: layersFromGrids(grids), colors,
    ...(slot === 'weapon' ? { weapon, long } : {}),
  }), [grids, name, slot, colors, weapon, long]);
  const [ver, setVer] = useState(0);
  useEffect(() => {
    registerParts([preview]);
    setVer(partsVersion());
  }, [preview]);
  useEffect(() => () => unregisterPart(PREVIEW_ID), []);
  const previewRecipe = useMemo<Recipe>(() => ({
    ...recipe,
    parts: { ...recipe.parts, [slot]: PREVIEW_ID },
    colors: { ...recipe.colors, slots: { ...recipe.colors.slots, [slot]: colors } },
  }), [recipe, slot, colors]);

  const hexOf = (v: number): string => {
    const { ch: c, tone: t } = decode(v);
    const base = c === 'skin' ? recipe.colors.skin : c === 'hair' ? recipe.colors.hair : c === 'eye' ? recipe.colors.eye
      : c === 'p' || c === 'q' || c === 'a' ? colors[c]
        : c === 'lip' ? mix(recipe.colors.skin, '#8a2f3c', 0.65) : c === 'blush' ? mix(recipe.colors.skin, '#f08ca0', 0.55) : FIXED[c] ?? '#ff00ff';
    const r = paletteRamp(base);
    return [r.base, r.dark, r.shade, r.base, r.light][t]!;
  };

  // 밑그림: 이 자리를 뺀 캐릭터 (기준 자세)
  const under = useMemo(() => {
    if (cv.w !== 32) return null;
    const f = dollFrame({ ...recipe, parts: { ...recipe.parts, [slot]: null } }, 'idle', VIEW_DIR[view], 0);
    return pixelsToCanvas(f.px, 32, 32, f.palette);
  }, [recipe, slot, view, cv.w]);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    if (under) {
      ctx.globalAlpha = 0.35;
      ctx.drawImage(under, 0, 0, 32 * cell, 32 * cell);
      ctx.globalAlpha = 1;
    }
    if (overlay && placement) {
      // 가져온 그림 (밑그림)
      ctx.save();
      ctx.globalAlpha = overlay.opacity;
      ctx.imageSmoothingEnabled = placement.scale < 1;
      ctx.translate(placement.cx * cell, placement.cy * cell);
      ctx.rotate((placement.angle * Math.PI) / 180);
      ctx.scale((placement.flip ? -1 : 1) * placement.scale * cell, placement.scale * cell);
      ctx.drawImage(overlay.canvas, -overlay.width / 2, -overlay.height / 2);
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
    }
    if (cv.w !== 32) {
      // 손 위치 표시
      ctx.fillStyle = 'rgba(242,199,154,0.6)';
      ctx.beginPath();
      ctx.arc((cv.ox + 0.5) * cell, (cv.oy + 0.5) * cell, cell * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // 같은 방향의 다른 레이어는 흐리게
    for (const [k, g] of grids) {
      if (g.view !== view || k === key || canvasOf(g.seg).w !== cv.w) continue;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < g.px.length; i++) {
        const v = g.px[i]!;
        if (!v) continue;
        ctx.fillStyle = hexOf(v);
        ctx.fillRect((i % cv.w) * cell, Math.floor(i / cv.w) * cell, cell, cell);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < grid.length; i++) {
      const v = grid[i]!;
      if (!v) continue;
      ctx.fillStyle = hexOf(v);
      ctx.fillRect((i % cv.w) * cell, Math.floor(i / cv.w) * cell, cell, cell);
      if (decode(v).tone === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect((i % cv.w) * cell + cell / 2 - 1, Math.floor(i / cv.w) * cell + cell / 2 - 1, 2, 2);
      }
    }
    if (shape) {
      ctx.fillStyle = hexOf(code(ch, tone));
      ctx.globalAlpha = 0.8;
      for (const [x, y] of shapePoints(shape)) for (const xx of mirror ? [x, mirrorX(x)] : [x]) ctx.fillRect(xx * cell, y * cell, cell, cell);
      ctx.globalAlpha = 1;
    }
    if (showLone) {
      // 외톨이 도트: 같은 색 채널과 붙어 있지 않은 한 칸은 잡티로 보이기 쉽다 (덩어리로 묶어 그리기)
      ctx.strokeStyle = '#e0306a';
      ctx.lineWidth = 2;
      const chOf = (v: number) => Math.floor((v - 1) / 5);
      for (let i = 0; i < grid.length; i++) {
        const v = grid[i]!;
        if (!v) continue;
        const x = i % cv.w;
        const y = Math.floor(i / cv.w);
        let alone = true;
        for (let dy = -1; dy <= 1 && alone; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cv.w || ny >= cv.h) continue;
          const n = grid[ny * cv.w + nx]!;
          if (n && chOf(n) === chOf(v)) {
            alone = false;
            break;
          }
        }
        if (alone) ctx.strokeRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
      }
      ctx.lineWidth = 1;
    }
    ctx.strokeStyle = 'rgba(128,128,128,0.18)';
    ctx.beginPath();
    for (let i = 1; i < cv.w; i++) {
      ctx.moveTo(i * cell + 0.5, 0);
      ctx.lineTo(i * cell + 0.5, cv.h * cell);
      ctx.moveTo(0, i * cell + 0.5);
      ctx.lineTo(cv.w * cell, i * cell + 0.5);
    }
    ctx.stroke();
    if (mirror) {
      ctx.strokeStyle = 'rgba(200,64,60,0.6)';
      ctx.beginPath();
      const mx = (cv.w === 32 ? 16 : cv.ox + 0.5) * cell;
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, cv.h * cell);
      ctx.stroke();
    }
  });

  const update = (fn: (px: Uint8Array) => void, record = true) => {
    setGrids((gs) => {
      if (record) {
        undo.current.push(new Map([...gs].map(([k, g]) => [k, { ...g, px: new Uint8Array(g.px) }])));
        if (undo.current.length > 50) undo.current.shift();
        redo.current = [];
      }
      const n = new Map(gs);
      const g = n.get(key) ?? { view, seg, dz, px: new Uint8Array(cv.w * cv.h) };
      const px = new Uint8Array(g.px);
      fn(px);
      n.set(key, { ...g, px });
      return n;
    });
  };

  const mirrorX = (x: number) => (cv.w === 32 ? 31 - x : 2 * cv.ox - x);
  const paintAt = (x: number, y: number, first: boolean) => {
    if (x < 0 || y < 0 || x >= cv.w || y >= cv.h) return;
    if (tool === 'picker') {
      const v = grid[y * cv.w + x]!;
      if (v) {
        const d = decode(v);
        setCh(d.ch);
        setTone(d.tone);
        setTool('pen');
      }
      return;
    }
    const val = tool === 'eraser' ? 0 : code(ch, tone);
    if (tool === 'fill') {
      update((px) => {
        const from = px[y * cv.w + x]!;
        if (from === val) return;
        const st = [y * cv.w + x];
        while (st.length) {
          const i = st.pop()!;
          if (px[i] !== from) continue;
          px[i] = val;
          const xx = i % cv.w;
          if (xx > 0) st.push(i - 1);
          if (xx < cv.w - 1) st.push(i + 1);
          if (i >= cv.w) st.push(i - cv.w);
          if (i < cv.w * (cv.h - 1)) st.push(i + cv.w);
        }
      });
      return;
    }
    if (tool === 'replace') {
      // 누른 칸과 같은 색(채널·명암)을 이 레이어에서 모두 바꾼다
      update((px) => {
        const from = px[y * cv.w + x]!;
        if (from) for (let i = 0; i < px.length; i++) if (px[i] === from) px[i] = val;
      });
      return;
    }
    // 붓: 빠르게 끌어도 끊기지 않게 칸 사이를 잇고, 픽셀 퍼펙트면 ㄱ자 모서리를 뺀다
    if (first || !stroke.current) stroke.current = { base: new Uint8Array(grid), path: [[x, y]] };
    else {
      const last = stroke.current.path[stroke.current.path.length - 1]!;
      if (last[0] === x && last[1] === y) return;
      stroke.current.path.push(...linePoints(last, [x, y]).slice(1));
    }
    const { base, path } = stroke.current;
    const pts = perfect && tool === 'pen' ? pixelPerfect(path) : path;
    update((px) => {
      px.set(base);
      stamp(px, pts, tool === 'lighten' ? (v) => shadeCode(v, 1) : tool === 'darken' ? (v) => shadeCode(v, -1) : () => val);
    }, first);
  };

  /** 칸들에 값 넣기 (좌우 대칭 포함, 같은 칸은 한 번만) */
  const stamp = (px: Uint8Array, pts: P2[], fn: (old: number) => number) => {
    const done = new Set<number>();
    for (const [x, y] of pts) for (const xx of mirror ? [x, mirrorX(x)] : [x]) {
      if (xx < 0 || y < 0 || xx >= cv.w || y >= cv.h) continue;
      const i = y * cv.w + xx;
      if (done.has(i)) continue;
      done.add(i);
      px[i] = fn(px[i]!);
    }
  };
  const shapePoints = ([a, b]: [P2, P2]): P2[] =>
    tool === 'line' ? linePoints(a, b) : tool === 'rect' ? rectPoints(a, b, filled) : ellipsePoints(a, b, filled);

  const step = (from: typeof undo, to: typeof undo) => {
    const m = from.current.pop();
    if (!m) return;
    to.current.push(grids);
    setGrids(m);
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches('input:not([type=checkbox]):not([type=range]), textarea')) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) stepRef.current(redo, undo);
      else stepRef.current(undo, redo);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** 칸 좌표 (소수) */
  const atF = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * cv.w, ((e.clientY - r.top) / r.height) * cv.h];
  };

  const at = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * cv.w), Math.floor(((e.clientY - r.top) / r.height) * cv.h)];
  };

  const shift = (dx: number, dy: number) =>
    update((px) => {
      const old = new Uint8Array(px);
      px.fill(0);
      for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < cv.w && ny < cv.h) px[ny * cv.w + nx] = old[y * cv.w + x]!;
      }
    });

  const flip = () =>
    update((px) => {
      const old = new Uint8Array(px);
      for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
        const mx = mirrorX(x);
        px[y * cv.w + x] = mx >= 0 && mx < cv.w ? old[y * cv.w + mx]! : 0;
      }
    });

  const copyView = (to: View) => {
    undo.current.push(new Map(grids));
    setGrids((gs) => {
      const n = new Map([...gs].filter(([, g]) => g.view !== to));
      for (const g of gs.values()) if (g.view === view) n.set(gkey(to, g.seg, g.dz), { ...g, view: to, px: new Uint8Array(g.px) });
      return n;
    });
  };

  const usedSegs = new Set([...grids.values()].filter((g) => g.view === view && g.px.some(Boolean)).map((g) => `${g.seg}|${g.dz}`));

  const build = (): Part => ({
    id: part?.custom ? part.id : `my.${slot}.${Date.now().toString(36)}`,
    name: name.trim() || '이름 없는 파츠',
    slot,
    tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
    layers: layersFromGrids(grids),
    colors,
    ...(slot === 'weapon' ? { weapon, long } : {}),
    custom: true,
  });

  return (
    <div className="workshop studio editor">
      <header className="ws-head">
        <div className="head-row">
          <button className="link" onClick={() => onClose()}>
            ← 캐릭터 공방으로 (저장 안 함)
          </button>
          <ThemeToggle />
        </div>
        <h1>파츠 편집기</h1>
        <p className="muted">
          방향(앞·옆·뒤)과 부위를 골라 기준 몸체 위에 칠합니다. 부위에 칠한 도트는 그 부위와 함께 움직입니다. 색은 채널(피부·주색 …)로
          칠해서 캐릭터마다 다른 색으로 쓸 수 있고, '자동' 명암은 이웃을 보고 밝고 어두운 곳을 정합니다.
        </p>
      </header>
      <div className="ws-grid">
        <section className="ws-card">
          <h2>파츠 정보</h2>
          <label className="pick">
            <span>이름</span>
            <input id="pe-name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="pick">
            <span>자리</span>
            <select id="pe-slot" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
              {(Object.keys(SLOT_LABEL) as Slot[]).map((s) => (
                <option key={s} value={s}>
                  {SLOT_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="pick">
            <span>꼬리표 (쉼표로 구분, 필터에 쓰임)</span>
            <input id="pe-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="판타지, 기사" />
          </label>
          {slot === 'weapon' && (
            <>
              <label className="pick">
                <span>무기 종류 (공격 동작)</span>
                <select id="pe-weapon" value={weapon} onChange={(e) => setWeapon(e.target.value as WeaponKind)}>
                  <option value="slash">베기</option>
                  <option value="thrust">찌르기</option>
                  <option value="bow">활쏘기</option>
                  <option value="cast">마법</option>
                  <option value="tool">도구 (일하기)</option>
                </select>
              </label>
              <label className="check small">
                <input type="checkbox" checked={long} onChange={(e) => setLong(e.target.checked)} />
                <span>긴 무기 (세워 들기)</span>
              </label>
            </>
          )}
          <h3>기본색</h3>
          {(['p', 'q', 'a'] as const).map((c) => (
            <label key={c} className="pick inline">
              <span>{CHANNEL_LABEL[c]}</span>
              <input type="color" value={colors[c]} onChange={(e) => setColors((cs) => ({ ...cs, [c]: e.target.value }))} />
            </label>
          ))}
          <h2>움직임 확인</h2>
          <DollAnim recipe={previewRecipe} anim={anim} scale={2} version={ver} />
          <div className="anim-chips">
            {(['idle', 'walk', 'run', 'attack', 'hurt', 'jump', 'happy'] as AnimKey[]).map((a) => (
              <button key={a} className={anim === a ? 'on' : ''} onClick={() => setAnim(a)}>
                {a === 'attack' ? '공격' : { idle: '대기', walk: '걷기', run: '달리기', hurt: '피격', jump: '점프', happy: '기쁨' }[a as string]}
              </button>
            ))}
          </div>
          <div className="row wrap">
            <button
              className="primary"
              onClick={() => {
                const p = build();
                unregisterPart(PREVIEW_ID);
                saveMyPart(p);
                onClose(p);
              }}
            >
              저장하고 입히기
            </button>
            <button onClick={() => downloadJson(`${name || 'part'}.json`, partToJson(build()))}>파일로 내보내기</button>
            {part?.custom && (
              <button
                className="ghost"
                onClick={() => {
                  if (!confirm(`'${part.name}' 파츠를 지울까요?`)) return;
                  deleteMyPart(part.id);
                  onClose();
                }}
              >
                파츠 지우기
              </button>
            )}
          </div>
        </section>

        <section className="ws-card ws-result">
          <div className="tools" role="group" aria-label="방향">
            {(['down', 'side', 'up'] as View[]).map((v) => (
              <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                {VIEW_LABEL[v]}
              </button>
            ))}
          </div>
          <div className="row wrap">
            <label className="pick inline">
              <span>부위</span>
              <select
                id="pe-seg"
                value={seg}
                onChange={(e) => setSeg(e.target.value as Seg)}
              >
                {[...SLOT_SEGS[slot], ...SEGS.filter((s) => !SLOT_SEGS[slot].includes(s))].map((s) => (
                  <option key={s} value={s}>
                    {usedSegs.has(`${s}|${dz}`) ? '● ' : ''}
                    {SEG_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="pick inline">
              <span>앞뒤</span>
              <select id="pe-dz" value={dz} onChange={(e) => setDz(Number(e.target.value))}>
                {[-4, -2, -1, 0, 1, 2, 3, 5].map((n) => (
                  <option key={n} value={n}>
                    {n > 0 ? `+${n} (앞)` : n < 0 ? `${n} (뒤)` : '0'}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <canvas
            ref={ref}
            className="part-canvas"
            width={cv.w * cell}
            height={cv.h * cell}
            aria-label="파츠 그리기 칸"
            onPointerDown={(e) => {
              ref.current!.setPointerCapture(e.pointerId);
              if (tool === 'move') {
                moving.current = atF(e);
                return;
              }
              painting.current = true;
              if (SHAPES.includes(tool)) setShape([at(e), at(e)]);
              else paintAt(...at(e), true);
            }}
            onPointerMove={(e) => {
              if (tool === 'move' && moving.current && placement) {
                const [x, y] = atF(e);
                const [x0, y0] = moving.current;
                moving.current = [x, y];
                setPlacement({ ...placement, cx: placement.cx + x - x0, cy: placement.cy + y - y0 });
                return;
              }
              if (!painting.current) return;
              if (SHAPES.includes(tool)) setShape((q) => (q ? [q[0], at(e)] : q));
              else if (STROKES.includes(tool)) paintAt(...at(e), false);
            }}
            onPointerUp={() => {
              if (shape) {
                const pts = shapePoints(shape);
                update((px) => stamp(px, pts, () => code(ch, tone)));
                setShape(null);
              }
              painting.current = false;
              stroke.current = null;
              moving.current = null;
            }}
            onWheel={(e) => {
              if (tool !== 'move' || !placement) return;
              setPlacement({ ...placement, scale: placement.scale * (e.deltaY < 0 ? 1.06 : 1 / 1.06) });
            }}
          />
          <div className="row wrap">
            <div className="tools" role="group" aria-label="도구">
              {(Object.keys(TOOL_LABEL) as Tool[]).filter((t) => t !== 'move' || placement).map((t) => (
                <button key={t} className={tool === t ? 'on' : ''} onClick={() => setTool(t)}>
                  {TOOL_LABEL[t]}
                </button>
              ))}
            </div>
            <label className="check small">
              <input id="pe-mirror" type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
              <span>좌우 대칭</span>
            </label>
            <label className="check small" title="펜으로 그릴 때 ㄱ자로 뭉치는 모서리 칸을 자동으로 뺍니다">
              <input id="pe-perfect" type="checkbox" checked={perfect} onChange={(e) => setPerfect(e.target.checked)} />
              <span>픽셀 퍼펙트</span>
            </label>
            <label className="check small">
              <input id="pe-filled" type="checkbox" checked={filled} onChange={(e) => setFilled(e.target.checked)} />
              <span>도형 속 채우기</span>
            </label>
            <label className="check small" title="같은 색과 붙어 있지 않은 한 칸 (눈·하이라이트처럼 일부러 둔 것이면 괜찮습니다)">
              <input id="pe-lone" type="checkbox" checked={showLone} onChange={(e) => setShowLone(e.target.checked)} />
              <span>외톨이 도트 표시</span>
            </label>
          </div>
          <div className="row wrap">
            <button onClick={() => step(undo, redo)} title="Ctrl+Z">되돌리기</button>
            <button onClick={() => step(redo, undo)} title="Ctrl+Shift+Z">다시 하기</button>
            <button onClick={() => shift(-1, 0)} aria-label="왼쪽으로">←</button>
            <button onClick={() => shift(1, 0)} aria-label="오른쪽으로">→</button>
            <button onClick={() => shift(0, -1)} aria-label="위로">↑</button>
            <button onClick={() => shift(0, 1)} aria-label="아래로">↓</button>
            <button onClick={flip}>좌우 뒤집기</button>
            <button onClick={() => update((px) => px.fill(0))}>이 레이어 지우기</button>
          </div>
          <div className="row wrap">
            <span className="small muted">이 방향의 모든 레이어를 복사:</span>
            {(['down', 'side', 'up'] as View[]).filter((v) => v !== view).map((v) => (
              <button key={v} onClick={() => copyView(v)}>
                → {VIEW_LABEL[v]}
              </button>
            ))}
          </div>
        </section>

        <section className="ws-card">
          <h2>색 채널</h2>
          <div className="channel-grid">
            {CHANNELS.map((c) => (
              <button key={c} className={ch === c ? 'on' : ''} onClick={() => { setCh(c); if (tool === 'eraser' || tool === 'picker') setTool('pen'); }}>
                <span className="chip" style={{ background: hexOf(code(c, 3)) }} />
                <span className="small">{CHANNEL_LABEL[c]}</span>
              </button>
            ))}
          </div>
          <h3>명암</h3>
          <div className="tools" role="group" aria-label="명암">
            {TONES.map(([t, l]) => (
              <button key={t} className={tone === t ? 'on' : ''} onClick={() => setTone(t)}>
                <span className="chip" style={{ background: hexOf(code(ch, t)) }} /> {l}
              </button>
            ))}
          </div>
          <p className="muted small">
            피부·머리색·눈동자는 캐릭터의 색을, 주색·보조색·포인트는 이 파츠의 색(캐릭터마다 바꿀 수 있음)을 씁니다. 외곽선은 자동으로
            그려지니 칠하지 않아도 됩니다.
          </p>
          <h3>부위 안내</h3>
          <ul className="small muted">
            <li>무기·보조 손: 살구색 점이 손입니다. 무기는 위를 향하게 그리면 동작이 돌려 줍니다.</li>
            <li>옆모습은 왼쪽을 보는 모습. 오른쪽은 자동으로 뒤집힙니다.</li>
            <li>'머리 뒤'·'등 뒤'는 몸 뒤에 그려집니다 (긴 머리, 망토). 뒷모습에서는 등 뒤가 맨 앞입니다.</li>
          </ul>
        </section>
      </div>
      <ImportPanel
        key={`${cv.w}x${cv.h}`}
        gw={cv.w}
        gh={cv.h}
        anchor={ANCHOR[seg].at}
        span={ANCHOR[seg].span}
        slot={slot}
        skin={recipe.colors.skin}
        hair={recipe.colors.hair}
        hexOf={hexOf}
        placement={placement}
        setPlacement={setPlacement}
        onOverlay={setOverlay}
        onMoveTool={() => setTool('move')}
        onApply={(codes, replace) =>
          update((px) => {
            if (replace) px.fill(0);
            for (let i = 0; i < px.length; i++) if (codes[i]) px[i] = codes[i]!;
          })
        }
      />
    </div>
  );
}
