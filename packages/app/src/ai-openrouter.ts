/**
 * OpenRouter 이미지 생성 API로 '캐릭터 4방향 그림'(앞·왼쪽·뒤·오른쪽)을 그리게 한다.
 * Claude는 글만 쓰고 그림은 그리지 못하므로, 그림이 필요한 이 단계는 이미지 생성 모델을 쓴다.
 * 키는 이 브라우저에만 두고 openrouter.ai로만 보낸다.
 */
import type { RGBAImage } from '@playforge/pixelizer';
import { toBlob } from './ai-features';
import { recordUsage } from './usage';

const BASE = 'https://openrouter.ai/api/v1';
const KEY = 'playforge.openrouterKey';
const MODEL_KEY = 'playforge.openrouterModel';

export interface ImageModel {
  id: string;
  name: string;
  /** 모델이 받는 설정 (목록에서 받았을 때만) */
  params?: Record<string, unknown>;
}

/** 목록을 못 받아올 때 쓰는 기본 후보 (원본 그림을 참고로 받는 모델) */
export const FALLBACK_IMAGE_MODELS: ImageModel[] = [
  { id: 'google/gemini-2.5-flash-image', name: 'Gemini 2.5 Flash Image' },
  { id: 'google/gemini-3.1-flash-lite-image', name: 'Gemini 3.1 Flash Lite Image' },
  { id: 'meta/muse-image', name: 'Meta Muse Image' },
  { id: 'openai/gpt-image-1', name: 'GPT Image 1' },
  { id: 'bytedance-seed/seedream-4.5', name: 'Seedream 4.5' },
  { id: 'black-forest-labs/flux.2-pro', name: 'FLUX.2 Pro' },
];
export const DEFAULT_IMAGE_MODEL = 'google/gemini-2.5-flash-image';

export function loadOpenRouterKey(): { key: string; remember: boolean } {
  try {
    const remembered = localStorage.getItem(KEY);
    if (remembered) return { key: remembered, remember: true };
    return { key: sessionStorage.getItem(KEY) ?? '', remember: false };
  } catch {
    return { key: '', remember: false };
  }
}

export function saveOpenRouterKey(key: string, remember: boolean): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    if (key) (remember ? localStorage : sessionStorage).setItem(KEY, key);
  } catch {
    // 저장 못 하는 환경
  }
}

export function loadImageModel(): string {
  try {
    return localStorage.getItem(MODEL_KEY) || DEFAULT_IMAGE_MODEL;
  } catch {
    return DEFAULT_IMAGE_MODEL;
  }
}

export function saveImageModel(id: string): void {
  try {
    localStorage.setItem(MODEL_KEY, id);
  } catch {
    // 무시
  }
}

export class ImageGenError extends Error {}

/** 원본 그림을 참고로 받을 수 있는 이미지 모델 목록 */
export async function listImageModels(fetchImpl: typeof fetch = fetch): Promise<ImageModel[]> {
  const res = await fetchImpl(`${BASE}/images/models`);
  if (!res.ok) throw new ImageGenError(`모델 목록을 받지 못했습니다 (${res.status}).`);
  const body = (await res.json()) as { data?: unknown };
  const list = Array.isArray(body.data) ? body.data : Array.isArray(body) ? (body as unknown[]) : [];
  const out: ImageModel[] = [];
  for (const m of list as Record<string, unknown>[]) {
    if (typeof m?.id !== 'string') continue;
    const params = m.supported_parameters;
    const takesImage = Array.isArray(params)
      ? params.includes('input_references')
      : params && typeof params === 'object' ? 'input_references' in params : true;
    const arch = m.architecture as { input_modalities?: unknown } | undefined;
    const imageIn = !Array.isArray(arch?.input_modalities) || arch!.input_modalities.includes('image');
    if (takesImage && imageIn) {
      out.push({
        id: m.id, name: typeof m.name === 'string' ? m.name : m.id,
        ...(params && typeof params === 'object' && !Array.isArray(params) ? { params: params as Record<string, unknown> } : {}),
      });
    }
  }
  return out;
}

/** 배경색 후보: 캐릭터 색과 가장 먼 것을 고른다 (흰 옷이 흰 배경과 함께 지워지지 않게) */
export const KEY_COLORS = [
  { name: 'pure green', hex: '#00ff00', rgb: [0, 255, 0] },
  { name: 'pure magenta', hex: '#ff00ff', rgb: [255, 0, 255] },
  { name: 'pure blue', hex: '#0000ff', rgb: [0, 0, 255] },
] as const;
export type KeyColor = (typeof KEY_COLORS)[number];

/** 참고 그림의 (배경이 아닌) 색에서 가장 멀리 떨어진 배경색 */
export function pickKeyColor(img: RGBAImage): KeyColor {
  const d = img.data;
  const step = Math.max(1, Math.floor(d.length / 4 / 20000));
  let best: KeyColor = KEY_COLORS[0];
  let bestScore = -1;
  for (const k of KEY_COLORS) {
    // 이 배경색과 아주 가까운 픽셀이 얼마나 있는지 (적을수록 좋음)
    let near = 0;
    let n = 0;
    for (let p = 0; p < d.length / 4; p += step) {
      if (d[p * 4 + 3]! < 128) continue;
      n++;
      const dr = d[p * 4]! - k.rgb[0];
      const dg = d[p * 4 + 1]! - k.rgb[1];
      const db = d[p * 4 + 2]! - k.rgb[2];
      if (dr * dr + dg * dg + db * db < 120 * 120) near++;
    }
    const score = n ? 1 - near / n : 1;
    if (score > bestScore + 0.001) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

export function turnaroundPrompt(bg: KeyColor = KEY_COLORS[0]): string {
  return `Character turnaround sheet of the exact same character shown in the reference image.
Draw the character four times in a single horizontal row, left to right:
1) front view facing the viewer, 2) side view facing left (profile, nose pointing to the left edge), 3) back view, 4) side view facing right.
Full body, standing straight, arms relaxed and slightly away from the body, all four at the same scale with feet on the same baseline.
Keep the same outfit, colors, hairstyle, accessories, wings or tail as the reference.
Background: one solid flat ${bg.name} (${bg.hex}) color filling the entire image, like a chroma key screen. No gradient, no floor, no shadows, no text, no labels.
Leave clear empty background between the four figures so they do not touch or overlap.
Clean illustration with bold dark outlines and flat colors.`;
}

/** 예전 이름 (테스트·문서용) */
export const TURNAROUND_PROMPT = turnaroundPrompt();

export interface Turnaround {
  /** 생성된 4방향 시트 */
  image: RGBAImage;
  /** 화면에 보여 줄 주소 */
  url: string;
  cost: number;
  model: string;
}

async function dataUrl(img: RGBAImage): Promise<string> {
  const blob = await toBlob(img);
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(bin)}`;
}

/** 원본 그림 → 4방향 그림 요청 본문 */
export function turnaroundBody(
  model: string, reference: string, bg: KeyColor = KEY_COLORS[0], params?: Record<string, unknown>,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    prompt: turnaroundPrompt(bg),
    input_references: [{ type: 'image_url', image_url: { url: reference } }],
    n: 1,
  };
  // 모델이 받는 설정만 보낸다 (목록을 모르면 가로 비율만)
  const enumOf = (k: string) => (params?.[k] as { values?: unknown } | undefined)?.values;
  const ratios = enumOf('aspect_ratio');
  if (!params || !Array.isArray(ratios)) body.aspect_ratio = '16:9';
  else {
    const r = ['16:9', '2:1', '21:9', '3:2'].find((x) => ratios.includes(x));
    if (r) body.aspect_ratio = r;
  }
  const formats = enumOf('output_format');
  if (Array.isArray(formats) && formats.includes('png')) body.output_format = 'png';
  return body;
}

function describeStatus(status: number, detail: string): string {
  if (status === 401) return 'OpenRouter 키가 올바르지 않습니다. openrouter.ai의 Keys에서 확인해 주세요.';
  if (status === 402) return 'OpenRouter 크레딧이 부족하거나 키의 사용 한도를 넘었습니다.';
  if (status === 403) return '이 키로는 이 요청을 할 수 없습니다 (키 한도나 모델 제한).';
  if (status === 429) return '요청이 많아 잠시 막혔습니다. 조금 뒤에 다시 시도해 주세요.';
  if (status === 502 || status === 503) return '이미지 모델이 그림을 만들지 못했습니다 (비용은 청구되지 않습니다). 다시 시도하거나 다른 모델을 골라 주세요.';
  return `OpenRouter 오류 (${status})${detail ? `: ${detail}` : ''}`;
}

/** 이미지 모델에게 4방향 그림을 그리게 한다 */
export async function generateTurnaround(
  apiKey: string, model: string, reference: string, signal: AbortSignal, fetchImpl: typeof fetch = fetch,
  bg: KeyColor = KEY_COLORS[0], params?: Record<string, unknown>,
): Promise<{ data: string; mediaType: string; cost: number; model: string }> {
  let res: Response;
  try {
    res = await fetchImpl(`${BASE}/images`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'PlayForge',
      },
      body: JSON.stringify(turnaroundBody(model, reference, bg, params)),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw new ImageGenError('그리기를 멈췄습니다.');
    throw new ImageGenError(
      `OpenRouter에 연결하지 못했습니다 (${e instanceof Error ? e.message : String(e)}). claude.ai에 올린 페이지에서는 외부 호출이 막혀 있어, GitHub Pages 주소나 로컬 실행에서 써야 합니다.`,
    );
  }
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // 아래에서 처리
  }
  if (!res.ok) {
    const err = body.error as { message?: string } | undefined;
    throw new ImageGenError(describeStatus(res.status, err?.message ?? text.slice(0, 200)));
  }
  const usage = (body.usage ?? {}) as { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  const cost = Number(usage.cost) || 0;
  recordUsage({
    provider: 'openrouter', model, task: '4방향 그림',
    input: usage.prompt_tokens ?? 0, output: usage.completion_tokens ?? 0, cost,
  });
  const first = (Array.isArray(body.data) ? body.data[0] : undefined) as { b64_json?: string; url?: string; media_type?: string } | undefined;
  if (first?.b64_json) return { data: `data:${first.media_type ?? 'image/png'};base64,${first.b64_json}`, mediaType: first.media_type ?? 'image/png', cost, model };
  if (first?.url) return { data: first.url, mediaType: first.media_type ?? 'image/png', cost, model };
  throw new ImageGenError('그림이 오지 않았습니다. 다시 시도하거나 다른 모델을 골라 주세요.');
}

/** 그림 주소 → RGBA (긴 변 maxSide로 줄임) */
export async function urlToImage(url: string, maxSide = 1024): Promise<RGBAImage> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  await img.decode();
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { width: d.width, height: d.height, data: d.data };
}

export async function makeTurnaround(
  apiKey: string, model: string, source: RGBAImage, signal: AbortSignal, params?: Record<string, unknown>,
): Promise<Turnaround> {
  const r = await generateTurnaround(apiKey, model, await dataUrl(source), signal, fetch, pickKeyColor(source), params);
  let image: RGBAImage;
  try {
    image = await urlToImage(r.data, 1600);
  } catch {
    throw new ImageGenError('받은 그림을 열지 못했습니다. 다시 시도해 주세요.');
  }
  return { image, url: r.data, cost: r.cost, model: r.model };
}
