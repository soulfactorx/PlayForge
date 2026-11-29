/**
 * Claude API 키로 그림의 특징을 읽는다 (브라우저에서 직접 호출).
 * claude.ai에 올린 페이지 안에서는 외부 호출이 막혀 있어, 이 경로는
 * 로컬 실행(pnpm dev)이나 별도 호스팅에서 쓴다.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { RGBAImage } from '@playforge/pixelizer';
import { featureSchema, prompt, sanitize, toBlob, type AiResult } from './ai-features';
import { claudeCost, recordUsage } from './usage';

const KEY = 'playforge.claudeKey';
const MODEL_KEY = 'playforge.claudeModel';

/** 고를 수 있는 모델 (가격은 100만 토큰당 입력/출력, 2026-11 기준) */
export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', label: 'Opus 5.5 (기본 · 정확)', price: '$4 / $20' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5 (균형)', price: '$2 / $10' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5 (빠르고 저렴)', price: '$0.10 / $0.50' },
] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number]['id'];

export function loadClaudeModel(): ClaudeModel {
  try {
    const v = localStorage.getItem(MODEL_KEY);
    return CLAUDE_MODELS.some((m) => m.id === v) ? (v as ClaudeModel) : 'claude-opus-5-5';
  } catch {
    return 'claude-opus-5-5';
  }
}

export function saveClaudeModel(m: ClaudeModel): void {
  try {
    localStorage.setItem(MODEL_KEY, m);
  } catch {
    // 저장 못 하는 환경
  }
}

/** 저장된 키: 이 기기에 기억(localStorage) 또는 이번 탭에만(sessionStorage) */
export function loadClaudeKey(): { key: string; remember: boolean } {
  try {
    const remembered = localStorage.getItem(KEY);
    if (remembered) return { key: remembered, remember: true };
    return { key: sessionStorage.getItem(KEY) ?? '', remember: false };
  } catch {
    return { key: '', remember: false };
  }
}

export function saveClaudeKey(key: string, remember: boolean): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!key) return;
    (remember ? localStorage : sessionStorage).setItem(KEY, key);
  } catch {
    // 저장할 수 없는 환경: 화면에 입력된 동안만 쓴다
  }
}

async function base64Png(img: RGBAImage): Promise<string> {
  const blob = await toBlob(img);
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export class AiReadError extends Error {}

/** Claude에게 그림을 보여 주고, 틀 항목을 스키마대로 받는다 */
export async function readWithClaude(apiKey: string, img: RGBAImage, signal: AbortSignal, model: ClaudeModel = 'claude-opus-5-5'): Promise<AiResult> {
  return requestFeatures(apiKey, await base64Png(img), signal, undefined, model);
}

/** base64 PNG로 요청 (테스트에서는 fetch를 바꿔 끼운다) */
export async function requestFeatures(
  apiKey: string, data: string, signal: AbortSignal, fetchImpl?: typeof fetch, model: ClaudeModel = 'claude-opus-5-5',
): Promise<AiResult> {
  // 거절 시 서버 측 대체 모델: Opus·Sonnet만 지원 (Haiku는 없음)
  const fallback = model === 'claude-haiku-5-5'
    ? {}
    : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  let msg: Anthropic.Beta.BetaMessage;
  try {
    msg = await client.beta.messages.create(
      {
        model,
        max_tokens: 16000,
        ...fallback,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: featureSchema() } },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/png', data } },
              { type: 'text', text: prompt() },
            ],
          },
        ],
      },
      { signal },
    );
  } catch (e) {
    throw new AiReadError(describeError(e));
  }
  track(msg, model, '특징 읽기');
  if (msg.stop_reason === 'refusal') throw new AiReadError('Claude가 이 그림을 처리하지 않았습니다. 다른 그림으로 시도해 주세요.');
  if (msg.stop_reason === 'max_tokens') throw new AiReadError('답이 길어 잘렸습니다. 다시 시도해 주세요.');
  const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  try {
    return sanitize(JSON.parse(text));
  } catch {
    throw new AiReadError('Claude의 답을 읽지 못했습니다. 다시 시도해 주세요.');
  }
}

/** 응답 토큰을 사용량에 남긴다 (거절 응답도 청구되므로 먼저 기록) */
function track(msg: Anthropic.Beta.BetaMessage, requested: string, task: string): void {
  const u = msg.usage;
  recordUsage({
    provider: 'claude', model: msg.model || requested, task,
    input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    output: u.output_tokens ?? 0,
    cost: claudeCost(msg.model, u, requested),
  });
}

function describeError(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError) return '읽기를 멈췄습니다.';
  if (e instanceof Anthropic.AuthenticationError) return 'API 키가 올바르지 않습니다. Claude Console에서 키를 확인해 주세요.';
  if (e instanceof Anthropic.PermissionDeniedError) return '이 키로는 이 모델을 쓸 수 없습니다. 키의 권한·결제 상태를 확인해 주세요.';
  if (e instanceof Anthropic.RateLimitError) return '요청이 많아 잠시 막혔습니다. 조금 뒤에 다시 시도해 주세요.';
  if (e instanceof Anthropic.BadRequestError) return `요청이 거절되었습니다: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) {
    return 'Claude API에 연결하지 못했습니다. claude.ai에 올린 페이지에서는 외부 호출이 막혀 있어, 로컬 실행이나 별도 주소에서 써야 합니다.';
  }
  if (e instanceof Anthropic.APIError) return `Claude API 오류 (${e.status ?? '알 수 없음'}): ${e.message}`;
  return `알 수 없는 오류: ${e instanceof Error ? e.message : String(e)}`;
}

// ─── 관절 위치 (파츠 리깅용) ──────────────────────────────────────────

export const KEYPOINT_NAMES = ['head', 'neck', 'shoulderL', 'shoulderR', 'handL', 'handR', 'hip', 'footL', 'footR'] as const;
export type NormPoints = Record<(typeof KEYPOINT_NAMES)[number], { x: number; y: number }>;

function pointsSchema(): Record<string, unknown> {
  const pt = { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'], additionalProperties: false };
  return {
    type: 'object',
    properties: Object.fromEntries(KEYPOINT_NAMES.map((k) => [k, pt])),
    required: [...KEYPOINT_NAMES],
    additionalProperties: false,
  };
}

const POINTS_PROMPT = `첨부한 그림 속 캐릭터 한 명의 관절 위치를 알려 주세요. 이 위치로 그림을 머리·몸통·팔·다리로 잘라 움직입니다.
좌표는 그림 전체 너비·높이에 대한 비율(0~1)이고, 왼쪽 위가 (0, 0)입니다.
L/R은 보는 사람 기준 화면 왼쪽/오른쪽입니다 (캐릭터 기준이 아님).
- head: 얼굴(머리) 중심
- neck: 턱 바로 아래 목
- shoulderL, shoulderR: 양 어깨 관절
- handL, handR: 양 손 (물건을 들고 있으면 쥔 손 위치)
- hip: 골반 가운데 (다리가 갈라지는 곳)
- footL, footR: 양 발바닥
다리가 옷에 가려져도 있을 법한 위치로 추정하세요.`;

/** Claude에게 관절 위치를 묻는다 (그림 비율 좌표) */
export async function requestKeypoints(
  apiKey: string, data: string, signal: AbortSignal, fetchImpl?: typeof fetch, model: ClaudeModel = 'claude-opus-5-5',
): Promise<NormPoints> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  const fallback = model === 'claude-haiku-5-5' ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };
  let msg: Anthropic.Beta.BetaMessage;
  try {
    msg = await client.beta.messages.create(
      {
        model,
        max_tokens: 16000,
        ...fallback,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: pointsSchema() } },
        messages: [{
          role: 'user',
          content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data } }, { type: 'text', text: POINTS_PROMPT }],
        }],
      },
      { signal },
    );
  } catch (e) {
    throw new AiReadError(describeError(e));
  }
  track(msg, model, '관절 찾기');
  if (msg.stop_reason === 'refusal') throw new AiReadError('Claude가 이 그림을 처리하지 않았습니다. 다른 그림으로 시도해 주세요.');
  const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  let raw: Record<string, { x?: unknown; y?: unknown }>;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AiReadError('Claude의 답을 읽지 못했습니다. 다시 시도해 주세요.');
  }
  const out = {} as NormPoints;
  for (const k of KEYPOINT_NAMES) {
    const p = raw[k];
    const x = Number(p?.x);
    const y = Number(p?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new AiReadError(`관절 '${k}' 위치가 빠졌습니다. 다시 시도해 주세요.`);
    out[k] = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
  }
  return out;
}

/** 그림 → base64 PNG (관절 찾기용) */
export async function imageBase64(img: RGBAImage): Promise<string> {
  return base64Png(img);
}
