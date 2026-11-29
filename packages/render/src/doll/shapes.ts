/** 도형 마스크 (임의 크기 캔버스). 파츠 라이브러리를 그릴 때 쓴다. */

export type Mask = Uint8Array;
export type Pt = [number, number];

export class Canvas {
  constructor(readonly w: number, readonly h: number, readonly ox = 0, readonly oy = 0) {}

  /** (x, y)는 캔버스 좌표 + (ox, oy). 칸 중심에서 판정 */
  mask(fn: (x: number, y: number) => boolean): Mask {
    const m = new Uint8Array(this.w * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (fn(x - this.ox + 0.5, y - this.oy + 0.5)) m[y * this.w + x] = 1;
    return m;
  }

  ellipse = (cx: number, cy: number, rx: number, ry: number) => this.mask((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);

  /** 정수 칸 x0..x1, y0..y1 (양 끝 포함) */
  rect = (x0: number, y0: number, x1: number, y1: number) => this.mask((x, y) => x >= x0 && x <= x1 + 1 && y >= y0 && y <= y1 + 1);

  poly = (pts: Pt[]) =>
    this.mask((x, y) => {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i]!;
        const [xj, yj] = pts[j]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    });

  /** 꺾인 선을 굵기 w로 */
  stroke = (pts: Pt[], w: number) => {
    const r2 = (w / 2) ** 2;
    return this.mask((x, y) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i]!;
        const [bx, by] = pts[i + 1]!;
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
        if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= r2) return true;
      }
      return pts.length === 1 && (x - pts[0]![0]) ** 2 + (y - pts[0]![1]) ** 2 <= r2;
    });
  };

  /** 정수 좌표 조건 */
  where = (fn: (x: number, y: number) => boolean) => this.mask((x, y) => fn(Math.floor(x), Math.floor(y)));

  dot = (x: number, y: number) => this.where((xx, yy) => xx === x && yy === y);
  dots = (pts: Pt[]) => this.where((xx, yy) => pts.some(([x, y]) => x === xx && y === yy));

  or = (...ms: Mask[]) => {
    const out = new Uint8Array(this.w * this.h);
    for (const m of ms) for (let i = 0; i < out.length; i++) if (m[i]) out[i] = 1;
    return out;
  };
  and = (a: Mask, b: Mask) => a.map((v, i) => (v && b[i] ? 1 : 0));
  minus = (a: Mask, b: Mask) => a.map((v, i) => (v && !b[i] ? 1 : 0));
  empty = () => new Uint8Array(this.w * this.h);
}

/** 32x32 기준 자세 캔버스 */
export const C32 = new Canvas(32, 32);
/** 손에 드는 물건: 손 = (0, 0), 위쪽 −y. 40x40 */
export const CHAND = new Canvas(40, 40, 20, 24);

export const flipX = (pts: Pt[], axis = 31): Pt[] => pts.map(([x, y]) => [axis - x, y]);
