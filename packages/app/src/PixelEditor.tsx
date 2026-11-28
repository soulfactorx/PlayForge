import { useEffect, useRef } from 'react';

export type Tool = 'pen' | 'eraser' | 'picker' | 'fill';

/** 팔레트 인덱스 그림을 캔버스에 칸 크기 cell로 그린다 (투명은 체크무늬) */
export function drawPixels(
  ctx: CanvasRenderingContext2D, pixels: Uint8Array, w: number, h: number,
  palette: readonly (string | null)[], cell: number, grid = false,
): void {
  ctx.clearRect(0, 0, w * cell, h * cell);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = palette[pixels[y * w + x]!];
      ctx.fillStyle = c ?? ((x + y) % 2 ? '#2a2836' : '#33313f');
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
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

interface Props {
  pixels: Uint8Array;
  size: number;
  palette: readonly (string | null)[];
  tool: Tool;
  color: number;
  onChange: (next: Uint8Array) => void;
  onPick: (color: number) => void;
  /** 한 번의 붓질이 시작될 때 (되돌리기용) */
  onStroke: () => void;
}

/** 도트 편집기: 펜·지우개·스포이드·채우기 */
export function PixelEditor({ pixels, size, palette, tool, color, onChange, onPick, onStroke }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cell = Math.max(4, Math.floor(384 / size));
  const drawing = useRef(false);
  const current = useRef(pixels);
  current.current = pixels;

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    drawPixels(ctx, pixels, size, size, palette, cell, true);
  }, [pixels, size, palette, cell]);

  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * size);
    const y = Math.floor(((e.clientY - r.top) / r.height) * size);
    return x >= 0 && y >= 0 && x < size && y < size ? y * size + x : -1;
  };

  const apply = (i: number) => {
    if (i < 0) return;
    const px = current.current;
    if (tool === 'picker') {
      onPick(px[i]!);
      return;
    }
    const v = tool === 'eraser' ? 0 : color;
    if (tool === 'fill') {
      const from = px[i]!;
      if (from === v) return;
      const next = new Uint8Array(px);
      const stack = [i];
      while (stack.length) {
        const p = stack.pop()!;
        if (next[p] !== from) continue;
        next[p] = v;
        const x = p % size;
        if (x > 0) stack.push(p - 1);
        if (x < size - 1) stack.push(p + 1);
        if (p >= size) stack.push(p - size);
        if (p < size * (size - 1)) stack.push(p + size);
      }
      onChange(next);
      return;
    }
    if (px[i] === v) return;
    const next = new Uint8Array(px);
    next[i] = v;
    current.current = next;
    onChange(next);
  };

  return (
    <canvas
      ref={ref}
      className="pixel-editor"
      width={size * cell}
      height={size * cell}
      onPointerDown={(e) => {
        e.preventDefault();
        ref.current!.setPointerCapture(e.pointerId);
        onStroke();
        drawing.current = tool === 'pen' || tool === 'eraser';
        apply(at(e));
      }}
      onPointerMove={(e) => {
        if (drawing.current) apply(at(e));
      }}
      onPointerUp={() => {
        drawing.current = false;
      }}
      onPointerCancel={() => {
        drawing.current = false;
      }}
    />
  );
}

/** 프레임 애니메이션 미리보기 */
export function AnimPreview({ frames, size, palette, ms = 260 }: {
  frames: Uint8Array[]; size: number; palette: readonly (string | null)[]; ms?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cell = Math.max(2, Math.floor(96 / size));
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    let i = 0;
    const draw = () => drawPixels(ctx, frames[i % frames.length]!, size, size, palette, cell);
    draw();
    if (frames.length < 2) return;
    const id = window.setInterval(() => {
      i++;
      draw();
    }, ms);
    return () => window.clearInterval(id);
  }, [frames, size, palette, cell, ms]);
  return <canvas ref={ref} className="anim-preview" width={size * cell} height={size * cell} />;
}
