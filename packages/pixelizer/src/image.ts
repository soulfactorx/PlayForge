/** DOM 없이 다루는 RGBA 이미지 (canvas의 ImageData와 같은 모양) */
export interface RGBAImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function createImage(width: number, height: number): RGBAImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/** 처리 속도를 위해 긴 변이 max를 넘지 않게 줄인다 (영역 평균) */
export function limitSize(img: RGBAImage, max: number): RGBAImage {
  const scale = max / Math.max(img.width, img.height);
  if (scale >= 1) return img;
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const out = createImage(w, h);
  const acc = new Float64Array(w * h * 5);
  for (let y = 0; y < img.height; y++) {
    const oy = Math.min(h - 1, Math.floor((y * h) / img.height));
    for (let x = 0; x < img.width; x++) {
      const ox = Math.min(w - 1, Math.floor((x * w) / img.width));
      const i = (y * img.width + x) * 4;
      const o = (oy * w + ox) * 5;
      const a = img.data[i + 3]! / 255;
      acc[o]! += img.data[i]! * a;
      acc[o + 1]! += img.data[i + 1]! * a;
      acc[o + 2]! += img.data[i + 2]! * a;
      acc[o + 3]! += a;
      acc[o + 4]! += 1;
    }
  }
  for (let p = 0; p < w * h; p++) {
    const a = acc[p * 5 + 3]!;
    const n = acc[p * 5 + 4]!;
    if (a > 0) {
      out.data[p * 4] = acc[p * 5]! / a;
      out.data[p * 4 + 1] = acc[p * 5 + 1]! / a;
      out.data[p * 4 + 2] = acc[p * 5 + 2]! / a;
    }
    out.data[p * 4 + 3] = n ? (a / n) * 255 : 0;
  }
  return out;
}
