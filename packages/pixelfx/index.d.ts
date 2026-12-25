/** pixelfx (MIT) 중 PlayForge가 쓰는 부분의 타입 */
export interface FxFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
}
export interface FxMeta {
  name: string;
  desc?: string;
  tags?: string[];
  size?: [number, number];
  origin?: [number, number];
  duration?: number;
  loop?: boolean;
  fps?: number;
  bg?: string;
  actor?: number;
  options?: Record<string, unknown> & { palette?: string[]; seed?: number };
}
export interface FxModule {
  meta: FxMeta;
  act?: unknown;
  draw?: unknown;
}
export interface FxActor {
  mask: { w: number; h: number; data: Uint8Array };
  pixels: Uint32Array;
  x: number;
  y: number;
  w: number;
  h: number;
  k: number;
  head: [number, number];
  chest: [number, number];
  eyes?: [number, number][];
}
export interface FxInstance {
  meta: FxMeta;
  options: Record<string, unknown>;
  readonly t: number;
  update(dt: number): void;
  draw(frame: FxFrame, layer?: 'back' | 'front'): void;
  stop(): void;
  done(): boolean;
}
export interface FxAct {
  update(dt: number): void;
  draw(frame: FxFrame, opts?: { body?: boolean; target?: boolean }): void;
  done(): boolean;
  readonly shake: [number, number];
}
export function createFrame(w: number, h: number, ox?: number, oy?: number): FxFrame;
export function clearFrame(f: FxFrame): FxFrame;
export function createFx(mod: FxModule, o?: Record<string, unknown>): FxInstance;
export function createAct(mod: FxModule, o?: Record<string, unknown>): FxAct;
export function composite(f: FxFrame, out: Uint8ClampedArray | Uint8Array, bg?: number | Uint32Array | null, lightK?: number): Uint8ClampedArray | Uint8Array;
export function stockActor(k?: number): FxActor;
export function actorAlphaOf(mod: FxModule, t: number, o: Record<string, unknown>): number;
export function hex(h: string | number): number;
