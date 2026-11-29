import {
  BEARDS, BODIES, BROWS, DEFAULT_CHARACTER, EARS, EYES, GENDERS, GLASSES, HAIR_STYLES, HATS, ITEMS, MOUTHS, NOSES,
  OUTFITS, TAILS, WINGS, type CharacterSpec,
} from '@playforge/render';
import type { RGBAImage } from '@playforge/pixelizer';
import type { SampleFn } from './claude-runtime';

/** 고를 수 있는 값이 정해진 항목 (틀 라이브러리와 같은 목록) */
const ENUMS: Record<string, Record<string, string>> = {
  gender: GENDERS, body: BODIES, hairStyle: HAIR_STYLES, eyeStyle: EYES, brows: BROWS, nose: NOSES, mouth: MOUTHS,
  beard: BEARDS, glasses: GLASSES, hat: HATS, ears: EARS, outfit: OUTFITS, item: ITEMS, wings: WINGS, tail: TAILS,
};
const COLORS: Record<string, string> = {
  skin: '피부', hair: '머리카락', eyes: '눈동자', hatColor: '모자', earColor: '동물 귀·뿔', outfitColor: '옷의 주된 색',
  accent: '옷의 장식·허리띠·안감', pants: '바지·스타킹', shoes: '신발', capeColor: '망토', itemColor: '소지품의 보석·문양·표지',
  wingColor: '날개', tailColor: '꼬리',
};
const BOOLS: Record<string, string> = { blush: '볼에 홍조가 있는지', boots: '목이 긴 부츠인지', cape: '망토를 둘렀는지' };

export interface AiResult {
  spec: Partial<CharacterSpec>;
  notes: string[];
}

export function prompt(): string {
  const enumLines = Object.entries(ENUMS)
    .map(([k, opts]) => `- ${k}: ${Object.entries(opts).map(([v, l]) => `"${v}"(${l})`).join(', ')}`)
    .join('\n');
  const colorLines = Object.entries(COLORS).map(([k, l]) => `- ${k}: ${l}`).join('\n');
  const boolLines = Object.entries(BOOLS).map(([k, l]) => `- ${k}: ${l}`).join('\n');
  return `첨부한 그림은 게임 캐릭터로 만들 일러스트입니다. 그림 속 캐릭터 한 명의 겉모습 특징을 읽어,
32픽셀 도트 캐릭터 틀에 맞는 값으로 골라 주세요. 틀은 정해진 부위를 조합하는 방식이라 가장 비슷한 것을 고르면 됩니다.

정해진 값 중에서 고르는 항목 (따옴표 안의 영문 값만 쓰기):
${enumLines}

색 항목 (그림에서 보이는 대표색을 "#rrggbb"로. 그림자·외곽선 색이 아니라 그 부위의 기본 색):
${colorLines}

참/거짓 항목:
${boolLines}

규칙:
- 그림에 없는 부위는 "none"(없음)을 고르고, 그 색 항목은 생략해도 됩니다.
- gender는 겉모습으로 판단이 어렵다면 "neutral".
- 손에 든 물건이 목록에 없으면 가장 비슷한 것을 고르세요 (총·지팡이류는 "staff", 칼류는 "sword").
- notes: 위 값으로 표현하지 못한 특징이나 판단 근거를 한국어 짧은 문장 2~5개로.

다른 말 없이 JSON 객체 하나만 답하세요. 예:
{"gender":"female","body":"normal","hairStyle":"long","hair":"#f2d45c","eyeStyle":"round","eyes":"#3e6ec8","brows":"thin","nose":"none","mouth":"smile","beard":"none","glasses":"none","hat":"none","ears":"none","outfit":"dress","outfitColor":"#86bce8","accent":"#f4f0e8","pants":"#f2d2b8","shoes":"#c8803c","boots":false,"cape":false,"item":"none","wings":"angel","wingColor":"#f4f0e8","tail":"none","skin":"#f2c79a","blush":true,"notes":["금발 긴 생머리","흰 날개"]}`;
}

/** 구조화 출력용 JSON 스키마: 고를 값은 목록으로 제한해 답이 틀 값과 정확히 맞게 */
export function featureSchema(): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [k, opts] of Object.entries(ENUMS)) properties[k] = { type: 'string', enum: Object.keys(opts) };
  for (const [k, label] of Object.entries(COLORS)) properties[k] = { type: 'string', description: `${label} (#rrggbb)` };
  for (const [k, label] of Object.entries(BOOLS)) properties[k] = { type: 'boolean', description: label };
  properties.notes = { type: 'array', items: { type: 'string' }, description: '표현하지 못한 특징·판단 근거 (한국어 짧은 문장)' };
  return {
    type: 'object',
    properties,
    required: [...Object.keys(ENUMS), ...Object.keys(COLORS), ...Object.keys(BOOLS), 'notes'],
    additionalProperties: false,
  };
}

/** AI 답을 틀 값으로: 목록에 없는 값·형식이 틀린 색은 버린다 */
export function sanitize(raw: unknown): AiResult {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const spec: Record<string, unknown> = {};
  for (const [k, opts] of Object.entries(ENUMS)) if (typeof o[k] === 'string' && o[k] as string in opts) spec[k] = o[k];
  for (const k of Object.keys(COLORS)) if (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k] as string)) spec[k] = (o[k] as string).toLowerCase();
  for (const k of Object.keys(BOOLS)) if (typeof o[k] === 'boolean') spec[k] = o[k];
  // 귀·꼬리 색이 없으면 머리색을 따른다
  if (spec.hair && !spec.earColor) spec.earColor = spec.hair;
  if (spec.hair && !spec.tailColor) spec.tailColor = spec.hair;
  const notes = Array.isArray(o.notes) ? o.notes.filter((n): n is string => typeof n === 'string').slice(0, 6) : [];
  return { spec: spec as Partial<CharacterSpec>, notes };
}

export function toBlob(img: RGBAImage): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d')!;
  const d = ctx.createImageData(img.width, img.height);
  d.data.set(img.data);
  ctx.putImageData(d, 0, 0);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지 변환 실패'))), 'image/png'));
}

/** Claude에게 그림을 보여 주고 특징을 받는다 */
export async function readWithAi(sample: SampleFn, img: RGBAImage, signal: AbortSignal): Promise<AiResult> {
  const blob = await toBlob(img);
  const raw = await sample.json(prompt(), { images: [blob], modelTier: 'default', signal });
  return sanitize(raw);
}

export { DEFAULT_CHARACTER };
