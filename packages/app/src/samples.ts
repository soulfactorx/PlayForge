import type { RGBAImage } from '@playforge/pixelizer';

/**
 * 업로드 없이 바로 써 볼 수 있는 예시 일러스트 (캔버스로 그린 그라데이션 그림).
 * 실제 일러스트처럼 부드러운 명암과 안티에일리어싱이 있어 변환 결과를 확인하기 좋다.
 */
export const SAMPLES = [
  { id: 'mage', label: '예시: 마법사', kind: 'character' as const },
  { id: 'angel', label: '예시: 천사', kind: 'character' as const },
  { id: 'potion', label: '예시: 물약', kind: 'item' as const },
  { id: 'meadow', label: '예시: 숲속 배경', kind: 'tile' as const },
];

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function radial(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer: string) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}

function mage(): HTMLCanvasElement {
  const [c, ctx] = canvas(320, 400);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 320, 400);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#2a2233';
  // 지팡이
  ctx.fillStyle = '#7a4e2d';
  ctx.fillRect(238, 120, 14, 250);
  ctx.strokeRect(238, 120, 14, 250);
  ctx.beginPath();
  ctx.arc(245, 110, 26, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, 245, 110, 26, '#bff3ff', '#2fa0d8');
  ctx.fill();
  ctx.stroke();
  // 다리·신발
  ctx.fillStyle = '#3a3150';
  ctx.fillRect(122, 300, 30, 70);
  ctx.fillRect(168, 300, 30, 70);
  ctx.fillStyle = '#5b3a24';
  ctx.fillRect(116, 360, 40, 22);
  ctx.fillRect(164, 360, 40, 22);
  // 로브
  ctx.beginPath();
  ctx.moveTo(160, 170);
  ctx.lineTo(232, 320);
  ctx.lineTo(88, 320);
  ctx.closePath();
  const robe = ctx.createLinearGradient(88, 0, 232, 0);
  robe.addColorStop(0, '#8e5cd6');
  robe.addColorStop(1, '#4b2a86');
  ctx.fillStyle = robe;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f3c84b';
  ctx.fillRect(110, 270, 100, 12);
  // 얼굴
  ctx.beginPath();
  ctx.arc(160, 150, 56, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, 160, 150, 56, '#ffe3c8', '#e9a982');
  ctx.fill();
  ctx.stroke();
  // 머리카락
  ctx.beginPath();
  ctx.arc(160, 140, 58, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fillStyle = '#e8e0f0';
  ctx.fill();
  // 모자
  ctx.beginPath();
  ctx.moveTo(160, 10);
  ctx.lineTo(225, 110);
  ctx.lineTo(95, 110);
  ctx.closePath();
  ctx.fillStyle = radial(ctx, 160, 70, 90, '#a77ce8', '#4b2a86');
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(160, 108, 92, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#5d37a0';
  ctx.fill();
  ctx.stroke();
  // 눈·볼
  ctx.fillStyle = '#2a2233';
  ctx.fillRect(136, 150, 10, 16);
  ctx.fillRect(174, 150, 10, 16);
  ctx.fillStyle = 'rgba(240,110,110,0.55)';
  ctx.beginPath();
  ctx.arc(128, 178, 9, 0, Math.PI * 2);
  ctx.arc(192, 178, 9, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function angel(): HTMLCanvasElement {
  const [c, ctx] = canvas(360, 400);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 360, 400);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#2a2233';
  // 날개
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(180 + dir * 30, 190);
    ctx.quadraticCurveTo(180 + dir * 170, 90, 180 + dir * 165, 200);
    ctx.quadraticCurveTo(180 + dir * 140, 270, 180 + dir * 30, 250);
    ctx.closePath();
    ctx.fillStyle = radial(ctx, 180 + dir * 110, 170, 110, '#f3f4ff', '#bcc6ee');
    ctx.fill();
    ctx.stroke();
  }
  // 다리·신발
  ctx.fillStyle = '#f2d2b8';
  ctx.fillRect(152, 320, 22, 50);
  ctx.fillRect(188, 320, 22, 50);
  ctx.fillStyle = '#c8803c';
  ctx.fillRect(146, 362, 32, 20);
  ctx.fillRect(184, 362, 32, 20);
  // 드레스
  ctx.beginPath();
  ctx.moveTo(150, 200);
  ctx.lineTo(210, 200);
  ctx.lineTo(250, 330);
  ctx.lineTo(110, 330);
  ctx.closePath();
  ctx.fillStyle = radial(ctx, 180, 250, 120, '#8fc4ff', '#2f6fc0');
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2d45c';
  ctx.fillRect(140, 236, 80, 10);
  // 긴 금발
  ctx.fillStyle = '#f0c850';
  ctx.beginPath();
  ctx.ellipse(180, 150, 72, 95, 0, Math.PI, 0);
  ctx.lineTo(252, 250);
  ctx.lineTo(108, 250);
  ctx.closePath();
  ctx.fill();
  // 얼굴
  ctx.beginPath();
  ctx.arc(180, 150, 55, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, 180, 150, 55, '#ffe6cf', '#ebb48c');
  ctx.fill();
  ctx.stroke();
  // 앞머리
  ctx.fillStyle = '#f0c850';
  ctx.beginPath();
  ctx.ellipse(180, 112, 58, 28, 0, Math.PI, 0);
  ctx.fill();
  // 눈·볼
  ctx.fillStyle = '#2a4a8a';
  ctx.fillRect(152, 148, 12, 18);
  ctx.fillRect(196, 148, 12, 18);
  ctx.fillStyle = 'rgba(240,110,130,0.5)';
  ctx.beginPath();
  ctx.arc(145, 178, 9, 0, Math.PI * 2);
  ctx.arc(215, 178, 9, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function potion(): HTMLCanvasElement {
  const [c, ctx] = canvas(300, 300);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 300, 300);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#2a2233';
  ctx.fillStyle = '#9a6a3c';
  ctx.fillRect(126, 40, 48, 36);
  ctx.strokeRect(126, 40, 48, 36);
  ctx.fillStyle = '#d8eef5';
  ctx.fillRect(132, 76, 36, 44);
  ctx.strokeRect(132, 76, 36, 44);
  ctx.beginPath();
  ctx.arc(150, 185, 85, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, 150, 185, 85, '#ff8a8a', '#a3162e');
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(118, 150, 16, 26, -0.5, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function meadow(): HTMLCanvasElement {
  const [c, ctx] = canvas(640, 400);
  const g = ctx.createLinearGradient(0, 0, 640, 400);
  g.addColorStop(0, '#7cc45a');
  g.addColorStop(1, '#4f9a45');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 400);
  // 흙길
  ctx.strokeStyle = '#c69a62';
  ctx.lineWidth = 64;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, 300);
  ctx.bezierCurveTo(180, 300, 250, 120, 660, 140);
  ctx.stroke();
  // 연못
  ctx.beginPath();
  ctx.ellipse(470, 300, 120, 70, 0, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, 470, 300, 120, '#9fdcff', '#2f6fc0');
  ctx.fill();
  // 나무
  for (const [x, y] of [[90, 80], [180, 60], [60, 180], [560, 60], [330, 330]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, Math.PI * 2);
    ctx.fillStyle = radial(ctx, x, y, 46, '#5fbf5a', '#1f5a2c');
    ctx.fill();
  }
  return c;
}

const DRAW: Record<string, () => HTMLCanvasElement> = { mage, angel, potion, meadow };

export function sampleImage(id: string): { image: RGBAImage; url: string } {
  const c = DRAW[id]!();
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  return { image: { width: d.width, height: d.height, data: d.data }, url: c.toDataURL() };
}

/** 사용자가 올린 파일 → RGBA (긴 변 512px로 줄임) */
export async function fileToImage(file: Blob): Promise<{ image: RGBAImage; url: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    const [c, ctx] = canvas(Math.max(1, Math.round(img.naturalWidth * scale)), Math.max(1, Math.round(img.naturalHeight * scale)));
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    return { image: { width: d.width, height: d.height, data: d.data }, url: c.toDataURL() };
  } finally {
    URL.revokeObjectURL(url);
  }
}
