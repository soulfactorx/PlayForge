/** 도트 편집 도구의 계산 (DOM 없음). 선·사각형·원·픽셀 퍼펙트 붓은 Pixelorama의 도구 구성을 참고했다 */

export type P2 = [number, number];

/** 두 칸을 잇는 1칸 두께 선 (끝 칸 포함) */
export function linePoints([x0, y0]: P2, [x1, y1]: P2): P2[] {
  const out: P2[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    out.push([x, y]);
    if (x === x1 && y === y1) return out;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

export function rectPoints(a: P2, b: P2, filled: boolean): P2[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const out: P2[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (filled || x === x0 || x === x1 || y === y0 || y === y1) out.push([x, y]);
  return out;
}

/** 끌어 만든 사각형에 꼭 맞는 타원 */
export function ellipsePoints(a: P2, b: P2, filled: boolean): P2[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const rx = (x1 - x0 + 1) / 2;
  const ry = (y1 - y0 + 1) / 2;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const inside = (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const out: P2[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!inside(x, y)) continue;
    if (filled || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) out.push([x, y]);
  }
  return out;
}

/** 픽셀 퍼펙트: 붓 자국의 ㄱ자 모서리(두 이웃이 대각선으로 이미 닿는 칸)를 뺀다 */
export function pixelPerfect(path: P2[]): P2[] {
  const out: P2[] = [];
  for (const p of path) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    const a = out[out.length - 2];
    if (a && last && Math.abs(a[0] - p[0]) === 1 && Math.abs(a[1] - p[1]) === 1 && (last[0] === a[0] || last[1] === a[1]) && (last[0] === p[0] || last[1] === p[1])) out.pop();
    out.push(p);
  }
  return out;
}

/** 밝게(+1)·어둡게(−1): 값 = 1 + 채널 * 5 + 명암. 자동(0)은 기본(3)에서 시작 */
export function shadeCode(v: number, dir: 1 | -1): number {
  if (!v) return 0;
  const tone = (v - 1) % 5;
  return v - tone + Math.min(4, Math.max(1, (tone || 3) + dir));
}
