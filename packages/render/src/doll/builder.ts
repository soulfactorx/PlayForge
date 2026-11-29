/**
 * 파츠를 도형으로 그려 도트 레이어로 굳힌다 (기본 라이브러리 작성용).
 * 결과는 일반 도트 레이어라 편집기에서 그대로 고칠 수 있다.
 */
import { C32, CHAND, type Canvas, type Mask } from './shapes.js';
import { code, type Channel, type Layer, type Part, type Seg, type Slot, type Tone, type View, type WeaponKind } from './types.js';

/** volume: 왼쪽 위 밝게·오른쪽 아래 그늘, soft: 아래·오른쪽만 그늘, flat: 한 색, dark/shade/light: 그 단계로 */
export type Shade = 'volume' | 'soft' | 'flat' | 'far' | 'dark' | 'shade' | 'light' | 'auto';

const HAND_SEGS: Seg[] = ['weapon', 'offhand'];
export const canvasOf = (seg: Seg): Canvas => (HAND_SEGS.includes(seg) ? CHAND : C32);

export class PartBuilder {
  private readonly grids = new Map<string, { view: View; seg: Seg; dz: number; px: Uint8Array }>();
  private order: string[] = [];

  constructor(
    readonly id: string,
    readonly name: string,
    readonly slot: Slot,
    readonly tags: string[],
    readonly extra: Partial<Pick<Part, 'colors' | 'weapon' | 'long' | 'hides'>> = {},
  ) {}

  fill(view: View, seg: Seg, m: Mask, ch: Channel, shade: Shade = 'volume', dz = 0): this {
    const cv = canvasOf(seg);
    const key = `${view}|${seg}|${dz}`;
    let g = this.grids.get(key);
    if (!g) {
      g = { view, seg, dz, px: new Uint8Array(cv.w * cv.h) };
      this.grids.set(key, g);
      this.order.push(key);
    }
    const W = cv.w;
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < cv.h && m[y * W + x] === 1;
    for (let y = 0; y < cv.h; y++) {
      for (let x = 0; x < W; x++) {
        if (!m[y * W + x]) continue;
        let t: Tone = 3;
        switch (shade) {
          case 'volume':
            t = !at(x + 1, y) || !at(x, y + 1) ? 2 : !at(x - 1, y) || !at(x, y - 1) ? 4 : 3;
            break;
          case 'soft':
            t = !at(x + 1, y) || !at(x, y + 1) ? 2 : 3;
            break;
          case 'far':
            t = at(x + 1, y) && at(x, y + 1) ? 2 : 1;
            break;
          case 'dark':
            t = 1;
            break;
          case 'shade':
            t = 2;
            break;
          case 'light':
            t = 4;
            break;
          case 'auto':
            t = 0;
            break;
          default:
            t = 3;
        }
        g.px[y * W + x] = code(ch, t);
      }
    }
    return this;
  }

  /** 세 방향에 같은 일을 */
  each(fn: (v: View, b: this) => void): this {
    for (const v of ['down', 'up', 'side'] as View[]) fn(v, this);
    return this;
  }

  build(): Part {
    const layers: Layer[] = [];
    for (const key of this.order) {
      const g = this.grids.get(key)!;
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
      layers.push({ view: g.view, seg: g.seg, dz: g.dz, x: x0 - cv.ox, y: y0 - cv.oy, w, h, px });
    }
    return { id: this.id, name: this.name, slot: this.slot, tags: this.tags, layers, ...this.extra };
  }
}

export const part = (
  id: string, name: string, slot: Slot, tags: string[], extra?: Partial<Pick<Part, 'colors' | 'weapon' | 'long' | 'hides'>>,
) => new PartBuilder(id, name, slot, tags, extra);

export type { WeaponKind };
