/**
 * 일러스트에서 캐릭터 특징을 읽어 틀 라이브러리의 특징값으로 바꾼다 (오프라인, 규칙 기반).
 *
 * 전신이 정면으로 서 있는 그림을 가정한다. 얼굴(피부색)을 기준점으로 잡고
 * 그 위·옆·아래 영역의 색과 실루엣 모양으로 머리·모자·옷·소지품·날개·꼬리를 추정한다.
 * 틀릴 수 있으므로 결과는 화면에서 고칠 수 있게 하고, 무엇을 읽었는지 notes로 알려준다.
 */
import type { CharacterSpec } from '@playforge/render';
import { bounds, removeBackground } from './background.js';
import { dist2, rgbToHex, toLab, type Lab, type RGB } from './color.js';
import type { RGBAImage } from './image.js';

export interface CharacterFeatures {
  spec: Partial<CharacterSpec>;
  /** 읽어낸 내용 (화면에 보여줄 설명) */
  notes: string[];
  /** 확신이 낮아 확인이 필요한 항목 */
  unsure: string[];
}

interface Px {
  x: number;
  y: number;
  rgb: RGB;
  lab: Lab;
}

const chroma = (l: Lab) => Math.hypot(l[1], l[2]);

/** 그림의 선(외곽선·윤곽): 아주 어둡고 색이 거의 없는 픽셀. 색 분석에서 뺀다 */
function isLine(l: Lab): boolean {
  return l[0] < 0.32 && chroma(l) < 0.05;
}

function isSkin(l: Lab): boolean {
  const [L, a, b] = l;
  return L > 0.55 && L < 0.96 && a > 0.012 && a < 0.12 && b > 0.02 && b < 0.13 && b > a * 0.45;
}

/** 비슷한 색끼리 묶어 가장 많은 묶음의 평균색과 비율 */
function dominant(pxs: Px[], exclude: Lab[] = [], tol = 0.07): { rgb: RGB; lab: Lab; share: number } | null {
  const pool = pxs.filter((p) => exclude.every((e) => dist2(p.lab, e) > tol * tol));
  if (!pool.length) return null;
  const clusters: { lab: Lab; sum: number[]; n: number }[] = [];
  for (const p of pool) {
    let c = clusters.find((k) => dist2(k.lab, p.lab) <= tol * tol);
    if (!c) {
      c = { lab: p.lab, sum: [0, 0, 0], n: 0 };
      clusters.push(c);
    }
    c.sum[0]! += p.rgb[0];
    c.sum[1]! += p.rgb[1];
    c.sum[2]! += p.rgb[2];
    c.n++;
  }
  clusters.sort((a, b) => b.n - a.n);
  const top = clusters[0]!;
  const rgb: RGB = [top.sum[0]! / top.n, top.sum[1]! / top.n, top.sum[2]! / top.n];
  return { rgb, lab: toLab(rgb), share: top.n / pxs.length };
}

const hex = (c: { rgb: RGB } | null, fallback: string) => (c ? rgbToHex(c.rgb) : fallback);

export function extractCharacter(img: RGBAImage, tolerance = 0.12): CharacterFeatures {
  const notes: string[] = [];
  const unsure: string[] = [];
  const spec: Partial<CharacterSpec> = {};
  const mask = removeBackground(img, tolerance, true);
  const box = bounds(mask, img.width, img.height);
  if (!box) return { spec, notes: ['그림에서 캐릭터를 찾지 못했습니다'], unsure };

  // 처리량을 줄이려고 최대 ~160칸 격자로 표본 추출
  const step = Math.max(1, Math.floor(Math.max(box.w, box.h) / 160));
  const pxs: Px[] = [];
  for (let y = box.y; y < box.y + box.h; y += step) {
    for (let x = box.x; x < box.x + box.w; x += step) {
      const p = y * img.width + x;
      if (!mask[p]) continue;
      const rgb: RGB = [img.data[p * 4]!, img.data[p * 4 + 1]!, img.data[p * 4 + 2]!];
      pxs.push({ x, y, rgb, lab: toLab(rgb) });
    }
  }
  // 색 분석용: 선을 뺀 픽셀 (실루엣·폭 계산은 전체 pxs 사용)
  const colorPx = pxs.filter((p) => !isLine(p.lab));
  const v = (y: number) => (y - box.y) / box.h;
  const rowsOf = (lo: number, hi: number) => colorPx.filter((p) => v(p.y) >= lo && v(p.y) < hi);
  const widthAt = (lo: number, hi: number) => {
    const r = rowsOf(lo, hi);
    if (!r.length) return 0;
    return (Math.max(...r.map((p) => p.x)) - Math.min(...r.map((p) => p.x)) + step) / box.w;
  };

  // 1. 얼굴: 위쪽 60%의 피부색 픽셀
  const skinPx = colorPx.filter((p) => v(p.y) < 0.6 && isSkin(p.lab));
  if (skinPx.length < 6) {
    unsure.push('얼굴(피부색)을 찾지 못해 기본 피부색과 비율을 썼습니다');
  }
  const skin = dominant(skinPx, [], 0.06);
  if (skin) spec.skin = hex(skin, '#f2c79a');
  const fx0 = skinPx.length ? Math.min(...skinPx.map((p) => p.x)) : box.x + box.w * 0.3;
  const fx1 = skinPx.length ? Math.max(...skinPx.map((p) => p.x)) : box.x + box.w * 0.7;
  const fy0 = skinPx.length ? Math.min(...skinPx.map((p) => p.y)) : box.y + box.h * 0.15;
  const fy1 = skinPx.length ? Math.max(...skinPx.map((p) => p.y)) : box.y + box.h * 0.4;
  const faceW = fx1 - fx0 + 1;
  const faceH = fy1 - fy0 + 1;
  const fcx = (fx0 + fx1) / 2;
  const skinLab = skin?.lab ?? toLab([242, 199, 154]);

  // 2. 눈: 얼굴 안 가장 어두운 색
  const facePx = pxs.filter((p) => p.x >= fx0 && p.x <= fx1 && p.y >= fy0 && p.y <= fy1 && !isSkin(p.lab));
  const dark = facePx.filter((p) => p.lab[0] < 0.5);
  // 색이 있는 어두운 픽셀(눈동자)을 선보다 우선
  const tinted = dark.filter((p) => chroma(p.lab) > 0.04);
  if (tinted.length >= 3) spec.eyes = hex(dominant(tinted, [], 0.1), '#2a2233');
  else if (dark.length) spec.eyes = hex(dominant(dark, [], 0.1), '#2a2233');

  // 3. 머리카락: 얼굴 양옆, 관자놀이 높이 (모자 챙·턱 아래 옷이 섞이지 않게)
  const sidePx = colorPx.filter(
    (p) => p.y >= fy0 + faceH * 0.1 && p.y <= fy0 + faceH * 0.6 && (p.x < fx0 || p.x > fx1) && Math.abs(p.x - fcx) < faceW * 0.72 && !isSkin(p.lab),
  );
  // 4. 머리 위 영역 (얼굴 위)
  const topPx = colorPx.filter((p) => p.y < fy0 && !isSkin(p.lab));
  const topColor = dominant(topPx, [skinLab]);
  // 머리 위 색이 얼굴 옆에도 어느 정도 있으면 그게 머리카락, 아니면 위쪽은 모자
  const sideShareOfTop = topColor && sidePx.length
    ? sidePx.filter((p) => dist2(p.lab, topColor.lab) < 0.08 * 0.08).length / sidePx.length
    : 0;
  let hair = sideShareOfTop > 0.12 ? topColor : dominant(sidePx, [skinLab]);
  const hatLikely = !!topColor && sideShareOfTop <= 0.12 && (fy0 - box.y) / faceH > 0.35;
  if (!hair && !hatLikely) hair = topColor;
  if (!hair) unsure.push('머리카락이 모자에 가려 보이지 않아 기본 머리색을 썼습니다');
  if (hair) {
    spec.hair = hex(hair, '#6b4a32');
    spec.earColor = spec.hair;
    spec.tailColor = spec.hair;
  }

  // 머리 모양: 얼굴 아래까지 내려오는 머리카락
  if (hair) {
    const below = colorPx.filter((p) => p.y > fy1 + faceH * 0.15 && v(p.y) < 0.75 && dist2(p.lab, hair!.lab) < 0.06 * 0.06);
    const farSide = colorPx.filter((p) => p.y > fy0 && p.y < fy1 + faceH * 0.5 && Math.abs(p.x - fcx) > faceW * 0.95 && dist2(p.lab, hair!.lab) < 0.06 * 0.06);
    if (farSide.length > 8 && below.length < farSide.length) {
      spec.hairStyle = 'twintails';
      notes.push('양옆으로 묶은 머리');
    } else if (below.length > 12) {
      spec.hairStyle = 'long';
      notes.push('어깨 아래로 내려오는 긴 머리');
    } else if (sidePx.filter((p) => p.y > fy0 + faceH * 0.5 && dist2(p.lab, hair!.lab) < 0.06 * 0.06).length > 6) {
      spec.hairStyle = 'bob';
      notes.push('턱까지 오는 단발');
    } else {
      spec.hairStyle = 'short';
    }
  }

  // 5. 모자
  if (hatLikely && topColor) {
    const topRows = topPx.map((p) => p.y);
    const hatTop = Math.min(...topRows);
    const hatH = (fy0 - hatTop) / faceH;
    const rowW = (y0: number, y1: number) => {
      const r = topPx.filter((p) => p.y >= y0 && p.y < y1);
      return r.length ? (Math.max(...r.map((p) => p.x)) - Math.min(...r.map((p) => p.x))) / faceW : 0;
    };
    const span = fy0 - hatTop;
    const tipW = rowW(hatTop, hatTop + span * 0.2);
    const brimW = Math.max(...[0.6, 0.7, 0.8, 0.9].map((f) => rowW(hatTop + span * f, hatTop + span * (f + 0.1))));
    const [L, a, b] = topColor.lab;
    const metal = chroma(topColor.lab) < 0.035 && L > 0.45 && L < 0.85;
    const gold = b > 0.09 && L > 0.7 && a < 0.06;
    const coversSides = colorPx.filter((p) => p.y > fy0 + faceH * 0.3 && p.y < fy1 && Math.abs(p.x - fcx) < faceW * 0.72 && (p.x < fx0 || p.x > fx1) && dist2(p.lab, topColor.lab) < 0.07 * 0.07).length > 10;
    spec.hatColor = hex(topColor, '#c8403c');
    if (metal && coversSides) spec.hat = 'helmet';
    else if (coversSides) spec.hat = 'hood';
    else if (gold && hatH < 0.6) spec.hat = 'crown';
    else if (tipW < 0.45 && hatH > 0.6) spec.hat = 'wizard';
    else if (brimW > 1.45) spec.hat = 'straw';
    else if (metal) spec.hat = 'helmet';
    else spec.hat = 'cap';
    notes.push(`모자: ${({ helmet: '투구', hood: '후드', crown: '왕관', wizard: '고깔모자', straw: '챙 넓은 모자', cap: '모자' } as Record<string, string>)[spec.hat]}`);
  } else {
    spec.hat = 'none';
    // 머리 위 두 갈래 돌기 → 고양이 귀
    const top = pxs.filter((p) => v(p.y) < 0.06);
    if (top.length > 4) {
      const xs = [...new Set(top.map((p) => Math.round((p.x - box.x) / step)))].sort((a, b) => a - b);
      let segments = 1;
      for (let i = 1; i < xs.length; i++) if (xs[i]! - xs[i - 1]! > 2) segments++;
      if (segments === 2) {
        spec.ears = 'cat';
        notes.push('머리 위 뾰족한 두 귀');
      }
    }
  }

  // 6. 몸통: 얼굴 아래 ~ 그림 70%
  const bodyTop = fy1 + faceH * 0.1;
  const torso = colorPx.filter((p) => p.y > bodyTop && v(p.y) < 0.68 && Math.abs(p.x - fcx) < faceW * 0.6 && !isSkin(p.lab));
  const outfit = dominant(torso, hair && spec.hairStyle === 'long' ? [hair.lab] : []);
  if (outfit) spec.outfitColor = hex(outfit, '#3e6ec8');
  const accent = outfit ? dominant(torso, [outfit.lab, ...(hair ? [hair.lab] : [])], 0.08) : null;
  if (accent && accent.share > 0.04) spec.accent = hex(accent, '#f2d45c');

  // 옷 종류: 아래로 넓어지면 로브/드레스, 금속빛이면 갑옷
  // 옷 폭은 옷 색 픽셀로만 잰다 (날개·소지품이 섞이지 않게)
  const widthOf = (lo: number, hi: number, lab: Lab) => {
    const r = rowsOf(lo, hi).filter((p) => dist2(p.lab, lab) < 0.08 * 0.08);
    return r.length ? (Math.max(...r.map((p) => p.x)) - Math.min(...r.map((p) => p.x)) + step) / box.w : 0;
  };
  const torsoW = outfit ? widthOf(v(bodyTop) + 0.02, v(bodyTop) + 0.1, outfit.lab) : widthAt(v(bodyTop) + 0.03, v(bodyTop) + 0.1);
  const lowW = outfit ? Math.max(widthOf(0.72, 0.8, outfit.lab), widthOf(0.78, 0.86, outfit.lab)) : widthAt(0.8, 0.86);
  const low = rowsOf(0.74, 0.86).filter((p) => Math.abs(p.x - fcx) < faceW * 0.7);
  const bottomBand = rowsOf(0.9, 0.96).filter((p) => Math.abs(p.x - fcx) < faceW * 0.7);
  const same = (c: { lab: Lab } | null, pool: Px[]) => !!c && pool.length > 0 && pool.filter((p) => dist2(p.lab, c.lab) < 0.08 * 0.08).length / pool.length > 0.35;
  if (outfit && chroma(outfit.lab) < 0.03 && outfit.lab[0] > 0.45 && outfit.lab[0] < 0.88) {
    spec.outfit = 'armor';
    notes.push('금속 갑옷');
  } else if (outfit && same(outfit, low) && lowW > torsoW * 1.3) {
    spec.outfit = same(outfit, bottomBand) ? 'robe' : 'dress';
    notes.push(spec.outfit === 'robe' ? '발목까지 오는 로브' : '퍼지는 치마 (드레스)');
  } else {
    spec.outfit = 'tunic';
  }
  if (spec.outfit !== 'robe') {
    const legs = rowsOf(0.84, 0.94).filter((p) => Math.abs(p.x - fcx) < faceW * 0.7);
    const pants = dominant(legs, outfit ? [outfit.lab] : []);
    if (pants) spec.pants = hex(pants, '#55536a');
  }
  const feet = rowsOf(0.94, 1.01);
  const shoes = dominant(feet, spec.outfit === 'robe' && outfit ? [outfit.lab] : []);
  if (shoes) spec.shoes = hex(shoes, '#6b4a32');

  // 7. 날개: 상반신 높이에서 실루엣이 얼굴보다 훨씬 넓고 양쪽 모두 튀어나옴
  const mid = rowsOf(0.25, 0.55);
  const leftOut = mid.filter((p) => p.x < fx0 - faceW * 0.45);
  const rightOut = mid.filter((p) => p.x > fx1 + faceW * 0.45);
  const thin = (pool: Px[]) => {
    if (!pool.length) return true;
    const xs = pool.map((p) => p.x);
    return (Math.max(...xs) - Math.min(...xs)) / box.w < 0.08;
  };
  if (leftOut.length > 10 && rightOut.length > 10 && !thin(leftOut) && !thin(rightOut)) {
    const wing = dominant([...leftOut, ...rightOut]);
    if (wing) {
      spec.wingColor = hex(wing, '#f4f0e8');
      const [L, , bb] = wing.lab;
      spec.wings = L > 0.85 ? 'angel' : L < 0.45 ? 'bat' : bb < -0.03 ? 'fairy' : 'dragon';
      notes.push(`날개: ${({ angel: '흰 깃털', bat: '어두운 막', fairy: '투명한 요정', dragon: '용' } as Record<string, string>)[spec.wings]}`);
    }
  }

  // 8. 소지품: 몸통 옆으로 길고 가는 세로 구조
  if (!spec.wings || spec.wings === 'none') {
    const sideCols = (sign: 1 | -1) =>
      pxs.filter((p) => (sign > 0 ? p.x > fcx + faceW * 0.75 : p.x < fcx - faceW * 0.75) && !isSkin(p.lab));
    for (const sign of [1, -1] as const) {
      const col = sideCols(sign);
      if (col.length < 6) continue;
      const xs = col.map((p) => p.x);
      const ys = col.map((p) => p.y);
      const w = (Math.max(...xs) - Math.min(...xs)) / box.w;
      const h = (Math.max(...ys) - Math.min(...ys)) / box.h;
      if (h > 0.4 && w < 0.22) {
        const topPart = col.filter((p) => p.y < Math.min(...ys) + box.h * 0.1);
        const tip = dominant(topPart);
        const pole = dominant(col);
        const tipDiff = tip && pole && dist2(tip.lab, pole.lab) > 0.1 * 0.1;
        const steel = tip && chroma(tip.lab) < 0.03 && tip.lab[0] > 0.6;
        spec.item = steel ? 'spear' : tipDiff ? 'staff' : 'staff';
        if (tip && spec.item === 'staff') spec.itemColor = hex(tip, '#86bce8');
        notes.push(spec.item === 'staff' ? '긴 지팡이 (끝 장식 색 포함)' : '긴 창');
        break;
      }
      if (h > 0.18 && w < 0.15) {
        const c = dominant(col);
        if (c && chroma(c.lab) < 0.04 && c.lab[0] > 0.6) {
          spec.item = 'sword';
          notes.push('검');
          break;
        }
      }
    }
  }

  // 9. 꼬리: 하반신 높이에서 한쪽으로 튀어나온 덩어리
  if (!spec.item || spec.item === 'none') {
    const lower = rowsOf(0.55, 0.9);
    const lw = widthAt(0.55, 0.9);
    const out = lower.filter((p) => Math.abs(p.x - fcx) > Math.max(faceW * 0.9, (lw * box.w) * 0.3));
    // 꼬리는 한쪽으로만 나온다 (치마·날개처럼 양쪽 대칭이면 꼬리가 아님)
    const leftN = out.filter((p) => p.x < fcx).length;
    const rightN = out.length - leftN;
    const oneSided = Math.max(leftN, rightN) > 3 * Math.max(1, Math.min(leftN, rightN));
    if (out.length > 8 && lw > torsoW * 1.4 && oneSided) {
      const t = dominant(out);
      const xs = out.map((p) => p.x);
      const w = (Math.max(...xs) - Math.min(...xs)) / box.w;
      if (t) {
        spec.tail = w > 0.15 ? 'fox' : 'cat';
        spec.tailColor = hex(t, spec.hair ?? '#6b4a32');
        notes.push(spec.tail === 'fox' ? '풍성한 꼬리' : '가는 꼬리');
      }
    }
  }

  if (!notes.length) notes.push('평상복 차림의 캐릭터');
  return { spec, notes, unsure };
}
