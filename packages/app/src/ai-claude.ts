/**
 * Claude API 키로 그림의 특징을 읽는다 (브라우저에서 직접 호출).
 * claude.ai에 올린 페이지 안에서는 외부 호출이 막혀 있어, 이 경로는
 * 로컬 실행(pnpm dev)이나 별도 호스팅에서 쓴다.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { RGBAImage } from '@playforge/pixelizer';
import { featureSchema, prompt, sanitize, toBlob, type AiResult } from './ai-features';

const KEY = 'playforge.claudeKey';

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
export async function readWithClaude(apiKey: string, img: RGBAImage, signal: AbortSignal): Promise<AiResult> {
  return requestFeatures(apiKey, await base64Png(img), signal);
}

/** base64 PNG로 요청 (테스트에서는 fetch를 바꿔 끼운다) */
export async function requestFeatures(
  apiKey: string, data: string, signal: AbortSignal, fetchImpl?: typeof fetch,
): Promise<AiResult> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  let msg: Anthropic.Beta.BetaMessage;
  try {
    msg = await client.beta.messages.create(
      {
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        // 안전 분류기가 거절하면 같은 요청을 다른 모델로 자동 재시도
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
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
  if (msg.stop_reason === 'refusal') throw new AiReadError('Claude가 이 그림을 처리하지 않았습니다. 다른 그림으로 시도해 주세요.');
  if (msg.stop_reason === 'max_tokens') throw new AiReadError('답이 길어 잘렸습니다. 다시 시도해 주세요.');
  const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  try {
    return sanitize(JSON.parse(text));
  } catch {
    throw new AiReadError('Claude의 답을 읽지 못했습니다. 다시 시도해 주세요.');
  }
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
