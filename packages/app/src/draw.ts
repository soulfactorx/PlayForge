/** 팔레트 인덱스 그림 → ImageData가 담긴 캔버스 (투명은 투명 그대로) */
export function pixelsToCanvas(pixels: Uint8Array, w: number, h: number, palette: readonly (string | null)[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const rgb = palette.map((p) => (p ? [parseInt(p.slice(1, 3), 16), parseInt(p.slice(3, 5), 16), parseInt(p.slice(5, 7), 16)] : null));
  for (let i = 0; i < w * h; i++) {
    const c3 = rgb[pixels[i]!];
    if (!c3) continue;
    img.data[i * 4] = c3[0]!;
    img.data[i * 4 + 1] = c3[1]!;
    img.data[i * 4 + 2] = c3[2]!;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * 팔레트 인덱스 그림을 칸 크기 cell로 그린다. 투명 칸은 비워 두어
 * 캔버스의 CSS 체크무늬 배경이 보이게 한다. 큰 그림(256px 등)도 빠르게 그린다.
 */
export function drawPixels(
  ctx: CanvasRenderingContext2D, pixels: Uint8Array, w: number, h: number,
  palette: readonly (string | null)[], cell: number, grid = false,
): void {
  ctx.clearRect(0, 0, w * cell, h * cell);
  ctx.imageSmoothingEnabled = cell < 1;
  ctx.drawImage(pixelsToCanvas(pixels, w, h, palette), 0, 0, w * cell, h * cell);
  if (grid && cell >= 8) {
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < w; i++) {
      ctx.moveTo(i * cell + 0.5, 0);
      ctx.lineTo(i * cell + 0.5, h * cell);
    }
    for (let i = 1; i < h; i++) {
      ctx.moveTo(0, i * cell + 0.5);
      ctx.lineTo(w * cell, i * cell + 0.5);
    }
    ctx.stroke();
  }
}

