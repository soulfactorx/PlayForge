import { PALETTE } from '@playforge/render';
import { dist2, hexToRgb, rgbToHex, toLab, type Lab, type RGB } from './color.js';

/** PlayForge 기본 16색 (0번 투명 제외) */
export const PLAYFORGE_COLORS: string[] = PALETTE.slice(1) as string[];

/**
 * 미디언 컷으로 대표색 k개를 뽑고, k-평균으로 몇 번 다듬는다 (OKLab).
 * 같은 입력이면 항상 같은 결과.
 */
export function extractPalette(colors: RGB[], k: number): string[] {
  if (!colors.length) return [];
  let boxes: RGB[][] = [colors];
  while (boxes.length < k) {
    // 가장 넓게 퍼진 상자를 가장 넓은 축으로 반 자른다
    let bi = -1;
    let bestRange = -1;
    let axis = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255;
        let hi = 0;
        for (const p of box) {
          if (p[c]! < lo) lo = p[c]!;
          if (p[c]! > hi) hi = p[c]!;
        }
        if (hi - lo > bestRange) {
          bestRange = hi - lo;
          bi = i;
          axis = c;
        }
      }
    });
    if (bi < 0 || bestRange <= 0) break;
    const box = [...boxes[bi]!].sort((a, b) => a[axis]! - b[axis]!);
    const mid = Math.floor(box.length / 2);
    boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
  }
  const avg = (box: RGB[]): RGB => {
    const s = [0, 0, 0];
    for (const p of box) for (let c = 0; c < 3; c++) s[c]! += p[c]!;
    return [s[0]! / box.length, s[1]! / box.length, s[2]! / box.length];
  };
  let centers = boxes.map(avg);
  // k-평균 다듬기
  const labs = colors.map(toLab);
  for (let iter = 0; iter < 6; iter++) {
    const cl = centers.map(toLab);
    const sums = centers.map(() => [0, 0, 0, 0]);
    labs.forEach((l, i) => {
      let best = 0;
      let bd = Infinity;
      cl.forEach((c, j) => {
        const d = dist2(l, c);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      const s = sums[best]!;
      const p = colors[i]!;
      s[0]! += p[0];
      s[1]! += p[1];
      s[2]! += p[2];
      s[3]! += 1;
    });
    centers = centers.map((c, j) => {
      const s = sums[j]!;
      return s[3]! ? [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!] : c;
    });
  }
  // 거의 같은 색은 합친다
  const out: string[] = [];
  for (const c of centers) {
    const hex = rgbToHex(c);
    if (!out.some((o) => dist2(toLab(hexToRgb(o)), toLab(c)) < 0.0004)) out.push(hex);
  }
  return out;
}

/** 팔레트에서 가장 어두운 색 (외곽선용) */
export function darkest(palette: string[]): number {
  let best = 0;
  let bl = Infinity;
  palette.forEach((h, i) => {
    const l = toLab(hexToRgb(h))[0];
    if (l < bl) {
      bl = l;
      best = i;
    }
  });
  return best;
}

export function paletteLab(palette: string[]): Lab[] {
  return palette.map((h) => toLab(hexToRgb(h)));
}
