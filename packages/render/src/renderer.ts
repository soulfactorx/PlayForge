import type { Entity, Simulation } from '@playforge/core';
import { PALETTE, TILE, getSprite, spriteVersion, type Resolution, type SpriteDef } from './sprites.js';
import { snapColor } from './palettes.js';
import { ambientAt, paintLight, type Light } from './lighting.js';
import { VfxLayer, loadVfx, vfxLibrary, type VfxHost } from './vfx.js';

type Canvas = HTMLCanvasElement | OffscreenCanvas;

function makeCanvas(w: number, h: number): Canvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** 팔레트 인덱스 프레임을 캔버스로 굽는다 (스프라이트·해상도마다 한 번) */
class Atlas {
  private readonly cache = new Map<string, Canvas[]>();
  private version = -1;

  private readonly animCache = new Map<string, Record<string, Canvas[]>>();

  /** 방향·동작 프레임 (없는 동작은 idle_down, 그것도 없으면 기본 프레임) */
  anim(key: string, n: number, name: string): Canvas[] | null {
    const def = getSprite(key);
    if (!def.buildAnims) return null;
    if (this.version !== spriteVersion()) this.frames(key, n);
    const ck = `${key}@${n}`;
    let all = this.animCache.get(ck);
    if (!all) {
      const palette = def.palette ?? PALETTE;
      all = Object.fromEntries(Object.entries(def.buildAnims(n)).map(([k, fs]) => [k, fs.map((f) => toCanvas(f, palette))]));
      this.animCache.set(ck, all);
    }
    return all[name] ?? all['idle_down'] ?? null;
  }

  /** 이어지는 타일의 이웃별 그림 16장 (없으면 null) */
  auto(key: string, n: number): Canvas[] | null {
    const def = getSprite(key);
    if (!def.auto) return null;
    if (this.version !== spriteVersion()) this.frames(key, n);
    const ck = `auto:${key}@${n}`;
    let c = this.cache.get(ck);
    if (!c) {
      c = def.auto(n).map((f) => toCanvas(f, def.palette ?? PALETTE));
      this.cache.set(ck, c);
    }
    return c;
  }

  frames(key: string, n: number): { canvases: Canvas[]; def: SpriteDef } {
    if (this.version !== spriteVersion()) {
      this.cache.clear();
      this.animCache.clear();
      this.version = spriteVersion();
    }
    const def = getSprite(key);
    const ck = `${key}@${n}`;
    let canvases = this.cache.get(ck);
    if (!canvases) {
      const palette = def.palette ?? PALETTE;
      canvases = def.build(n).map((f) => toCanvas(f, palette));
      this.cache.set(ck, canvases);
    }
    return { canvases, def };
  }
}

function toCanvas(f: Uint8Array, palette: readonly (string | null)[]): Canvas {
  const m = Math.round(Math.sqrt(f.length));
  const c = makeCanvas(m, m);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const img = ctx.createImageData(m, m);
  for (let i = 0; i < f.length; i++) {
    const raw = palette[f[i]!];
    if (!raw) continue;
    // 게임 팔레트가 정해져 있으면 마지막에 모든 색을 그 안의 색으로
    const hex = snapColor(raw);
    img.data[i * 4] = parseInt(hex.slice(1, 3), 16);
    img.data[i * 4 + 1] = parseInt(hex.slice(3, 5), 16);
    img.data[i * 4 + 2] = parseInt(hex.slice(5, 7), 16);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** 엔티티가 그려질 스프라이트 키. 스프라이트가 없는 타입은 그리지 않는다 (예: 가문). */
export function spriteKeyOf(sim: Simulation, e: Entity): string | undefined {
  const t = sim.pack.types[e.type];
  if (!t) return undefined;
  if (t.spriteBy) {
    const v = e.props[t.spriteBy.prop];
    const k = t.spriteBy.map[String(v)];
    if (k) return k;
  }
  return t.sprite;
}

export interface Camera {
  /** 화면 중앙의 월드 좌표 (타일 단위) */
  x: number;
  y: number;
  /** 화면에서 타일 한 칸의 크기 (기기 픽셀) */
  tile: number;
}

export interface Pick {
  tileX: number;
  tileY: number;
  entity: Entity | null;
}

/** 화면 타일 크기 한계 (기기 픽셀) */
const MIN_TILE = 8;
const MAX_TILE = 512;

/**
 * 도트 월드 렌더러 (Canvas 2D).
 * - 화면 타일이 도트 해상도 이상이면 정수 배로 맞춰 또렷하게 (보간 없음)
 * - 해상도보다 작게 보일 때는 부드럽게 축소한다 (고해상도 에셋을 작은 화면에서 볼 때)
 * 시뮬레이션 상태를 읽기만 한다.
 */
/** 밤에 불이 켜지는 것 */
const LAMPS = /^(castle|village|farm)|house|inn|shop|castle|church|lighthouse|blacksmith|campfire|fire/;
const LAMP_TILES = new Set(['table', 'counter']);

export class MapRenderer {
  readonly camera: Camera = { x: 0, y: 0, tile: 48 };
  /** 도트 해상도: 타일 한 칸이 몇 도트인지 */
  private _res: Resolution = 16;
  selectedId: number | null = null;
  hoverTile: { x: number; y: number } | null = null;

  private readonly atlas = new Atlas();
  /** 화면 효과 (pixelfx) */
  readonly vfx = new VfxLayer();
  /** 밤낮 조명: 지금 시각(0~24). null이면 끔 */
  hour: number | null = null;
  private lightCanvas: Canvas | null = null;
  private lightImage: ImageData | null = null;
  private pendingVfx: { id: string; x?: number; y?: number; entity?: number; at: number }[] = [];
  private lastPos = new Map<number, [number, number]>();
  private lastSprite = new Map<number, string>();
  private readonly ctx: CanvasRenderingContext2D;
  private prev = new Map<number, { x: number; y: number }>();
  private moving = new Set<number>();
  /** 엔티티가 마지막으로 바라본 방향 */
  private facing = new Map<number, 'down' | 'up' | 'left' | 'right'>();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** 시뮬레이션을 한 틱 진행하기 직전에 호출: 보간용 이전 위치 기록 */
  beforeStep(sim: Simulation): void {
    this.prev = new Map(sim.entities().map((e) => [e.id, { x: e.props.x as number, y: e.props.y as number }]));
  }

  /** 진행 직후 호출: 이번 틱에 움직인 엔티티 기록 (걷기 애니메이션) */
  afterStep(sim: Simulation): void {
    this.moving.clear();
    for (const e of sim.entities()) {
      const p = this.prev.get(e.id);
      if (p && (p.x !== e.props.x || p.y !== e.props.y)) {
        this.moving.add(e.id);
        const dx = (e.props.x as number) - p.x;
        const dy = (e.props.y as number) - p.y;
        this.facing.set(e.id, Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
      }
    }
  }

  get resolution(): Resolution {
    return this._res;
  }

  /** 해상도 이상이면 해상도의 정수 배로, 아래면 그대로 (정수 픽셀) */
  private snap(px: number): number {
    const t = Math.min(MAX_TILE, Math.max(MIN_TILE, px));
    return t >= this._res ? Math.max(1, Math.round(t / this._res)) * this._res : Math.max(1, Math.round(t));
  }

  /** 해상도를 바꿔도 화면의 타일 크기는 비슷하게 유지한다 */
  setResolution(n: Resolution): void {
    if (n === this._res) return;
    this._res = n;
    this.camera.tile = this.snap(this.camera.tile);
  }

  /** 화면에서 타일 한 칸이 대략 px 픽셀이 되도록 */
  setTileScreenSize(px: number): void {
    this.camera.tile = this.snap(px);
  }

  /** 확대/축소 한 단계: 화면 타일 크기를 약 1.25배씩 */
  zoomBy(dir: 1 | -1): void {
    const cur = this.camera.tile;
    let next = this.snap(dir > 0 ? cur * 1.25 : cur / 1.25);
    // 정수 배 맞춤 때문에 제자리면 한 칸 더
    if (next === cur) next = this.snap(dir > 0 ? cur + Math.max(1, Math.min(this._res, cur * 0.25)) : cur - Math.max(1, cur * 0.2));
    this.camera.tile = next;
  }

  centerOn(x: number, y: number): void {
    this.camera.x = x;
    this.camera.y = y;
  }

  fitMap(sim: Simulation): void {
    const { width, height } = sim.scenario.map;
    this.camera.x = width / 2;
    this.camera.y = height / 2;
    const fit = Math.floor(Math.min(this.canvas.width / width, this.canvas.height / height));
    // 맵이 화면에 다 들어오게, 너무 크지 않게
    const t = Math.min(fit, 160);
    this.camera.tile = t >= this._res ? Math.max(1, Math.floor(t / this._res)) * this._res : Math.max(MIN_TILE, t);
  }

  /** 화면에서 타일 한 칸의 픽셀 크기 */
  get scale(): number {
    return this.camera.tile;
  }

  /** 월드 타일 좌표 → 화면 픽셀 */
  toScreen(tx: number, ty: number): [number, number] {
    const s = this.scale;
    return [
      Math.round((tx - this.camera.x) * s + this.canvas.width / 2),
      Math.round((ty - this.camera.y) * s + this.canvas.height / 2),
    ];
  }

  toWorld(px: number, py: number): [number, number] {
    const s = this.scale;
    return [(px - this.canvas.width / 2) / s + this.camera.x, (py - this.canvas.height / 2) / s + this.camera.y];
  }

  pick(sim: Simulation, px: number, py: number): Pick {
    const [wx, wy] = this.toWorld(px, py);
    const tileX = Math.floor(wx);
    const tileY = Math.floor(wy);
    const hits = sim.entities().filter((e) => e.props.x === tileX && e.props.y === tileY && spriteKeyOf(sim, e));
    // 위에 그려진 것(나중에 생긴 것) 우선
    hits.sort((a, b) => b.id - a.id);
    return { tileX, tileY, entity: hits[0] ?? null };
  }

  /**
   * @param alpha 다음 틱까지 진행률 (0~1). 이동을 부드럽게 보간한다.
   * @param now   애니메이션 시계 (ms)
   */
  render(sim: Simulation, alpha: number, now: number): void {
    const { ctx, canvas } = this;
    const s = this.scale;
    const n = this._res;
    // 해상도보다 작게 그릴 때만 부드럽게 축소
    ctx.imageSmoothingEnabled = s < n;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#14131b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const { width, height } = sim.scenario.map;
    // 화면에 보이는 타일만 (해상도가 높아도 큰 이미지를 만들지 않는다)
    const [wx0, wy0] = this.toWorld(0, 0);
    const [wx1, wy1] = this.toWorld(canvas.width, canvas.height);
    const x0 = Math.max(0, Math.floor(wx0));
    const y0 = Math.max(0, Math.floor(wy0));
    const x1 = Math.min(width - 1, Math.floor(wx1));
    const y1 = Math.min(height - 1, Math.floor(wy1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        // 이웃 타일과 틈이 생기지 않도록 양 끝을 각각 반올림
        const [ax, ay] = this.toScreen(x, y);
        const [bx, by] = this.toScreen(x + 1, y + 1);
        const key = sim.tiles.length ? sim.tileAt(x, y) : null;
        if (!key) {
          ctx.fillStyle = (x + y) % 2 ? '#2a2836' : '#302e3e';
          ctx.fillRect(ax, ay, bx - ax, by - ay);
          continue;
        }
        const { canvases, def } = this.atlas.frames(key, n);
        const fi = canvases.length > 1 ? Math.floor(now / def.frameMs) % canvases.length : 0;
        let src = canvases[fi]!;
        if (def.auto || def.cutout) {
          // 이어지는 타일: 이웃을 보고 테두리 모양을 고르고, 투명한 곳에는 이웃 바닥을 깐다
          const near = [sim.tileAt(x, y - 1), sim.tileAt(x + 1, y), sim.tileAt(x, y + 1), sim.tileAt(x - 1, y)];
          let mask = 0;
          near.forEach((k, i) => {
            if (k === null || k === key) mask |= 1 << i;
          });
          if (mask !== 15 || def.cutout) {
            const under = near.find((k): k is string => k !== null && k !== key && !getSprite(k).cutout && !getSprite(k).auto) ?? (def.cutout ? 'grass' : null);
            if (under) ctx.drawImage(this.atlas.frames(under, n).canvases[0] as CanvasImageSource, ax, ay, bx - ax, by - ay);
            if (mask !== 15) src = this.atlas.auto(key, n)?.[mask] ?? src;
          }
        }
        ctx.drawImage(src as CanvasImageSource, ax, ay, bx - ax, by - ay);
      }
    }

    if (this.hoverTile) {
      const [hx, hy] = this.toScreen(this.hoverTile.x, this.hoverTile.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(1, Math.round(s / 32));
      ctx.strokeRect(hx + 0.5, hy + 0.5, s - 1, s - 1);
    }

    // 엔티티: 보간 위치 계산 후 y 순으로 그림
    const drawn = sim
      .entities()
      .map((e) => {
        const key = spriteKeyOf(sim, e);
        if (!key) return null;
        const p = this.prev.get(e.id);
        const ex = e.props.x as number;
        const ey = e.props.y as number;
        const x = p ? p.x + (ex - p.x) * alpha : ex;
        const y = p ? p.y + (ey - p.y) * alpha : ey;
        return { e, key, x, y };
      })
      .filter((d): d is NonNullable<typeof d> => d !== null)
      .sort((a, b) => a.y - b.y || a.e.id - b.e.id);

    const avatarId = sim.avatar?.id;
    for (const d of drawn) {
      const [sx, sy] = this.toScreen(d.x, d.y);
      if (sx > canvas.width || sy > canvas.height || sx + s < 0 || sy + s < 0) continue;
      const { canvases, def } = this.atlas.frames(d.key, n);
      if (def.shadow) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(sx + s / 2, sy + s * 0.94, s * 0.3, s * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      let src: HTMLCanvasElement;
      const moving = this.moving.has(d.e.id);
      const animName = `${moving ? 'walk' : 'idle'}_${this.facing.get(d.e.id) ?? 'down'}`;
      const animFrames = def.buildAnims ? this.atlas.anim(d.key, n, animName) : null;
      if (animFrames) {
        // 틀 캐릭터: 바라보는 방향 + 걷기/대기
        const which = moving ? 'walk' : 'idle';
        const durs = def.animDurations?.[which];
        const t = now + d.e.id * 97;
        if (durs && durs.length === animFrames.length) {
          // 프레임마다 다른 길이 (자세를 잠시 멈추는 프레임)
          const total = durs.reduce((a, b) => a + b, 0);
          let r = t % total;
          let fi = 0;
          while (fi < durs.length - 1 && r >= durs[fi]!) r -= durs[fi++]!;
          src = animFrames[fi] as HTMLCanvasElement;
        } else {
          const ms = def.animMs?.[which] ?? def.frameMs;
          src = animFrames[Math.floor(t / ms) % animFrames.length] as HTMLCanvasElement;
        }
      } else {
        // 사람은 움직일 때만 걷기 프레임, 건물·타일형은 자체 애니메이션
        const animated = canvases.length > 1 && (!def.shadow || moving);
        const fi = animated ? Math.floor((now + d.e.id * 97) / def.frameMs) % canvases.length : 0;
        src = canvases[fi] as HTMLCanvasElement;
      }
      // 고정 크기 에셋도 현재 화면 크기에 맞춰 (에셋이 더 크면 부드럽게 축소)
      ctx.imageSmoothingEnabled = s < src.width;
      ctx.drawImage(src as CanvasImageSource, sx, sy, s, s);
      ctx.imageSmoothingEnabled = s < n;

      if (d.e.id === avatarId) this.drawMarker(sx + s / 2, sy - s * 0.15, '#f2d45c', now);
      if (d.e.id === this.selectedId) this.drawBrackets(sx, sy, s);
    }

    // 화면 효과: 규칙의 vfx(...) 요청 → 효과 층 (효과 도트 = 캐릭터 도트 크기)
    this.lastPos = new Map(drawn.map((d) => [d.e.id, [d.x, d.y] as [number, number]]));
    this.lastSprite = new Map(drawn.map((d) => [d.e.id, d.key]));
    for (const r of sim.drainVfx()) this.pendingVfx.push({ ...r, at: now });
    if (this.pendingVfx.length) {
      if (!vfxLibrary()) void loadVfx();
      else {
        const host = this.vfxHost();
        for (const r of this.pendingVfx) {
          if (now - r.at > 1500) continue;
          const [cx, cy] = this.toWorld(canvas.width / 2, canvas.height / 2);
          this.vfx.spawn(r.id, r.x ?? Math.floor(cx), r.y ?? Math.floor(cy), host, r.entity);
        }
        this.pendingVfx = [];
      }
    }
    this.renderLight(sim, x0, y0, x1, y1, avatarId);
    this.vfx.render(ctx, canvas.width, canvas.height, now, s / 32, (tx, ty) => this.toScreen(tx, ty), this.vfxHost());
  }

  /** 하늘빛을 곱하고 등불(집·탁자·내 캐릭터) 둘레는 덜 어둡게 */
  private renderLight(sim: Simulation, x0: number, y0: number, x1: number, y1: number, avatarId?: number): void {
    if (this.hour === null) return;
    const ambient = ambientAt(this.hour);
    if (ambient.every((v) => v === 255)) return;
    const { ctx, canvas } = this;
    const px = Math.max(1, Math.round(this.scale / 32));
    const W = Math.ceil(canvas.width / px);
    const H = Math.ceil(canvas.height / px);
    const tile = this.scale / px;
    const lights: Light[] = [];
    const add = (tx: number, ty: number, r: number) => {
      const [sx, sy] = this.toScreen(tx, ty);
      lights.push({ x: sx / px, y: sy / px, r: r * tile });
    };
    // 어스름할 때부터 불을 켠다
    if (ambient[0] + ambient[1] + ambient[2] < 640) {
      for (const [id, key] of this.lastSprite) {
        const p = this.lastPos.get(id)!;
        if (id === avatarId) add(p[0] + 0.5, p[1] + 0.6, 2.4);
        else if (LAMPS.test(key)) add(p[0] + 0.5, p[1] + 0.6, 2.2);
      }
      if (sim.tiles.length) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (LAMP_TILES.has(sim.tileAt(x, y) ?? '')) add(x + 0.5, y + 0.5, 1.9);
    }
    if (!this.lightCanvas || this.lightCanvas.width !== W || this.lightCanvas.height !== H) {
      this.lightCanvas = makeCanvas(W, H);
      this.lightImage = new ImageData(W, H);
    }
    const [wx, wy] = this.toScreen(0, 0);
    paintLight(new Uint32Array(this.lightImage!.data.buffer), W, H, ambient, lights, -Math.round(wx / px), -Math.round(wy / px));
    (this.lightCanvas.getContext('2d') as CanvasRenderingContext2D).putImageData(this.lightImage!, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.lightCanvas as CanvasImageSource, 0, 0, W * px, H * px);
    ctx.restore();
  }

  private vfxHost(): VfxHost {
    return {
      entityPos: (id) => this.lastPos.get(id),
      entitySprite: (id) => this.lastSprite.get(id),
    };
  }

  /** 규칙 없이 화면에 효과를 띄운다 (타일 좌표) */
  playVfx(id: string, tx: number, ty: number, entity?: number): void {
    this.pendingVfx.push({ id, x: tx, y: ty, entity, at: performance.now() });
  }

  private drawMarker(cx: number, cy: number, color: string, now: number): void {
    const z = Math.max(1, this.scale / 16);
    const bob = Math.round(Math.sin(now / 200) * z);
    const { ctx } = this;
    ctx.fillStyle = '#1b1a24';
    ctx.beginPath();
    ctx.moveTo(cx - 3 * z - 1, cy - 4 * z + bob - 1);
    ctx.lineTo(cx + 3 * z + 1, cy - 4 * z + bob - 1);
    ctx.lineTo(cx, cy + bob + 1);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - 3 * z, cy - 4 * z + bob);
    ctx.lineTo(cx + 3 * z, cy - 4 * z + bob);
    ctx.lineTo(cx, cy + bob);
    ctx.fill();
  }

  private drawBrackets(x: number, y: number, s: number): void {
    const { ctx } = this;
    const l = Math.max(4, s / 4);
    const w = Math.max(2, Math.round(s / 16));
    ctx.fillStyle = '#f2d45c';
    for (const [cx, cy, dx, dy] of [
      [x, y, 1, 1],
      [x + s, y, -1, 1],
      [x, y + s, 1, -1],
      [x + s, y + s, -1, -1],
    ] as const) {
      ctx.fillRect(dx > 0 ? cx : cx - l, dy > 0 ? cy : cy - w, l, w);
      ctx.fillRect(dx > 0 ? cx : cx - w, dy > 0 ? cy : cy - l, w, l);
    }
  }
}

const sharedAtlas = new Atlas();

/** 갤러리·아이콘용: 스프라이트 첫 프레임을 데이터 URL로 (size = 결과 이미지 한 변의 픽셀) */
export function spriteDataUrl(key: string, size = 48, n: Resolution = TILE as Resolution): string {
  const src = sharedAtlas.frames(key, n).canvases[0]!;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  // 결과가 원본보다 작으면 부드럽게 축소, 크면 도트 그대로 확대
  ctx.imageSmoothingEnabled = size < (src as HTMLCanvasElement).width;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src as CanvasImageSource, 0, 0, c.width, c.height);
  return c.toDataURL();
}
