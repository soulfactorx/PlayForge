import {
  DOLL_ANIMS, attackAnim, buildDoll, dollFrame, encodeGif, resolveParts,
  type Channel, type DollSheet, type Recipe, type Seg, type Slot,
} from '@playforge/render';
import { useEffect, useMemo, useRef } from 'react';
import { pixelsToCanvas } from './draw';

export const SLOT_LABEL: Record<Slot, string> = {
  body: '몸체', hair: '머리카락', eyes: '눈', brows: '눈썹', nose: '코', mouth: '입', cheek: '볼', beard: '수염',
  face: '얼굴 장식', ears: '귀·뿔', hat: '모자', top: '상의', bottom: '하의', shoes: '신발', hands: '장갑',
  neck: '목', back: '등', tail: '꼬리', weapon: '무기', offhand: '보조 손',
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  skin: '피부', hair: '머리색', eye: '눈동자', p: '주색', q: '보조색', a: '포인트',
  metal: '금속', wood: '나무', gold: '금', leather: '가죽', cream: '천(흰)', lip: '입술', blush: '볼그레', ink: '검정',
  white: '흰색', mouth: '입속', pink: '분홍',
};

export const SEG_LABEL: Record<Seg, string> = {
  torso: '몸통', head: '머리', headBack: '머리 뒤 (몸 뒤에 그림)', torsoBack: '등 뒤 (망토·날개)',
  armMain: '무기 쪽 팔', armOff: '반대쪽 팔', legMain: '무기 쪽 다리', legOff: '반대쪽 다리', tail: '꼬리',
  weapon: '무기 (손 기준)', offhand: '보조 손 물건 (손 기준)',
};

export type Dir = 'down' | 'left' | 'right' | 'up';
export const DIRS: Dir[] = ['down', 'left', 'right', 'up'];
export const DIR_LABEL: Record<Dir, string> = { down: '앞', left: '왼쪽', right: '오른쪽', up: '뒤' };

export type AnimKey = keyof typeof DOLL_ANIMS | 'attack';
export const ANIM_KEYS: AnimKey[] = ['idle', 'walk', 'run', 'jump', 'sit', 'attack', 'attack_slash', 'attack_thrust', 'attack_bow', 'attack_cast', 'hurt', 'die', 'pickup', 'use', 'work', 'happy', 'sad', 'angry', 'wave', 'clap', 'bow', 'chat', 'eat', 'drink', 'surprised', 'stretch', 'sleep', 'nap'];
export const animLabel = (a: AnimKey) => (a === 'attack' ? '공격 (무기에 맞게)' : DOLL_ANIMS[a].label);

/** 조합 한 프레임 → 그림 주소 (목록 썸네일) */
const thumbCache = new Map<string, string>();
export function dollThumb(r: Recipe, dir: Dir = 'down', version = 0): string {
  const key = `${version}|${dir}|${JSON.stringify(r)}`;
  let url = thumbCache.get(key);
  if (!url) {
    const f = dollFrame(r, 'idle', dir, 0);
    url = pixelsToCanvas(f.px, 32, 32, f.palette).toDataURL();
    if (thumbCache.size > 600) thumbCache.clear();
    thumbCache.set(key, url);
  }
  return url;
}

export function DollThumb({ recipe, dir = 'down', size = 64, version = 0, title }: { recipe: Recipe; dir?: Dir; size?: number; version?: number; title?: string }) {
  return <img className="doll-thumb" src={dollThumb(recipe, dir, version)} width={size} height={size} alt={title ?? ''} title={title} />;
}

/** 실제로 만들 동작 이름 (공격 → 무기에 맞는 동작) */
export function realAnim(r: Recipe, a: AnimKey): keyof typeof DOLL_ANIMS {
  return a === 'attack' ? attackAnim(resolveParts(r).weapon) : a;
}

/** 동작 하나를 방향별로 움직여 보여준다 */
export function DollAnim({ recipe, anim, dirs = DIRS, scale = 4, version = 0, labels = true }: {
  recipe: Recipe; anim: AnimKey; dirs?: Dir[]; scale?: number; version?: number; labels?: boolean;
}) {
  const name = realAnim(recipe, anim);
  const sheet = useMemo<DollSheet>(() => buildDoll(recipe, [name]), [recipe, name, version]);
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    const frames = dirs.map((d) => (sheet.anims[`${name}_${d}`] ?? []).map((f) => pixelsToCanvas(f, 32, 32, sheet.palette)));
    let i = 0;
    let timer = 0;
    const durs = sheet.durations[name] ?? [];
    const draw = () => {
      let k = 0;
      dirs.forEach((_, di) => {
        const c = refs.current[di];
        const fs = frames[di]!;
        if (!c || !fs.length) return;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, c.width, c.height);
        // 한 번만 하는 동작은 마지막 프레임에서 잠시 멈춘 뒤 다시
        const n = fs.length;
        k = sheet.loop[name] ? i % n : Math.min(n - 1, i % (n + 3));
        ctx.drawImage(fs[k]!, 0, 0, c.width, c.height);
      });
      i++;
      // 프레임마다 다른 길이 (준비·마무리 자세는 길게)
      timer = window.setTimeout(draw, durs[k] ?? sheet.ms[name] ?? 150);
    };
    draw();
    return () => window.clearTimeout(timer);
  }, [sheet, name, dirs]);
  return (
    <div className="doll-anim">
      {dirs.map((d, i) => (
        <figure key={d}>
          <canvas
            ref={(el) => {
              refs.current[i] = el;
            }}
            width={32 * scale}
            height={32 * scale}
          />
          {labels && <figcaption>{DIR_LABEL[d]}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/**
 * 모든 동작 x 4방향을 한 장의 PNG 시트로 + Aseprite 형식 JSON (Phaser·Godot·Unity 가져오기 도구가 읽는다).
 * 줄마다 동작 하나·방향 하나, 프레임마다 길이(ms)와 동작 이름표(frameTags)를 적는다.
 */
export function exportSheet(r: Recipe, name: string): { png: string; meta: Record<string, unknown> } {
  const sheet = buildDoll(r);
  const names = Object.keys(sheet.ms).filter((n) => n !== 'action');
  const rows: { anim: string; dir: Dir; frames: Uint8Array[] }[] = [];
  for (const a of names) for (const d of DIRS) rows.push({ anim: a, dir: d, frames: sheet.anims[`${a}_${d}`] ?? [] });
  const cols = Math.max(...rows.map((x) => x.frames.length));
  const c = document.createElement('canvas');
  c.width = cols * 32;
  c.height = rows.length * 32;
  const ctx = c.getContext('2d')!;
  const frames: Record<string, unknown> = {};
  const frameTags: { name: string; from: number; to: number; direction: string; repeat?: string }[] = [];
  let index = 0;
  rows.forEach((row, y) => {
    const from = index;
    row.frames.forEach((f, x) => {
      ctx.drawImage(pixelsToCanvas(f, 32, 32, sheet.palette), x * 32, y * 32);
      frames[`${name} ${index}.png`] = {
        frame: { x: x * 32, y: y * 32, w: 32, h: 32 }, rotated: false, trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: 32, h: 32 }, sourceSize: { w: 32, h: 32 },
        duration: sheet.durations[row.anim]?.[x] ?? sheet.ms[row.anim],
      };
      index++;
    });
    frameTags.push({ name: `${row.anim}_${row.dir}`, from, to: index - 1, direction: 'forward', ...(sheet.loop[row.anim] ? {} : { repeat: '1' }) });
  });
  const meta = {
    frames,
    meta: {
      app: 'PlayForge', version: '1', image: `${name}-sheet.png`, format: 'RGBA8888',
      size: { w: c.width, h: c.height }, scale: '1', frameTags, layers: [], slices: [],
    },
  };
  return { png: c.toDataURL('image/png'), meta };
}

export function download(name: string, href: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
}

export function downloadJson(name: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  download(name, url);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** 그림들 → 움직이는 GIF 파일로 저장 */
export function downloadGif(name: string, frames: HTMLCanvasElement[], delays: number[], scale = 1): void {
  const data = frames.map((c) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height));
  const url = URL.createObjectURL(new Blob([encodeGif(data, delays, scale).slice().buffer as ArrayBuffer], { type: 'image/gif' }));
  download(name, url);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** 지금 동작을 네 방향 나란히 GIF로 (6배 확대) */
export function dollGif(r: Recipe, anim: AnimKey, name: string): void {
  const a = realAnim(r, anim);
  const sheet = buildDoll(r, [a]);
  const n = sheet.anims[`${a}_down`]!.length;
  const frames = Array.from({ length: n }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = 32 * DIRS.length;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    DIRS.forEach((d, k) => {
      const fs = sheet.anims[`${a}_${d}`]!;
      ctx.drawImage(pixelsToCanvas(fs[i % fs.length]!, 32, 32, sheet.palette), k * 32, 0);
    });
    return c;
  });
  downloadGif(`${name}-${a}.gif`, frames, sheet.durations[a]!, 6);
}
