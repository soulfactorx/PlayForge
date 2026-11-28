import type { PixelImage } from './pixelize.js';

/**
 * 절차적 애니메이션 A단계: 걷기용 '통통' 프레임.
 * 발(그림 높이의 아래 20%)은 그대로 두고 몸통을 살짝 내려 눌린 듯 보이게 한다.
 */
export function bobFrame(img: PixelImage): Uint8Array {
  const { width: w, height: h, pixels } = img;
  let top = 0;
  while (top < h && !pixels.subarray(top * w, top * w + w).some(Boolean)) top++;
  if (top >= h) return new Uint8Array(pixels);
  const feet = h - Math.max(1, Math.round((h - top) * 0.2));
  const shift = Math.max(1, Math.round(h / 16));
  const out = new Uint8Array(pixels);
  out.fill(0, 0, feet * w); // 몸통 영역을 비우고
  for (let y = 0; y < feet; y++) {
    const ny = y + shift;
    if (ny >= h) continue;
    for (let x = 0; x < w; x++) {
      const v = pixels[y * w + x]!;
      // 발 영역으로 내려온 몸통은 발 위에 겹쳐 그린다
      if (ny < feet || v) out[ny * w + x] = v || out[ny * w + x]!;
    }
  }
  return out;
}

/** 에셋 종류에 맞는 프레임 목록: 캐릭터는 [기본, 통통], 나머지는 [기본] */
export function framesFor(kind: string, img: PixelImage): Uint8Array[] {
  return kind === 'character' ? [img.pixels, bobFrame(img)] : [img.pixels];
}
