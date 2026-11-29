import { describe, expect, it } from 'vitest';
import { Part, createImage, estimateKeypoints, pixelize, rigAnimations, segmentParts, type RGBAImage } from '../src/index.js';

type C = [number, number, number];
/** 정면 전신 캐릭터: 머리(피부+머리카락), 몸통, 양팔, 양다리 */
function figure(): RGBAImage {
  const W = 200;
  const H = 300;
  const img = createImage(W, H);
  img.data.fill(255);
  const rect = (x0: number, y0: number, x1: number, y1: number, c: C) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([...c, 255], (y * W + x) * 4);
  };
  const circle = (cx: number, cy: number, r: number, c: C) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) img.data.set([...c, 255], (y * W + x) * 4);
  };
  rect(75, 200, 95, 280, [60, 60, 90]); // 다리
  rect(105, 200, 125, 280, [60, 60, 90]);
  rect(70, 280, 97, 292, [100, 60, 30]);
  rect(103, 280, 130, 292, [100, 60, 30]);
  rect(70, 120, 130, 205, [200, 60, 60]); // 몸통
  rect(50, 125, 68, 195, [200, 60, 60]); // 팔
  rect(132, 125, 150, 195, [200, 60, 60]);
  circle(59, 200, 9, [240, 200, 160]); // 손
  circle(141, 200, 9, [240, 200, 160]);
  circle(100, 75, 45, [240, 200, 160]); // 얼굴
  rect(55, 28, 145, 55, [90, 60, 40]); // 머리카락
  rect(80, 70, 90, 82, [30, 30, 40]); // 눈
  rect(110, 70, 120, 82, [30, 30, 40]);
  return img;
}

describe('파츠 리깅', () => {
  const sprite = pixelize(figure(), { size: 32, kind: 'character' });

  it('관절을 그럴듯한 위치에 잡는다', () => {
    const kp = estimateKeypoints(sprite);
    expect(kp.head[1]).toBeLessThan(kp.neck[1]);
    expect(kp.neck[1]).toBeLessThan(kp.hip[1]);
    expect(kp.hip[1]).toBeLessThan(kp.footL[1]);
    expect(kp.footL[0]).toBeLessThan(kp.footR[0]);
    expect(kp.shoulderL[0]).toBeLessThan(kp.shoulderR[0]);
    expect(kp.handL[0]).toBeLessThan(kp.handR[0]);
  });

  it('부위 나누기: 위는 머리, 아래 양쪽은 다리, 옆은 팔', () => {
    const kp = estimateKeypoints(sprite);
    const L = segmentParts(sprite, kp);
    const at = (x: number, y: number) => L[Math.round(y) * 32 + Math.round(x)];
    expect(at(kp.head[0], kp.head[1])).toBe(Part.Head);
    expect(at(kp.footL[0], kp.footL[1] - 2)).toBe(Part.LegL);
    expect(at(kp.footR[0], kp.footR[1] - 2)).toBe(Part.LegR);
    const parts = new Set(L);
    for (const p of [Part.Head, Part.Torso, Part.ArmL, Part.ArmR, Part.LegL, Part.LegR]) expect(parts.has(p)).toBe(true);
  });

  it('4방향 x 3동작 프레임, 걷기는 실제로 움직이고, 뒷모습엔 얼굴이 없다', () => {
    const kp = estimateKeypoints(sprite);
    const a = rigAnimations(sprite, kp);
    expect(Object.keys(a)).toHaveLength(12);
    for (const fs of Object.values(a)) for (const f of fs) expect(f).toHaveLength(32 * 32);
    expect(new Set(a['walk_down']!.map((f) => f.join())).size).toBe(4);
    expect(new Set(a['action_down']!.map((f) => f.join())).size).toBe(3);
    // 앞모습의 눈(가장 어두운 비외곽선 색이 얼굴에)이 뒷모습엔 없어야
    const skinIdx = sprite.palette.findIndex((p) => p === sprite.palette[sprite.pixels[Math.round(kp.head[1]) * 32 + Math.round(kp.head[0])]!]);
    const count = (f: Uint8Array, c: number) => f.filter((v) => v === c).length;
    expect(count(a['idle_up']![0]!, skinIdx)).toBeLessThan(count(a['idle_down']![0]!, skinIdx));
    // 오른쪽 = 왼쪽 좌우 반전
    const l = a['walk_left']![0]!;
    const r = a['walk_right']![0]!;
    expect(r[5 * 32 + 3]).toBe(l[5 * 32 + 28]);
  });
});
