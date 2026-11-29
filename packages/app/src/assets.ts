import { decodeFrame, parseAsset, type PixelAsset } from '@playforge/pixelizer';
import { characterSprite, customSprite, setCustomSprites, setSpriteOverrides } from '@playforge/render';

/** 내 에셋 보관함 (이 브라우저에만 저장) */
const LIB = 'playforge.assets';
const OVR = 'playforge.spriteOverrides';

export function loadLibrary(): PixelAsset[] {
  try {
    const raw = localStorage.getItem(LIB);
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown[];
    return list.flatMap((a) => {
      try {
        return [parseAsset(a)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export function saveLibrary(list: PixelAsset[]): boolean {
  try {
    localStorage.setItem(LIB, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** 기본 스프라이트 → 내 에셋 교체 규칙 */
export function loadOverrides(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(OVR) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

export function saveOverrides(map: Record<string, string>): void {
  try {
    localStorage.setItem(OVR, JSON.stringify(map));
  } catch {
    // 저장소를 쓸 수 없는 환경: 이번 세션에만 적용
  }
}

/** 렌더러에 에셋과 교체 규칙을 반영 */
export function applyAssets(list: PixelAsset[], overrides: Record<string, string>): void {
  setCustomSprites(
    Object.fromEntries(
      list.map((a) => [
        a.key,
        a.spec ? characterSprite(a.spec) : customSprite({
          size: a.size,
          palette: a.palette,
          frames: a.frames.map(decodeFrame),
          frameMs: a.frameMs,
          shadow: a.kind !== 'tile',
          ...(a.anims ? { anims: Object.fromEntries(Object.entries(a.anims).map(([k, fs]) => [k, fs.map(decodeFrame)])) } : {}),
        }),
      ]),
    ),
  );
  const keys = new Set(list.map((a) => a.key));
  setSpriteOverrides(Object.fromEntries(Object.entries(overrides).filter(([, v]) => keys.has(v))));
}

/** 앱 시작 시 한 번 */
export function initAssets(): void {
  applyAssets(loadLibrary(), loadOverrides());
}
