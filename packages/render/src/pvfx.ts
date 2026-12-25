/**
 * PVFX Foundry (CC0) 픽셀 효과 253종: 그림 시트를 pixelfx 효과와 똑같이 쓸 수 있는 모양으로 감싼다.
 * 분류마다 시트 한 장이라, 그 분류를 처음 쓸 때만 그림을 받는다. 이름은 "pvfx/분류/이름".
 */
import { hex, type FxModule } from 'pixelfx';

interface Entry {
  n: string;
  /** 한글 이름 */
  k?: string;
  t: string[];
  y: number;
  w: number;
  h: number;
  c: number;
  f: number;
  ms: number | number[];
  p: [number, number];
  loop: boolean;
}
interface Pen {
  put(x: number, y: number, c: number): void;
  cellX(x: number, y: number): number;
  cellY(x: number, y: number): number;
}

let base: string | null = null;
const sheets = new Map<string, { w: number; px: Uint32Array } | 'loading' | 'error'>();
const waiting = new Map<string, Promise<void>>();

/** 시트가 있는 주소 (앱이 정한다). 정하지 않으면 이 효과들은 쓰지 않는다 */
export function setPvfxBase(url: string | null): void {
  base = url;
}

/** 분류 시트 그림 받기 */
export function loadPvfxSheet(cat: string): Promise<void> {
  const p = waiting.get(cat);
  if (p) return p;
  if (base === null) return Promise.resolve();
  sheets.set(cat, 'loading');
  const job = (async () => {
    try {
      const img = new Image();
      img.src = `${base}${cat}.png`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      sheets.set(cat, { w: c.width, px: new Uint32Array(d.data.buffer) });
    } catch {
      sheets.set(cat, 'error');
    }
  })();
  waiting.set(cat, job);
  return job;
}

/** 그림까지 다 받은 분류인지 */
export function pvfxReady(cat: string): boolean {
  return typeof sheets.get(cat) === 'object';
}

/** 프레임 번호: 시간 t(초) */
export function frameAt(ms: number | number[], frames: number, t: number): number {
  if (typeof ms === 'number') return Math.max(0, Math.min(frames - 1, Math.floor((t * 1000) / ms + 1e-6)));
  let r = t * 1000;
  let i = 0;
  while (i < frames - 1 && r >= ms[i]!) r -= ms[i++]!;
  return i;
}

function moduleOf(cat: string, e: Entry): FxModule {
  const total = typeof e.ms === 'number' ? e.ms * e.f : e.ms.reduce((a, b) => a + b, 0);
  const pad = 2;
  return {
    meta: {
      name: e.k ?? e.n, tags: [...e.t, e.n.toLowerCase()], size: [e.w + pad * 2, e.h + pad * 2], origin: [e.p[0] + pad, e.p[1] + pad],
      duration: total / 1000, loop: e.loop, fps: Math.round((1000 * e.f) / total), options: {},
    },
    draw(p: Pen, t: number, o: { palette?: string[] }) {
      const s = sheets.get(cat);
      if (!s) void loadPvfxSheet(cat);
      if (!s || typeof s === 'string') return;
      const i = frameAt(e.ms, e.f, t);
      const x0 = (i % e.c) * e.w;
      const y0 = e.y + Math.floor(i / e.c) * e.h;
      // 색 바꾸기: 밝기 순서대로 새 색 목록에 맞춘다
      const ramp = o.palette?.length ? o.palette.map(hex) : null;
      for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) {
        let c = s.px[(y0 + y) * s.w + x0 + x]!;
        if (c >>> 24 < 128) continue;
        if (ramp) {
          const lum = ((c & 255) * 0.3 + ((c >>> 8) & 255) * 0.59 + ((c >>> 16) & 255) * 0.11) / 255;
          c = ramp[Math.min(ramp.length - 1, Math.floor(lum * ramp.length))]!;
        }
        const lx = x - e.p[0];
        const ly = y - e.p[1];
        p.put(p.cellX(lx, ly), p.cellY(lx, ly), c);
      }
    },
  } as FxModule;
}

/** 효과 목록 (그림은 아직 받지 않는다). 못 받으면 빈 목록 */
export async function loadPvfxIndex(): Promise<Record<string, FxModule>> {
  if (base === null) return {};
  try {
    const r = await fetch(`${base}index.json`);
    if (!r.ok) return {};
    const idx = (await r.json()) as Record<string, Entry>;
    return Object.fromEntries(Object.entries(idx).map(([id, e]) => [`pvfx/${id}`, moduleOf(id.split('/')[0]!, e)]));
  } catch {
    return {};
  }
}
