import { ANIMS, DIRECTIONS, type AnimName } from '@playforge/render';
import { useEffect, useRef } from 'react';
import { pixelsToCanvas } from './PixelEditor';

const DIR_LABEL = { down: '앞', left: '왼쪽', right: '오른쪽', up: '뒤' } as const;

/** 4방향을 같은 동작으로 동시에 움직여 보여준다 */
export function AnimSheet({ anims, palette, size, anim }: {
  anims: Record<string, Uint8Array[]>;
  palette: readonly (string | null)[];
  size: number;
  anim: AnimName;
}) {
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    let i = 0;
    const frames = DIRECTIONS.map((d) => (anims[`${anim}_${d}`] ?? []).map((f) => pixelsToCanvas(f, size, size, palette)));
    const draw = () => {
      DIRECTIONS.forEach((_, di) => {
        const c = refs.current[di];
        const fs = frames[di]!;
        if (!c || !fs.length) return;
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(fs[i % fs.length]!, 0, 0);
      });
      i++;
    };
    draw();
    const id = window.setInterval(draw, ANIMS[anim].ms);
    return () => window.clearInterval(id);
  }, [anims, palette, size, anim]);
  return (
    <div className="char-preview">
      {DIRECTIONS.map((d, i) => (
        <figure key={d}>
          <canvas
            ref={(el) => {
              refs.current[i] = el;
            }}
            width={size}
            height={size}
            style={{ imageRendering: size > 128 ? 'auto' : 'pixelated' }}
          />
          <figcaption>{DIR_LABEL[d]}</figcaption>
        </figure>
      ))}
    </div>
  );
}
