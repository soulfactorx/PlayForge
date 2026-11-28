import type { Entity, Simulation } from '@playforge/core';
import { PALETTE, TILE, getSprite, spriteVersion, type Resolution, type SpriteDef } from './sprites.js';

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

  frames(key: string, n: number): { canvases: Canvas[]; def: SpriteDef } {
    if (this.version !== spriteVersion()) {
      this.cache.clear();
      this.version = spriteVersion();
    }
    const def = getSprite(key);
    const ck = `${key}@${n}`;
    let canvases = this.cache.get(ck);
    if (!canvases) {
      const palette = def.palette ?? PALETTE;
      canvases = def.build(n).map((f) => {
        const m = Math.round(Math.sqrt(f.length));
        const c = makeCanvas(m, m);
        const ctx = c.getContext('2d') as CanvasRenderingContext2D;
        const img = ctx.createImageData(m, m);
        for (let i = 0; i < f.length; i++) {
          const hex = palette[f[i]!];
          if (!hex) continue;
          img.data[i * 4] = parseInt(hex.slice(1, 3), 16);
          img.data[i * 4 + 1] = parseInt(hex.slice(3, 5), 16);
          img.data[i * 4 + 2] = parseInt(hex.slice(5, 7), 16);
          img.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        return c;
      });
      this.cache.set(ck, canvases);
    }
    return { canvases, def };
  }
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
  /** 정수 배율 (도트 1개가 화면 몇 픽셀인지) */
  zoom: number;
}

export interface Pick {
  tileX: number;
  tileY: number;
  entity: Entity | null;
}

/**
 * 도트 월드 렌더러 (Canvas 2D, 정수 배율, 픽셀 보간 없음).
 * 시뮬레이션 상태를 읽기만 한다.
 */
export class MapRenderer {
  readonly camera: Camera = { x: 0, y: 0, zoom: 3 };
  /** 도트 해상도: 타일 한 칸이 몇 도트인지 */
  private _res: Resolution = 16;
  selectedId: number | null = null;
  hoverTile: { x: number; y: number } | null = null;

  private readonly atlas = new Atlas();
  private readonly ctx: CanvasRenderingContext2D;
  private prev = new Map<number, { x: number; y: number }>();
  private moving = new Set<number>();
  private ground: Canvas | null = null;
  private groundSim: Simulation | null = null;
  private groundVersion = -1;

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
      if (p && (p.x !== e.props.x || p.y !== e.props.y)) this.moving.add(e.id);
    }
  }

  get resolution(): Resolution {
    return this._res;
  }

  /** 해상도를 바꿔도 화면의 타일 크기는 비슷하게 유지한다 */
  setResolution(n: Resolution): void {
    if (n === this._res) return;
    const screenTile = this._res * this.camera.zoom;
    this._res = n;
    this.camera.zoom = Math.max(1, Math.round(screenTile / n));
    this.groundSim = null;
  }

  /** 화면에서 타일 한 칸이 대략 px 픽셀이 되도록 */
  setTileScreenSize(px: number): void {
    this.camera.zoom = Math.max(1, Math.round(px / this._res));
  }

  zoomBy(dir: 1 | -1): void {
    // 해상도가 높을수록 배율 한 단계가 크게 느껴지므로, 화면 타일 크기를 약 1.25배씩 바꾼다
    const cur = this._res * this.camera.zoom;
    const target = dir > 0 ? Math.max(cur + this._res, cur * 1.25) : Math.min(cur - this._res, cur / 1.25);
    this.camera.zoom = Math.max(1, Math.min(Math.ceil(160 / this._res), Math.round(target / this._res)));
  }

  centerOn(x: number, y: number): void {
    this.camera.x = x;
    this.camera.y = y;
  }

  fitMap(sim: Simulation): void {
    const { width, height } = sim.scenario.map;
    this.camera.x = width / 2;
    this.camera.y = height / 2;
    const fit = Math.floor(Math.min(this.canvas.width / (width * this._res), this.canvas.height / (height * this._res)));
    this.camera.zoom = Math.max(1, Math.min(Math.ceil(96 / this._res), fit));
  }

  /** 화면에서 타일 한 칸의 픽셀 크기 */
  get scale(): number {
    return this._res * this.camera.zoom;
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
    // 위에 그려진 것(나중에 생긴 것) 우선, 사람이 건물보다 우선
    hits.sort((a, b) => b.id - a.id);
    return { tileX, tileY, entity: hits[0] ?? null };
  }

  private bakeGround(sim: Simulation): void {
    const { width, height } = sim.scenario.map;
    const n = this._res;
    const c = makeCanvas(width * n, height * n);
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const key = sim.tileAt(x, y);
        if (!key) continue;
        const { canvases } = this.atlas.frames(key, n);
        if (canvases.length === 1) ctx.drawImage(canvases[0]! as CanvasImageSource, x * n, y * n, n, n);
      }
    }
    this.ground = c;
    this.groundSim = sim;
    this.groundVersion = spriteVersion();
  }

  /**
   * @param alpha 다음 틱까지 진행률 (0~1). 이동을 부드럽게 보간한다.
   * @param now   애니메이션 시계 (ms)
   */
  render(sim: Simulation, alpha: number, now: number): void {
    const { ctx, canvas } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#14131b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (this.groundSim !== sim || this.groundVersion !== spriteVersion()) this.bakeGround(sim);

    const s = this.scale;
    const { width, height } = sim.scenario.map;
    const [ox, oy] = this.toScreen(0, 0);

    // 바닥: 정적 타일은 미리 구운 이미지, 애니메이션 타일(물)은 매 프레임
    if (this.ground) ctx.drawImage(this.ground as CanvasImageSource, ox, oy, width * s, height * s);
    if (sim.tiles.length) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const key = sim.tileAt(x, y);
          if (!key) continue;
          const { canvases, def } = this.atlas.frames(key, this._res);
          if (canvases.length < 2) continue;
          const fi = Math.floor(now / def.frameMs) % canvases.length;
          ctx.drawImage(canvases[fi] as CanvasImageSource, ox + x * s, oy + y * s, s, s);
        }
      }
    } else {
      // 타일 없는 맵: 바둑판 바닥
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          ctx.fillStyle = (x + y) % 2 ? '#2a2836' : '#302e3e';
          ctx.fillRect(ox + x * s, oy + y * s, s, s);
        }
      }
    }

    if (this.hoverTile) {
      const [hx, hy] = this.toScreen(this.hoverTile.x, this.hoverTile.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(1, Math.round(s / 16) - 1);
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
      const { canvases, def } = this.atlas.frames(d.key, this._res);
      if (def.shadow) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(sx + s / 2, sy + s * 0.94, s * 0.3, s * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // 사람은 움직일 때만 걷기 프레임, 건물·타일형은 자체 애니메이션
      const animated = canvases.length > 1 && (!def.shadow || this.moving.has(d.e.id));
      const fi = animated ? Math.floor((now + d.e.id * 97) / def.frameMs) % canvases.length : 0;
      ctx.drawImage(canvases[fi] as CanvasImageSource, sx, sy, s, s);

      if (d.e.id === avatarId) this.drawMarker(sx + s / 2, sy - s * 0.15, '#f2d45c', now);
      if (d.e.id === this.selectedId) this.drawBrackets(sx, sy, s);
    }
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
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src as CanvasImageSource, 0, 0, c.width, c.height);
  return c.toDataURL();
}
