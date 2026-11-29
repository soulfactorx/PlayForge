/**
 * claude.ai 뷰어가 페이지에 주는 기능 중 이 앱이 쓰는 것 (sample: Claude에게 묻기).
 * 로컬 실행이나 다른 곳에서는 window.claude가 없거나 null을 돌려준다 → 기능을 숨긴다.
 */
export interface SampleError {
  code: string;
  message: string;
  text?: string;
}

export interface SampleFn {
  json<T = unknown>(
    input: string,
    options?: { images?: Blob[]; modelTier?: 'quick' | 'default' | 'complex'; signal?: AbortSignal; cache?: boolean },
  ): Promise<T>;
  limits(): Promise<{ images?: { maxCount: number; mediaTypes: string[] } }>;
}

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

/** Claude에게 물을 수 있으면 sample 함수, 아니면 null */
export async function getSample(): Promise<SampleFn | null> {
  try {
    if (!window.claude?.use) return null;
    const s = (await window.claude.use('sample')) as SampleFn | null;
    if (!s) return null;
    const lim = await s.limits().catch(() => null);
    return lim?.images ? s : null;
  } catch {
    return null;
  }
}

/** 오류 코드 → 화면 문구 */
export function sampleErrorText(e: unknown): string {
  const code = (e as SampleError)?.code;
  switch (code) {
    case 'not_granted':
    case 'sampling_disabled':
    case 'not_declared':
    case 'capability_disabled':
    case 'images_unavailable':
      return 'AI 사용이 허용되지 않아 규칙 기반 결과를 그대로 둡니다.';
    case 'rate_limited':
      return 'AI 사용량이 잠시 많습니다. 조금 뒤에 다시 눌러 주세요.';
    case 'image_rejected':
      return '이 그림은 AI에 보낼 수 없습니다. PNG나 JPG 파일로 다시 올려 주세요.';
    case 'invalid_json':
      return 'AI 답을 읽지 못했습니다. 한 번 더 눌러 주세요.';
    case 'refused':
      return 'AI가 이 그림을 처리하지 않았습니다. 다른 그림으로 시도해 주세요.';
    case 'cancelled':
      return '읽기를 멈췄습니다.';
    default:
      return `AI 읽기 중 문제가 생겼습니다 (오류 코드: ${code ?? '없음'}${(e as SampleError)?.message ? ` · ${(e as SampleError).message}` : ''}).`;
  }
}
