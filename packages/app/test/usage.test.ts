import { beforeEach, describe, expect, it } from 'vitest';
import { generateTurnaround, listImageModels, pickKeyColor, turnaroundBody } from '../src/ai-openrouter';
import { claudeCost, formatCost, getUsage, recordUsage, resetUsage } from '../src/usage';

// node 환경용 간단한 localStorage
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

describe('사용량 계산', () => {
  beforeEach(() => resetUsage());

  it('Claude 비용 = 토큰 × 모델 가격 (캐시 포함)', () => {
    expect(claudeCost('claude-opus-5-5', { input_tokens: 1_000_000, output_tokens: 100_000 })).toBeCloseTo(4 + 2);
    expect(claudeCost('claude-haiku-5-5', { input_tokens: 2000, output_tokens: 1000 })).toBeCloseTo(0.0002 + 0.0005);
    expect(claudeCost('claude-sonnet-5-5', { cache_creation_input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(2.5 + 0.2);
    // 모르는 모델이면 요청한 모델 가격
    expect(claudeCost('claude-unknown', { input_tokens: 1_000_000 }, 'claude-sonnet-5-5')).toBeCloseTo(2);
  });

  it('기록과 누적', () => {
    recordUsage({ provider: 'claude', model: 'm', task: 'a', input: 10, output: 5, cost: 0.01 });
    recordUsage({ provider: 'openrouter', model: 'n', task: 'b', input: 0, output: 0, cost: 0.04 });
    const u = getUsage();
    expect(u.total.calls).toBe(2);
    expect(u.total.cost).toBeCloseTo(0.05);
    expect(u.session.cost).toBeCloseTo(0.05);
    expect(u.records[0]!.task).toBe('b');
    resetUsage();
    expect(getUsage().total.calls).toBe(0);
  });

  it('표시 형식', () => {
    expect(formatCost(0)).toBe('$0');
    expect(formatCost(0.0012)).toBe('$0.0012');
    expect(formatCost(0.123)).toBe('$0.123');
    expect(formatCost(3.456)).toBe('$3.46');
  });
});

describe('OpenRouter 4방향 그림', () => {
  beforeEach(() => resetUsage());

  it('요청 본문: 참고 그림과 가로 비율', () => {
    const b = turnaroundBody('google/gemini-2.5-flash-image', 'data:image/png;base64,AAA');
    expect(b.input_references).toEqual([{ type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } }]);
    expect(b.aspect_ratio).toBe('16:9');
    expect(String(b.prompt)).toContain('back view');
  });

  it('모델이 받는 설정만 보낸다', () => {
    const gem = turnaroundBody('g', 'data:,', undefined, { aspect_ratio: { type: 'enum', values: ['1:1', '16:9'] }, input_references: {} });
    expect(gem.aspect_ratio).toBe('16:9');
    expect(gem.output_format).toBeUndefined();
    const muse = turnaroundBody('m', 'data:,', undefined, { aspect_ratio: { values: ['2:1'] }, output_format: { values: ['png', 'jpeg'] } });
    expect(muse.aspect_ratio).toBe('2:1');
    expect(muse.output_format).toBe('png');
  });

  it('배경색은 캐릭터에 없는 색으로', () => {
    const px = (r: number, g: number, b: number, n: number) => Array.from({ length: n }, () => [r, g, b, 255]).flat();
    const greenChar = { width: 100, height: 1, data: new Uint8ClampedArray(px(20, 240, 30, 100)) };
    expect(pickKeyColor(greenChar).hex).not.toBe('#00ff00');
    const white = { width: 100, height: 1, data: new Uint8ClampedArray(px(250, 250, 250, 100)) };
    expect(pickKeyColor(white).hex).toBe('#00ff00');
    expect(String(turnaroundBody('x', 'data:,', pickKeyColor(greenChar)).prompt)).toContain('magenta');
  });

  it('응답의 그림과 비용을 받고 사용량에 남긴다', async () => {
    let url = '';
    let init: RequestInit = {};
    const fake = (async (u: unknown, i?: RequestInit) => {
      url = String(u);
      init = i!;
      return new Response(JSON.stringify({ created: 1, data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.039 } }), { status: 200 });
    }) as typeof fetch;
    const r = await generateTurnaround('sk-or-x', 'google/gemini-2.5-flash-image', 'data:image/png;base64,AAA', new AbortController().signal, fake);
    expect(url).toBe('https://openrouter.ai/api/v1/images');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-or-x');
    expect(r.data).toBe('data:image/png;base64,QUJD');
    expect(getUsage().total.cost).toBeCloseTo(0.039);
    expect(JSON.parse(String(init.body)).model).toBe('google/gemini-2.5-flash-image');
  });

  it('크레딧 부족 등 오류를 한국어로 알려 준다', async () => {
    const fake = (async () => new Response(JSON.stringify({ error: { message: 'Insufficient credits' } }), { status: 402 })) as typeof fetch;
    await expect(generateTurnaround('k', 'm', 'data:,', new AbortController().signal, fake)).rejects.toThrow(/크레딧/);
    const down = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    await expect(generateTurnaround('k', 'm', 'data:,', new AbortController().signal, down)).rejects.toThrow(/연결하지 못했습니다/);
    expect(getUsage().total.calls).toBe(0);
  });

  it('모델 목록에서 참고 그림을 받는 모델만 고른다', async () => {
    const fake = (async () => new Response(JSON.stringify({
      data: [
        { id: 'a/edit', name: 'Edit', supported_parameters: ['input_references', 'aspect_ratio'], architecture: { input_modalities: ['text', 'image'] } },
        { id: 'b/text-only', name: 'T2I', supported_parameters: ['aspect_ratio'], architecture: { input_modalities: ['text'] } },
      ],
    }))) as typeof fetch;
    expect((await listImageModels(fake)).map((m) => m.id)).toEqual(['a/edit']);
  });
});
