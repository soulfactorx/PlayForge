import { describe, expect, it } from 'vitest';
import { createImage, extractCharacter, type RGBAImage } from '../src/index.js';

type C = [number, number, number];
/** 노드에서 쓰는 간단한 그리기: 흰 배경 위에 도형 */
function canvas(w: number, h: number) {
  const img = createImage(w, h);
  img.data.fill(255);
  const set = (x: number, y: number, c: C) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    img.data.set([...c, 255], (y * w + x) * 4);
  };
  return {
    img,
    ellipse(cx: number, cy: number, rx: number, ry: number, c: C) {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) set(x, y, c);
    },
    rect(x0: number, y0: number, x1: number, y1: number, c: C) {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, c);
    },
    tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: C) {
      for (let y = Math.min(ay, by, cy); y <= Math.max(ay, by, cy); y++)
        for (let x = Math.min(ax, bx, cx); x <= Math.max(ax, bx, cx); x++) {
          const s = (px: number, py: number, qx: number, qy: number) => (x - qx) * (py - qy) - (px - qx) * (y - qy);
          const d1 = s(ax, ay, bx, by), d2 = s(bx, by, cx, cy), d3 = s(cx, cy, ax, ay);
          if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) set(x, y, c);
        }
    },
  };
}

const SKIN: C = [240, 200, 160];
const PURPLE: C = [120, 70, 180];
const BROWN: C = [110, 70, 40];
const BLUE: C = [60, 160, 220];

/** 고깔모자 + 로브 + 지팡이 마법사 */
function mage(): RGBAImage {
  const c = canvas(200, 300);
  c.rect(152, 60, 158, 280, BROWN); // 지팡이
  c.ellipse(155, 52, 11, 11, BLUE); // 보석
  c.tri(100, 110, 150, 270, 50, 270, PURPLE); // 로브
  c.rect(80, 270, 95, 285, BROWN); // 신발
  c.rect(105, 270, 120, 285, BROWN);
  c.ellipse(100, 105, 36, 34, SKIN); // 얼굴
  c.ellipse(100, 72, 40, 7, [200, 200, 200]); // 흰 머리 (모자 아래)
  c.rect(62, 75, 72, 110, [230, 230, 235]); // 옆머리
  c.rect(128, 75, 138, 110, [230, 230, 235]);
  c.tri(100, 5, 135, 68, 65, 68, PURPLE); // 고깔
  c.ellipse(100, 68, 50, 7, PURPLE); // 챙
  c.rect(85, 100, 92, 112, [30, 30, 40]); // 눈
  c.rect(108, 100, 115, 112, [30, 30, 40]);
  return c.img;
}

/** 평상복 + 날개 */
function angel(): RGBAImage {
  const c = canvas(260, 300);
  c.ellipse(55, 120, 50, 45, [225, 228, 245]); // 왼쪽 날개 (흰 배경과 구분되는 푸른 흰색)
  c.ellipse(205, 120, 50, 45, [225, 228, 245]);
  c.rect(100, 140, 160, 220, [60, 110, 200]); // 옷
  c.rect(105, 220, 125, 275, [80, 80, 100]); // 다리
  c.rect(135, 220, 155, 275, [80, 80, 100]);
  c.rect(100, 275, 128, 290, BROWN);
  c.rect(132, 275, 160, 290, BROWN);
  c.ellipse(130, 95, 40, 40, SKIN);
  c.ellipse(130, 62, 42, 16, [240, 200, 80]); // 금발
  c.rect(88, 62, 96, 110, [240, 200, 80]);
  c.rect(164, 62, 172, 110, [240, 200, 80]);
  return c.img;
}

describe('특징 추출', () => {
  it('마법사: 고깔모자, 로브, 지팡이(파란 보석), 피부색', () => {
    const f = extractCharacter(mage());
    expect(f.spec.hat).toBe('wizard');
    expect(f.spec.outfit).toBe('robe');
    expect(f.spec.item).toBe('staff');
    const blue = parseInt(f.spec.itemColor!.slice(5, 7), 16);
    expect(blue).toBeGreaterThan(150);
    const purple = f.spec.hatColor!;
    expect(parseInt(purple.slice(5, 7), 16)).toBeGreaterThan(parseInt(purple.slice(3, 5), 16));
    expect(f.spec.skin).toMatch(/^#f/);
    expect(f.notes.length).toBeGreaterThan(1);
  });

  it('천사: 날개, 평상복, 금발', () => {
    const f = extractCharacter(angel());
    expect(f.spec.wings).toBe('angel');
    expect(f.spec.outfit).toBe('tunic');
    expect(f.spec.hat).toBe('none');
    const hair = f.spec.hair!;
    expect(parseInt(hair.slice(1, 3), 16)).toBeGreaterThan(200);
  });

  it('빈 그림은 안전하게 처리', () => {
    const img = createImage(20, 20);
    img.data.fill(255);
    expect(extractCharacter(img).notes[0]).toContain('찾지 못했습니다');
  });
});
