/**
 * pixelfx(MIT) 효과를 게임 화면과 공방에서 쓰기.
 *
 * - 효과 라이브러리(244종)는 처음 쓸 때 한 번 불러온다 (첫 화면을 가볍게).
 * - 효과의 도트 크기는 캐릭터 도트(타일 1칸 = 32도트)와 같게 맞춘다 → 도트 크기가 섞이지 않는다.
 * - 게임 팔레트가 정해져 있으면 효과의 색도 마지막에 팔레트 색으로 맞춘다.
 * - 캐릭터에 입히는 효과(빙결·중독 등)는 기본 마네킹 대신 그 캐릭터의 실제 그림을 쓴다.
 */
import {
  clearFrame, composite, createFrame, createFx, hex,
  type FxActor, type FxFrame, type FxInstance, type FxModule,
} from 'pixelfx';
import { hexToRgb, rgbToHex } from './color.js';
import { gamePalette, paletteVersion, snapColor } from './palettes.js';
import { getSprite } from './sprites.js';
import { loadPvfxIndex, loadPvfxSheet } from './pvfx.js';

export type { FxModule, FxInstance, FxFrame, FxActor };

let lib: Record<string, FxModule> | null = null;
let loading: Promise<Record<string, FxModule>> | null = null;

/** 효과 라이브러리 불러오기 (한 번만) */
export function loadVfx(): Promise<Record<string, FxModule>> {
  if (lib) return Promise.resolve(lib);
  loading ??= Promise.all([import('pixelfx/all'), loadPvfxIndex()]).then(([m, sheets]) => (lib = { ...m.effects, ...sheets }));
  return loading;
}

/** 불러온 효과 (아직이면 null) */
export function vfxLibrary(): Record<string, FxModule> | null {
  return lib;
}

export { createFx, createFrame, clearFrame, composite };

// ─── 색: 게임 팔레트로 맞추기 ─────────────────────────────────────────

const snapCache = new Map<number, number>();
let snapVer = -1;

/** 합성된 RGBA 칸들을 게임 팔레트 색으로 (반투명은 그대로 두고 색만) */
export function snapRgba(data: Uint8ClampedArray | Uint8Array): void {
  if (!gamePalette()) return;
  if (snapVer !== paletteVersion()) {
    snapCache.clear();
    snapVer = paletteVersion();
  }
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const key = (data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!;
    let v = snapCache.get(key);
    if (v === undefined) {
      const [r, g, b] = hexToRgb(snapColor(rgbToHex([data[i]!, data[i + 1]!, data[i + 2]!])));
      v = (r << 16) | (g << 8) | b;
      snapCache.set(key, v);
    }
    data[i] = (v >> 16) & 255;
    data[i + 1] = (v >> 8) & 255;
    data[i + 2] = v & 255;
  }
}

/** 효과 팔레트(어두운 → 밝은 색 목록)를 게임 팔레트에 맞춘 것 */
export function snapRamp(ramp: string[]): string[] {
  return gamePalette() ? ramp.map((c) => snapColor(c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c)) : ramp;
}

// ─── 캐릭터 → 효과용 배우 (빙결·중독 등이 그 캐릭터 모양을 따르게) ────

const actorCache = new Map<string, FxActor>();

/** 스프라이트의 대기 첫 프레임(32도트)으로 배우를 만든다. 발 = (0, 0) */
export function actorFromSprite(key: string): FxActor | undefined {
  const ck = `${key}@${paletteVersion()}`;
  const hit = actorCache.get(ck);
  if (hit) return hit;
  const def = getSprite(key);
  if (!def.buildAnims && !def.shadow) return undefined;
  const frame = (def.buildAnims?.(32)['idle_down'] ?? def.build(32))[0];
  const pal = def.palette;
  if (!frame || !pal) return undefined;
  const S = Math.round(Math.sqrt(frame.length));
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let i = 0; i < frame.length; i++) if (frame[i]) {
    const x = i % S;
    const y = Math.floor(i / S);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return undefined;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const mask = new Uint8Array(w * h);
  const pixels = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = frame[(y0 + y) * S + x0 + x]!;
    if (!v || !pal[v]) continue;
    mask[y * w + x] = 1;
    pixels[y * w + x] = hex(snapColor(pal[v]!));
  }
  // 발이 (0, 0): 그림 가운데 아래
  const ax = -Math.floor(S / 2) + x0;
  const ay = -(y1 + 1) + y0;
  const actor: FxActor = {
    mask: { w, h, data: mask }, pixels, x: ax, y: ay, w, h, k: 2,
    head: [0, ay], chest: [0, ay + Math.round(h * 0.55)],
  };
  actorCache.set(ck, actor);
  return actor;
}

// ─── 게임 화면의 효과 층 ───────────────────────────────────────────────

interface Live {
  fx: FxInstance;
  /** 타일 좌표 (발 위치) */
  tx: number;
  ty: number;
  entity?: number;
  /** 반복 효과는 이 시간이 지나면 끝낸다 */
  stopAt: number;
}

/** 렌더러가 엔티티 위치·캐릭터를 알려 줄 때 쓰는 함수 */
export interface VfxHost {
  /** 엔티티의 지금 그려진 타일 위치 (없으면 사라진 것) */
  entityPos(id: number): [number, number] | undefined;
  entitySprite(id: number): string | undefined;
}

export class VfxLayer {
  private live: Live[] = [];
  private frame: FxFrame | null = null;
  private image: ImageData | null = null;
  private canvas: HTMLCanvasElement | OffscreenCanvas | null = null;
  private last = -1;
  private seed = 1;

  get active(): number {
    return this.live.length;
  }

  /** 효과 시작. (tx, ty) = 타일 좌표의 발 위치 (타일 아래 가운데) */
  spawn(id: string, tx: number, ty: number, host: VfxHost, entity?: number): boolean {
    const mod = lib?.[id];
    if (!mod) {
      void loadVfx();
      return false;
    }
    if (id.startsWith('pvfx/')) void loadPvfxSheet(id.split('/')[1]!);
    const meta = mod.meta ?? {};
    const sprite = entity !== undefined ? host.entitySprite(entity) : undefined;
    const actor = meta.actor && sprite ? actorFromSprite(sprite) : undefined;
    const palette = meta.options?.palette ? snapRamp(meta.options.palette) : undefined;
    const fx = createFx(mod, { seed: this.seed++, ...(palette ? { palette } : {}), ...(actor ? { actor } : {}) });
    const D = meta.duration ?? 1;
    this.live.push({ fx, tx, ty, entity, stopAt: meta.loop ? Math.max(2.5, D * 2) : Infinity });
    if (this.live.length > 24) this.live.shift();
    return true;
  }

  /**
   * 효과를 그린다. toScreen: 타일 좌표 → 화면 픽셀. px: 효과 도트 하나의 화면 픽셀 크기.
   */
  render(ctx: CanvasRenderingContext2D, width: number, height: number, now: number, px: number,
    toScreen: (tx: number, ty: number) => [number, number], host: VfxHost): void {
    const dt = this.last < 0 ? 0 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.live.length) return;
    const scale = Math.max(1, Math.round(px));
    const W = Math.ceil(width / scale);
    const H = Math.ceil(height / scale);
    if (!this.frame || this.frame.w !== W || this.frame.h !== H) {
      this.frame = createFrame(W, H);
      this.image = new ImageData(W, H);
      this.canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
    }
    const frame = clearFrame(this.frame);
    this.live = this.live.filter((l) => {
      if (l.entity !== undefined) {
        const p = host.entityPos(l.entity);
        if (p) [l.tx, l.ty] = p;
      }
      l.fx.update(dt);
      if (l.fx.t >= l.stopAt) l.fx.stop();
      if (l.fx.done()) return false;
      const [sx, sy] = toScreen(l.tx + 0.5, l.ty + 1);
      l.fx.options.x = Math.round(sx / scale);
      l.fx.options.y = Math.round(sy / scale);
      l.fx.draw(frame);
      return true;
    });
    const img = this.image!;
    img.data.fill(0);
    composite(frame, img.data, null);
    snapRgba(img.data);
    const c = this.canvas!;
    (c.getContext('2d') as CanvasRenderingContext2D).putImageData(img, 0, 0);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c as CanvasImageSource, 0, 0, W * scale, H * scale);
    ctx.imageSmoothingEnabled = smooth;
  }
}
