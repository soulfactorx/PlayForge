import { describe, expect, it } from 'vitest';
import { requestFeatures } from '../src/ai-claude';
import { featureSchema, sanitize } from '../src/ai-features';

describe('AI 특징 응답 정리', () => {
  it('목록에 있는 값과 올바른 색만 남긴다', () => {
    const r = sanitize({
      gender: 'female', body: 'giant', hairStyle: 'long', hair: '#F2D45C', eyes: 'blue', mouth: 'smile',
      wings: 'angel', blush: 'yes', boots: true, notes: ['금발', 3, '흰 날개'], extra: 'x',
    });
    expect(r.spec).toEqual({
      gender: 'female', hairStyle: 'long', hair: '#f2d45c', mouth: 'smile', wings: 'angel', boots: true,
      earColor: '#f2d45c', tailColor: '#f2d45c',
    });
    expect(r.notes).toEqual(['금발', '흰 날개']);
  });

  it('엉뚱한 답이면 빈 결과', () => {
    expect(sanitize('그림을 볼 수 없습니다').spec).toEqual({});
    expect(sanitize(null).notes).toEqual([]);
  });
});

describe('Claude API 요청', () => {
  it('스키마: 모든 항목 필수, 고를 값은 틀 목록', () => {
    const sc = featureSchema() as { required: string[]; properties: Record<string, { enum?: string[] }> };
    expect(sc.required).toContain('gender');
    expect(sc.required).toContain('notes');
    expect(sc.properties.hairStyle!.enum).toContain('twintails');
    expect(sc.properties.glasses!.enum).toEqual(['none', 'round', 'square', 'shades']);
  });

  it('요청 본문과 응답 처리', async () => {
    let sent: Record<string, unknown> = {};
    let headers: Headers = new Headers();
    const fakeFetch = (async (_url: unknown, init?: RequestInit) => {
      sent = JSON.parse(String(init!.body));
      headers = init!.headers as Headers;
      const body = {
        id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn',
        stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: 'text', text: JSON.stringify({ gender: 'male', hairStyle: 'mohawk', hair: '#112233', beard: 'beard', notes: ['모히칸'] }) }],
      };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const r = await requestFeatures('sk-ant-test', 'AAAA', new AbortController().signal, fakeFetch);
    expect(sent.model).toBe('claude-opus-5-5');
    expect(sent.fallbacks).toBe('default');
    expect((sent.output_config as { format: { type: string } }).format.type).toBe('json_schema');
    const content = (sent.messages as { content: { type: string; source?: { data: string } }[] }[])[0]!.content;
    expect(content[0]!.type).toBe('image');
    expect(content[0]!.source!.data).toBe('AAAA');
    expect(headers.get('authorization') ?? headers.get('x-api-key')).toContain('sk-ant-test');
    expect(headers.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    expect(headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(r.spec).toMatchObject({ gender: 'male', hairStyle: 'mohawk', hair: '#112233', beard: 'beard' });
    expect(r.notes).toEqual(['모히칸']);
  });

  it('Haiku는 대체 모델 설정 없이, Sonnet은 대체 모델 사용', async () => {
    const bodies: Record<string, unknown>[] = [];
    const ok = (async (_u: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init!.body)));
      return new Response(JSON.stringify({
        id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: '{"gender":"neutral"}' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    await requestFeatures('k', 'AAAA', new AbortController().signal, ok, 'claude-haiku-5-5');
    await requestFeatures('k', 'AAAA', new AbortController().signal, ok, 'claude-sonnet-5-5');
    expect(bodies[0]!.model).toBe('claude-haiku-5-5');
    expect(bodies[0]!.fallbacks).toBeUndefined();
    expect(bodies[1]!.model).toBe('claude-sonnet-5-5');
    expect(bodies[1]!.fallbacks).toBe('default');
  });

  it('거절·잘못된 키는 알기 쉬운 문구로', async () => {
    const reply = (status: number, body: unknown) => (async () =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    await expect(requestFeatures('bad', 'AAAA', new AbortController().signal,
      reply(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }))).rejects.toThrow('API 키');
    await expect(requestFeatures('k', 'AAAA', new AbortController().signal, reply(200, {
      id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'refusal', stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 0 }, content: [],
    }))).rejects.toThrow('처리하지 않았습니다');
  });
});
